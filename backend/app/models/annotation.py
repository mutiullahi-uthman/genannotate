from sqlalchemy import Boolean, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import AnnotationStatus
from app.database.base import BaseModel, ProjectScopedMixin


class Annotation(ProjectScopedMixin, BaseModel):
    __tablename__ = "annotations"

    record_id = mapped_column(
        ForeignKey("records.id"),
        nullable=False,
        index=True,
    )

    annotator_id = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
    )

    version_number: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=1,
    )

    parent_annotation_id = mapped_column(
        ForeignKey("annotations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    construct: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    evidence_span: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    evidence_start: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    evidence_end: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    frequency: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    cultural_flag: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    cultural_note: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    risk_level: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    risk_rationale: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    status: Mapped[AnnotationStatus] = mapped_column(
        Enum(
            AnnotationStatus,
            name="annotation_status",
        ),
        nullable=False,
        default=AnnotationStatus.DRAFT,
    )

    is_latest: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )

    record = relationship("Record")