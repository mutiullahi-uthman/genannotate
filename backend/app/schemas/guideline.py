from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class GuidelineVersionResponse(BaseModel):
    id: UUID
    version_number: int
    content: str
    status: Literal["DRAFT", "PUBLISHED"]
    created_at: datetime
    published_at: datetime | None

    model_config = {"from_attributes": True}


class ProjectGuidelinesResponse(BaseModel):
    published: GuidelineVersionResponse | None
    draft: GuidelineVersionResponse | None
    history: list[GuidelineVersionResponse]
    acknowledged: bool


class GuidelineDraftUpdate(BaseModel):
    content: str = Field(max_length=20000)


class GuidelineAcknowledgementResponse(BaseModel):
    guideline_version: int
    acknowledged_at: datetime
