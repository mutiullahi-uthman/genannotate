from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import BaseModel


class ProjectGuideline(BaseModel):
    __tablename__ = "project_guidelines"
    __table_args__ = (
        UniqueConstraint(
            "project_id",
            "version_number",
            name="uq_project_guidelines_project_version",
        ),
    )

    project_id = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version_number: Mapped[int] = mapped_column(nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="DRAFT",
    )
    created_by_id = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    published_by_id = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    published_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class GuidelineAcknowledgement(BaseModel):
    __tablename__ = "guideline_acknowledgements"
    __table_args__ = (
        UniqueConstraint(
            "guideline_id",
            "user_id",
            name="uq_guideline_acknowledgements_guideline_user",
        ),
    )

    guideline_id = mapped_column(
        ForeignKey("project_guidelines.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    acknowledged_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
