from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.enums import AnnotationStatus


class AnnotationDraftRequest(BaseModel):
    record_id: UUID

    construct: str | None = Field(default=None, max_length=255)

    evidence_span: str | None = None

    evidence_start: int | None = Field(default=None, ge=0)

    evidence_end: int | None = Field(default=None, ge=0)

    frequency: str | None = Field(default=None, max_length=100)

    cultural_flag: str | None = Field(default=None, max_length=100)

    cultural_note: str | None = Field(default=None, max_length=10000)

    risk_level: str | None = Field(default=None, max_length=100)

    risk_rationale: str | None = Field(default=None, max_length=10000)

    @field_validator(
        "construct",
        "evidence_span",
        "frequency",
        "cultural_flag",
        "cultural_note",
        "risk_level",
        "risk_rationale",
    )
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None


class AnnotationSubmitRequest(
    AnnotationDraftRequest
):
    construct: str = Field(min_length=1, max_length=255)
    evidence_span: str = Field(min_length=1)
    frequency: str = Field(min_length=1, max_length=100)
    risk_level: str = Field(min_length=1, max_length=100)

    @field_validator(
        "construct",
        "evidence_span",
        "frequency",
        "risk_level",
    )
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required.")
        return value

    @model_validator(mode="after")
    def validate_evidence_offsets(self):
        if (self.evidence_start is None) != (self.evidence_end is None):
            raise ValueError("Evidence start and end must be provided together.")
        if (
            self.evidence_start is not None
            and self.evidence_end is not None
            and self.evidence_end <= self.evidence_start
        ):
            raise ValueError("Evidence end must be after evidence start.")
        return self


class AnnotationFlagRequest(BaseModel):
    record_id: UUID

    reason: str = Field(min_length=1, max_length=1000)

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("A flag reason is required.")
        return value


class AnnotationResponse(BaseModel):
    id: UUID

    record_id: UUID

    annotator_id: UUID

    construct: str | None

    evidence_span: str | None

    evidence_start: int | None

    evidence_end: int | None

    frequency: str | None

    cultural_flag: str | None

    cultural_note: str | None

    risk_level: str | None

    risk_rationale: str | None

    status: AnnotationStatus

    created_at: datetime

    updated_at: datetime

    model_config = {
        "from_attributes": True
    }