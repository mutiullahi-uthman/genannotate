import unittest
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

from fastapi import HTTPException

from app.core.enums import AnnotationStatus, RecordState
from app.schemas.annotation import (
    AnnotationDraftRequest,
    AnnotationSubmitRequest,
)
from app.services.annotation_service import AnnotationService


class AnnotationServiceTests(unittest.TestCase):
    def setUp(self):
        self.record_id = uuid4()
        self.transcript = "I have support from my family."
        self.record = SimpleNamespace(
            id=self.record_id,
            project_id=uuid4(),
            dataset_version_id=uuid4(),
            transcript=self.transcript,
            state=RecordState.IN_PROGRESS,
        )
        self.version = SimpleNamespace(
            annotation_config={
                "frequency_options": [
                    {"value": "OFTEN", "label": "Often"},
                ],
                "cultural_flag_options": [
                    {
                        "value": "LOCAL_IDIOM",
                        "label": "Local idiom",
                        "requires_note": True,
                    },
                ],
                "risk_options": [
                    {
                        "value": "ESCALATE",
                        "label": "Escalate",
                        "requires_note": True,
                        "requires_review": True,
                    },
                ],
            },
        )
        self.codebook = SimpleNamespace(
            labels=[
                SimpleNamespace(label_name="Social support"),
            ],
        )
        self.repository = Mock()
        self.service = AnnotationService(self.repository, Mock())
        self.service.audit_service.log = Mock()
        self.service._record_configuration = Mock(
            return_value=(self.record, self.version, self.codebook),
        )

    def test_submit_checks_configured_choices_and_exact_evidence(self):
        start = self.transcript.index("support")
        payload = AnnotationSubmitRequest(
            record_id=self.record_id,
            construct="Social support",
            evidence_span="support",
            evidence_start=start,
            evidence_end=start + len("support"),
            frequency="OFTEN",
            cultural_flag="LOCAL_IDIOM",
            cultural_note="A project-specific expression.",
            risk_level="ESCALATE",
            risk_rationale="The configured escalation rubric applies.",
        )

        result = self.service._validate_submission(payload)

        self.assertTrue(result[-1])

    def test_submit_rejects_evidence_offsets_that_do_not_match_text(self):
        start = self.transcript.index("support")
        payload = AnnotationSubmitRequest(
            record_id=self.record_id,
            construct="Social support",
            evidence_span="family",
            evidence_start=start,
            evidence_end=start + len("family"),
            frequency="OFTEN",
            risk_level="ESCALATE",
            risk_rationale="Rationale",
        )

        with self.assertRaises(HTTPException) as raised:
            self.service._validate_submission(payload)

        self.assertEqual(raised.exception.status_code, 422)

    def test_submit_rejects_values_outside_the_dataset_configuration(self):
        start = self.transcript.index("support")
        payload = AnnotationSubmitRequest(
            record_id=self.record_id,
            construct="Social support",
            evidence_span="support",
            evidence_start=start,
            evidence_end=start + len("support"),
            frequency="UNCONFIGURED",
            risk_level="ESCALATE",
            risk_rationale="Rationale",
        )

        with self.assertRaises(HTTPException) as raised:
            self.service._validate_submission(payload)

        self.assertEqual(raised.exception.status_code, 422)

    def test_autosave_updates_the_existing_draft_without_new_versions(self):
        annotator_id = uuid4()
        annotation = SimpleNamespace(
            id=uuid4(),
            record_id=self.record_id,
            annotator_id=annotator_id,
            status=AnnotationStatus.DRAFT,
            is_latest=True,
            version_number=1,
            construct=None,
            evidence_span=None,
            evidence_start=None,
            evidence_end=None,
            frequency=None,
            cultural_flag=None,
            cultural_note=None,
            risk_level=None,
            risk_rationale=None,
        )
        self.repository.get_latest_for_record.return_value = annotation
        self.repository.update.return_value = annotation
        self.service._record_configuration.return_value = (
            self.record,
            self.version,
            self.codebook,
        )
        payload = AnnotationDraftRequest(
            record_id=self.record_id,
            construct="Social support",
        )

        self.service.save_draft(payload, annotator_id)

        self.repository.update.assert_called_once_with(annotation)
        self.repository.create.assert_not_called()
        self.assertEqual(annotation.construct, "Social support")
        self.service.audit_service.log.assert_called_once()


if __name__ == "__main__":
    unittest.main()
