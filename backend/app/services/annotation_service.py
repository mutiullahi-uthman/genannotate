from fastapi import HTTPException
from sqlalchemy.orm import selectinload

from app.core.enums import (
    AnnotationStatus,
    AuditAction,
    AuditEntity,
    CodebookStatus,
    RecordState,
)

from app.models.annotation import Annotation
from app.models.codebook import Codebook
from app.models.dataset_version import DatasetVersion
from app.models.record import Record

from app.repositories.annotation_repository import (
    AnnotationRepository,
)
from app.repositories.audit_repository import (
    AuditRepository,
)
from app.services.audit_service import (
    AuditService,
)


class AnnotationService:
    def __init__(
        self,
        repository: AnnotationRepository,
        db,
    ):
        self.repository = repository
        self.db = db
        self.audit_service = AuditService(
            AuditRepository(db)
        )

    @staticmethod
    def _annotation_values(annotation):
        return {
            "construct": annotation.construct,
            "evidence_span": annotation.evidence_span,
            "evidence_start": annotation.evidence_start,
            "evidence_end": annotation.evidence_end,
            "frequency": annotation.frequency,
            "cultural_flag": annotation.cultural_flag,
            "cultural_note": annotation.cultural_note,
            "risk_level": annotation.risk_level,
            "risk_rationale": annotation.risk_rationale,
        }

    def _record_configuration(self, record_id):
        record = (
            self.db.query(Record)
            .filter(Record.id == record_id)
            .first()
        )
        if record is None:
            raise HTTPException(
                status_code=404,
                detail="Record not found",
            )
        version = (
            self.db.query(DatasetVersion)
            .filter(DatasetVersion.id == record.dataset_version_id)
            .first()
        )
        if version is None:
            raise HTTPException(
                status_code=409,
                detail="The record is missing its dataset version configuration.",
            )
        codebook = None
        if version.codebook_id is not None:
            codebook = (
                self.db.query(Codebook)
                .options(selectinload(Codebook.labels))
                .filter(
                    Codebook.id == version.codebook_id,
                    Codebook.project_id == record.project_id,
                    Codebook.status == CodebookStatus.PUBLISHED,
                )
                .first()
            )
        return record, version, codebook

    @staticmethod
    def _configured_option(options, value, field_name):
        if not options:
            raise HTTPException(
                status_code=409,
                detail=f"An administrator must configure {field_name} choices before submission.",
            )
        for option in options:
            if option.get("value") == value:
                return option
        raise HTTPException(
            status_code=422,
            detail=f"Select a configured {field_name} value.",
        )

    def _validate_draft(self, payload):
        record, version, codebook = self._record_configuration(
            payload.record_id
        )
        if record.state not in (
            RecordState.ASSIGNED,
            RecordState.IN_PROGRESS,
            RecordState.RETURNED,
        ):
            raise HTTPException(
                status_code=409,
                detail="This record is not open for annotation edits.",
            )
        config = version.annotation_config or {}

        if payload.construct:
            if codebook is None or not any(
                label.label_name == payload.construct
                for label in codebook.labels
            ):
                raise HTTPException(
                    status_code=422,
                    detail="Select a label from the published dataset codebook.",
                )

        if payload.frequency:
            self._configured_option(
                config.get("frequency_options", []),
                payload.frequency,
                "frequency",
            )
        if payload.cultural_flag:
            option = self._configured_option(
                config.get("cultural_flag_options", []),
                payload.cultural_flag,
                "cultural flag",
            )
            if option.get("requires_note") and not (
                payload.cultural_note or ""
            ).strip():
                raise HTTPException(
                    status_code=422,
                    detail="Add the note required by this cultural flag.",
                )
        if payload.risk_level:
            option = self._configured_option(
                config.get("risk_options", []),
                payload.risk_level,
                "risk",
            )
            if option.get("requires_note") and not (
                payload.risk_rationale or ""
            ).strip():
                raise HTTPException(
                    status_code=422,
                    detail="Add the rationale required by this risk level.",
                )

        evidence_span = (payload.evidence_span or "").strip()
        evidence_start = payload.evidence_start
        evidence_end = payload.evidence_end
        if evidence_span:
            if evidence_start is None and evidence_end is None:
                evidence_start = record.transcript.find(evidence_span)
                if evidence_start < 0:
                    raise HTTPException(
                        status_code=422,
                        detail="Evidence must exactly match text in the transcript.",
                    )
                evidence_end = evidence_start + len(evidence_span)
            elif (
                evidence_start is None
                or evidence_end is None
                or record.transcript[evidence_start:evidence_end] != evidence_span
            ):
                raise HTTPException(
                    status_code=422,
                    detail="Evidence offsets must identify the selected transcript text.",
                )
        elif evidence_start is not None or evidence_end is not None:
            raise HTTPException(
                status_code=422,
                detail="Select transcript text before saving its evidence location.",
            )

        return (
            record,
            version,
            codebook,
            evidence_span or None,
            evidence_start,
            evidence_end,
        )

    def _validate_submission(self, payload):
        (
            record,
            version,
            codebook,
            evidence_span,
            evidence_start,
            evidence_end,
        ) = self._validate_draft(payload)
        if codebook is None:
            raise HTTPException(
                status_code=409,
                detail="Assign a published codebook to this dataset version before submitting.",
            )
        if not payload.construct:
            raise HTTPException(
                status_code=422,
                detail="Choose a clinical construct before submitting.",
            )
        if not evidence_span:
            raise HTTPException(
                status_code=422,
                detail="Add an exact evidence span from the transcript.",
            )
        self._configured_option(
            (version.annotation_config or {}).get("frequency_options", []),
            payload.frequency,
            "frequency",
        )
        risk_option = self._configured_option(
            (version.annotation_config or {}).get("risk_options", []),
            payload.risk_level,
            "risk",
        )
        if risk_option.get("requires_note") and not (
            payload.risk_rationale or ""
        ).strip():
            raise HTTPException(
                status_code=422,
                detail="Add the rationale required by this risk level.",
            )
        cultural_option = None
        if payload.cultural_flag:
            cultural_option = self._configured_option(
                (version.annotation_config or {}).get(
                    "cultural_flag_options",
                    [],
                ),
                payload.cultural_flag,
                "cultural flag",
            )
        requires_review = bool(
            risk_option.get("requires_review")
            or (
                cultural_option
                and cultural_option.get("requires_review")
            )
        )
        return (
            record,
            evidence_span,
            evidence_start,
            evidence_end,
            requires_review,
        )

    def save_draft(
        self,
        payload,
        annotator_id,
    ):
        (
            record,
            _,
            _,
            evidence_span,
            evidence_start,
            evidence_end,
        ) = self._validate_draft(payload)
        annotation = (
            self.repository
            .get_latest_for_record(
                payload.record_id
            )
        )

        values = {
            "construct": payload.construct,
            "evidence_span": evidence_span,
            "evidence_start": evidence_start,
            "evidence_end": evidence_end,
            "frequency": payload.frequency,
            "cultural_flag": payload.cultural_flag,
            "cultural_note": payload.cultural_note,
            "risk_level": payload.risk_level,
            "risk_rationale": payload.risk_rationale,
        }

        if (
            annotation
            and annotation.status == AnnotationStatus.DRAFT
            and annotation.annotator_id == annotator_id
        ):
            before_value = self._annotation_values(annotation)
            for field, value in values.items():
                setattr(annotation, field, value)
            if record.state in (RecordState.ASSIGNED, RecordState.RETURNED):
                record.state = RecordState.IN_PROGRESS
            annotation = self.repository.update(annotation)
            self.audit_service.log(
                actor_id=annotator_id,
                entity_type=AuditEntity.ANNOTATION,
                entity_id=annotation.id,
                action=AuditAction.SAVE_DRAFT,
                before_value=before_value,
                after_value=self._annotation_values(annotation),
            )
            return annotation

        before_value = (
            self._annotation_values(annotation) if annotation else None
        )
        if annotation:
            annotation.is_latest = False

            revision = Annotation(
                record_id=payload.record_id,
                annotator_id=annotator_id,
                status=AnnotationStatus.DRAFT,
                is_latest=True,
                version_number=annotation.version_number + 1,
                parent_annotation_id=annotation.id,
                **values,
            )

            self.repository.update(annotation)
            if record.state in (RecordState.ASSIGNED, RecordState.RETURNED):
                record.state = RecordState.IN_PROGRESS
            annotation = self.repository.create(revision)
            self.audit_service.log(
                actor_id=annotator_id,
                entity_type=AuditEntity.ANNOTATION,
                entity_id=annotation.id,
                action=AuditAction.SAVE_DRAFT,
                before_value=before_value,
                after_value=self._annotation_values(annotation),
            )
            return annotation

        annotation = Annotation(
            record_id=payload.record_id,
            annotator_id=annotator_id,
            status=AnnotationStatus.DRAFT,
            is_latest=True,
            **values,
        )
        if record.state in (RecordState.ASSIGNED, RecordState.RETURNED):
            record.state = RecordState.IN_PROGRESS

        annotation = self.repository.create(
            annotation
        )
        self.audit_service.log(
            actor_id=annotator_id,
            entity_type=AuditEntity.ANNOTATION,
            entity_id=annotation.id,
            action=AuditAction.SAVE_DRAFT,
            before_value=None,
            after_value=self._annotation_values(annotation),
        )
        return annotation

    def submit_annotation(
        self,
        payload,
        annotator_id,
    ):
        record, _, _, _, requires_review = self._validate_submission(payload)
        annotation = self.save_draft(
            payload,
            annotator_id,
        )

        annotation.status = (
            AnnotationStatus.SUBMITTED
        )

        self.repository.update(
            annotation
        )

        record.state = (
            RecordState.FLAGGED if requires_review else RecordState.SUBMITTED
        )
        self.db.commit()

        self.audit_service.log(
            actor_id=annotator_id,
            entity_type=AuditEntity.ANNOTATION,
            entity_id=annotation.id,
            action=AuditAction.SUBMIT,
            before_value={"status": AnnotationStatus.DRAFT.value},
            after_value={
                "status": AnnotationStatus.SUBMITTED.value,
                "record_state": record.state.value,
            },
        )

        return annotation

    def get_record_annotation(
        self,
        record_id,
    ):
        return (
            self.repository
            .get_latest_for_record(
                record_id
            )
        )

    def flag_record(
        self,
        record_id,
        reason,
        annotator_id,
    ):
        record = (
            self.db.query(Record)
            .filter(
                Record.id == record_id
            )
            .first()
        )

        if not record:
            raise HTTPException(
                status_code=404,
                detail="Record not found",
            )

        previous_state = record.state.value
        record.state = (
            RecordState.FLAGGED
        )

        self.db.commit()
        self.audit_service.log(
            actor_id=annotator_id,
            entity_type=AuditEntity.RECORD,
            entity_id=record.id,
            action=AuditAction.FLAG,
            before_value={"state": previous_state},
            after_value={"state": RecordState.FLAGGED.value},
            reason=reason,
        )

        return {
            "status": "flagged"
        }