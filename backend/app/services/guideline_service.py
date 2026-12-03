from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.project_guideline import (
    GuidelineAcknowledgement,
    ProjectGuideline,
)


DEFAULT_GUIDELINES_CONTENT = """# Annotation guidelines

## Project purpose
Describe the purpose and scope of this project.

## Annotation task
Explain what annotators should identify and how to record each decision.

## Definitions and examples
Define project-specific labels and include examples where helpful.

## Unclear or missing information
Explain how to handle ambiguous, incomplete, or inaudible content.

## Safety and escalation
Describe any risk indicators and the project-approved escalation process.
"""


def initialize_project_guidelines(
    db: Session,
    project_id: UUID,
    user_id: UUID,
) -> ProjectGuideline:
    draft = ProjectGuideline(
        project_id=project_id,
        version_number=1,
        content=DEFAULT_GUIDELINES_CONTENT,
        status="DRAFT",
        created_by_id=user_id,
    )
    db.add(draft)
    return draft


def get_current_published_guideline(
    db: Session,
    project_id: UUID,
) -> ProjectGuideline | None:
    return (
        db.query(ProjectGuideline)
        .filter(
            ProjectGuideline.project_id == project_id,
            ProjectGuideline.status == "PUBLISHED",
        )
        .order_by(ProjectGuideline.version_number.desc())
        .first()
    )


def get_current_draft(
    db: Session,
    project_id: UUID,
) -> ProjectGuideline | None:
    return (
        db.query(ProjectGuideline)
        .filter(
            ProjectGuideline.project_id == project_id,
            ProjectGuideline.status == "DRAFT",
        )
        .order_by(ProjectGuideline.version_number.desc())
        .first()
    )


def save_guideline_draft(
    db: Session,
    project_id: UUID,
    user_id: UUID,
    content: str,
) -> ProjectGuideline:
    draft = get_current_draft(db, project_id)
    if draft is None:
        latest_version = (
            db.query(func.max(ProjectGuideline.version_number))
            .filter(ProjectGuideline.project_id == project_id)
            .scalar()
            or 0
        )
        draft = ProjectGuideline(
            project_id=project_id,
            version_number=latest_version + 1,
            content=content,
            status="DRAFT",
            created_by_id=user_id,
        )
        db.add(draft)
    else:
        draft.content = content
        draft.created_by_id = user_id

    db.commit()
    db.refresh(draft)
    return draft


def publish_guideline_draft(
    db: Session,
    project_id: UUID,
    user_id: UUID,
) -> ProjectGuideline:
    draft = get_current_draft(db, project_id)
    if draft is None or not draft.content.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add guideline content before publishing.",
        )

    current = get_current_published_guideline(db, project_id)
    if current and current.content == draft.content:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="There are no guideline changes to publish.",
        )

    draft.status = "PUBLISHED"
    draft.published_by_id = user_id
    draft.published_at = datetime.now(timezone.utc)
    next_draft = ProjectGuideline(
        project_id=project_id,
        version_number=draft.version_number + 1,
        content=draft.content,
        status="DRAFT",
        created_by_id=user_id,
    )
    db.add(next_draft)
    db.commit()
    db.refresh(draft)
    return draft


def acknowledge_current_guideline(
    db: Session,
    project_id: UUID,
    user_id: UUID,
) -> GuidelineAcknowledgement:
    published = get_current_published_guideline(db, project_id)
    if published is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="There are no published project guidelines to acknowledge.",
        )

    acknowledgement = (
        db.query(GuidelineAcknowledgement)
        .filter(
            GuidelineAcknowledgement.guideline_id == published.id,
            GuidelineAcknowledgement.user_id == user_id,
        )
        .first()
    )
    if acknowledgement is None:
        acknowledgement = GuidelineAcknowledgement(
            guideline_id=published.id,
            user_id=user_id,
        )
        db.add(acknowledgement)
        db.commit()
        db.refresh(acknowledgement)
    return acknowledgement


def has_acknowledged_current_guideline(
    db: Session,
    project_id: UUID,
    user_id: UUID,
) -> bool:
    published = get_current_published_guideline(db, project_id)
    if published is None:
        return True

    acknowledgement = (
        db.query(GuidelineAcknowledgement.id)
        .filter(
            GuidelineAcknowledgement.guideline_id == published.id,
            GuidelineAcknowledgement.user_id == user_id,
        )
        .first()
    )
    return acknowledgement is not None


def require_current_guideline_acknowledgement(
    db: Session,
    project_id: UUID,
    user_id: UUID,
) -> None:
    if not has_acknowledged_current_guideline(db, project_id, user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Review and acknowledge the current project guidelines "
                "before annotating."
            ),
        )
