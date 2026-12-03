from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.enums import DatasetStatus


class AnnotationOption(BaseModel):
    value: str = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$")
    label: str = Field(min_length=1, max_length=255)
    guidance: str | None = Field(default=None, max_length=5000)
    requires_note: bool = False
    requires_review: bool = False

    @field_validator("value", "label")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field is required.")
        return value


class DatasetVersionAnnotationConfigUpdate(BaseModel):
    codebook_id: UUID | None
    frequency_options: list[AnnotationOption] = Field(default_factory=list)
    cultural_flag_options: list[AnnotationOption] = Field(default_factory=list)
    risk_options: list[AnnotationOption] = Field(default_factory=list)

    @model_validator(mode="after")
    def ensure_unique_option_values(self):
        for field_name in (
            "frequency_options",
            "cultural_flag_options",
            "risk_options",
        ):
            values = [option.value for option in getattr(self, field_name)]
            if len(values) != len(set(values)):
                raise ValueError(f"{field_name} values must be unique.")
        return self


class DatasetCreate(BaseModel):
    name: str = Field(
        min_length=3,
        max_length=255,
    )

    language_coverage: list[str]


class DatasetUpdate(BaseModel):
    name: str | None = Field(
        default=None,
        max_length=255,
    )

    status: DatasetStatus | None = None

    language_coverage: list[str] | None = None


class DatasetVersionResponse(BaseModel):
    id: UUID
    version_number: int
    label: str
    imported_at: datetime
    codebook_id: UUID | None
    annotation_config: dict

    model_config = {"from_attributes": True}


class DatasetResponse(BaseModel):
    id: UUID
    name: str
    status: DatasetStatus
    language_coverage: list[str]
    created_by_id: UUID
    created_at: datetime
    updated_at: datetime
    latest_version: DatasetVersionResponse | None
    versions: list[DatasetVersionResponse]

    model_config = {"from_attributes": True}