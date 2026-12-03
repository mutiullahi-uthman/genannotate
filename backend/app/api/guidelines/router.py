from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.enums import UserRole
from app.core.project_context import get_active_project_membership
from app.database.session import get_db
from app.models.project import ProjectMembership
from app.models.project_guideline import (
    GuidelineAcknowledgement,
    ProjectGuideline,
)
from app.models.user import User
from app.schemas.guideline import (
    GuidelineAcknowledgementResponse,
    GuidelineDraftUpdate,
    GuidelineVersionResponse,
    ProjectGuidelinesResponse,
)
from app.services.guideline_service import (
    acknowledge_current_guideline,
    get_current_draft,
    get_current_published_guideline,
    publish_guideline_draft,
    save_guideline_draft,
)


router = APIRouter(prefix="/guidelines", tags=["Project guidelines"])


@router.get("", response_model=ProjectGuidelinesResponse)
def get_guidelines(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_active_project_membership),
):
    history = (
        db.query(ProjectGuideline)
        .filter(
            ProjectGuideline.project_id == membership.project_id,
            ProjectGuideline.status == "PUBLISHED",
        )
        .order_by(ProjectGuideline.version_number.desc())
        .all()
    )
    published = history[0] if history else None
    draft = (
        get_current_draft(db, membership.project_id)
        if membership.role == UserRole.ADMIN
        else None
    )
    acknowledged = True
    if published is not None:
        acknowledged = (
            db.query(GuidelineAcknowledgement.id)
            .filter(
                GuidelineAcknowledgement.guideline_id == published.id,
                GuidelineAcknowledgement.user_id == current_user.id,
            )
            .first()
            is not None
        )

    return {
        "published": published,
        "draft": draft,
        "history": history,
        "acknowledged": acknowledged,
    }


@router.put("/draft", response_model=GuidelineVersionResponse)
def update_guideline_draft(
    payload: GuidelineDraftUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_active_project_membership),
):
    _require_admin(membership)
    return save_guideline_draft(
        db,
        membership.project_id,
        current_user.id,
        payload.content,
    )


@router.post("/publish", response_model=GuidelineVersionResponse)
def publish_guidelines(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_active_project_membership),
):
    _require_admin(membership)
    return publish_guideline_draft(
        db,
        membership.project_id,
        current_user.id,
    )


@router.post(
    "/acknowledge",
    response_model=GuidelineAcknowledgementResponse,
)
def acknowledge_guidelines(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_active_project_membership),
):
    acknowledgement = acknowledge_current_guideline(
        db,
        membership.project_id,
        current_user.id,
    )
    published = get_current_published_guideline(db, membership.project_id)
    if published is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="There are no published project guidelines to acknowledge.",
        )
    return {
        "guideline_version": published.version_number,
        "acknowledged_at": acknowledgement.acknowledged_at,
    }


def _require_admin(membership: ProjectMembership) -> None:
    if membership.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only project administrators can manage guidelines.",
        )
