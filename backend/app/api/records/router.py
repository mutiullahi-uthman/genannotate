from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session, selectinload

from app.core.auth import get_current_user
from app.core.enums import RecordState, UserRole
from app.core.project_context import get_active_project_membership
from app.database.session import get_db
from app.models.codebook import Codebook
from app.models.dataset_version import DatasetVersion
from app.models.project import ProjectMembership
from app.models.record import Record
from app.schemas.codebook import CodebookResponse
from app.models.user import User
from app.services.guideline_service import (
    require_current_guideline_acknowledgement,
)


router = APIRouter(prefix="/records", tags=["Records"])


class RecordWorkspaceResponse(BaseModel):
    id: UUID
    dataset_id: UUID
    dataset_version_id: UUID
    record_id: str
    language: str
    instrument: str
    item_id: str
    item_text: str | None
    transcript: str
    audio_link: str | None
    state: RecordState
    dataset_version_label: str
    codebook: CodebookResponse | None
    annotation_config: dict

    model_config = {"from_attributes": True}


@router.get("/{record_id}", response_model=RecordWorkspaceResponse)
def get_record(
    record_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(
        get_active_project_membership
    ),
):
    require_current_guideline_acknowledgement(
        db,
        membership.project_id,
        current_user.id,
    )
    record = (
        db.query(Record)
        .filter(
            Record.id == record_id,
            Record.project_id == membership.project_id,
        )
        .first()
    )
    if record is None or (
        membership.role == UserRole.ANNOTATOR
        and record.assignee_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Record not found",
        )

    version = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.id == record.dataset_version_id)
        .first()
    )
    if version is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset version not found",
        )

    if version.codebook_id is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Annotation setup is incomplete: assign a published codebook "
                "to this dataset version."
            ),
        )
    codebook = (
        db.query(Codebook)
        .options(selectinload(Codebook.labels))
        .filter(
            Codebook.id == version.codebook_id,
            Codebook.project_id == membership.project_id,
        )
        .first()
    )
    if codebook is None or codebook.status.value != "PUBLISHED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Annotation setup is incomplete: this dataset version needs "
                "a published codebook."
            ),
        )
    config = version.annotation_config or {}
    if not config.get("frequency_options") or not config.get("risk_options"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Annotation setup is incomplete: configure frequency and risk "
                "choices for this dataset version."
            ),
        )

    return {
        "id": record.id,
        "dataset_id": record.dataset_id,
        "dataset_version_id": record.dataset_version_id,
        "dataset_version_label": version.label,
        "record_id": record.record_id,
        "language": record.language,
        "instrument": record.instrument,
        "item_id": record.item_id,
        "item_text": record.item_text,
        "transcript": record.transcript,
        "audio_link": record.audio_link,
        "state": record.state,
        "codebook": codebook,
        "annotation_config": config,
    }
