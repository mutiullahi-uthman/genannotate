from uuid import UUID

from fastapi import APIRouter
from fastapi import Depends
from fastapi import HTTPException
from fastapi import Response
from fastapi import status

from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.enums import CodebookStatus, Permission
from app.core.permissions import require_permission
from app.core.project_context import get_active_project_membership
from app.database.session import get_db
from app.models.annotation import Annotation
from app.models.codebook import Codebook
from app.models.dataset_version import DatasetVersion
from app.models.project import ProjectMembership
from app.models.record import Record
from app.repositories.dataset_repository import (
    DatasetRepository,
)

from app.schemas.dataset import (
    DatasetCreate,
    DatasetResponse,
    DatasetUpdate,
    DatasetVersionAnnotationConfigUpdate,
    DatasetVersionResponse,
)

from app.services.dataset_service import (
    DatasetService,
)


router = APIRouter(
    prefix="/datasets",
    tags=["Datasets"],
)

# Create a new dataset

@router.post(
    "",
    response_model=DatasetResponse,
    dependencies=[Depends(require_permission(Permission.DATASET_CREATE))],
)
def create_dataset(
    payload: DatasetCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        get_current_user,
    ),
):
    repository = DatasetRepository(db)

    service = DatasetService(
        repository
    )

    return service.create_dataset(
        name=payload.name,
        language_coverage=payload.language_coverage,
        created_by_id=current_user.id,
    )

# List all datasets
@router.get(
    "",
    response_model=list[DatasetResponse],
)
def list_datasets(
    db: Session = Depends(get_db),
):
    repository = DatasetRepository(db)

    service = DatasetService(
        repository
    )

    return service.list_datasets()

# GET a dataset by ID
@router.get(
    "/{dataset_id}",
    response_model=DatasetResponse,
)
def get_dataset(
    dataset_id: UUID,
    db: Session = Depends(get_db),
):
    service = DatasetService(
        DatasetRepository(db)
    )

    return service.get_dataset(
        dataset_id
    )
    
# PATCH a dataset by ID
@router.patch(
    "/{dataset_id}",
    response_model=DatasetResponse,
    dependencies=[Depends(require_permission(Permission.DATASET_CREATE))],
)
def update_dataset(
    dataset_id: UUID,
    payload: DatasetUpdate,
    db: Session = Depends(get_db),
):
    service = DatasetService(
        DatasetRepository(db)
    )

    return service.update_dataset(
        dataset_id,
        payload,
    )
    
# DELETE a dataset by ID
@router.delete(
    "/{dataset_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_permission(Permission.DATASET_DELETE))],
)
def delete_dataset(
    dataset_id: UUID,
    db: Session = Depends(get_db),
):
    service = DatasetService(
        DatasetRepository(db)
    )

    service.delete_dataset(
        dataset_id
    )

    return Response(
        status_code=status.HTTP_204_NO_CONTENT
    )


@router.put(
    "/{dataset_id}/versions/{version_id}/annotation-config",
    response_model=DatasetVersionResponse,
    dependencies=[Depends(require_permission(Permission.DATASET_CREATE))],
)
def update_dataset_version_annotation_config(
    dataset_id: UUID,
    version_id: UUID,
    payload: DatasetVersionAnnotationConfigUpdate,
    db: Session = Depends(get_db),
    membership: ProjectMembership = Depends(
        get_active_project_membership
    ),
):
    version = (
        db.query(DatasetVersion)
        .filter(
            DatasetVersion.id == version_id,
            DatasetVersion.dataset_id == dataset_id,
            DatasetVersion.project_id == membership.project_id,
        )
        .first()
    )
    if version is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset version not found",
        )

    has_annotations = (
        db.query(Annotation.id)
        .join(Record, Annotation.record_id == Record.id)
        .filter(Record.dataset_version_id == version_id)
        .first()
        is not None
    )
    if has_annotations:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Annotation configuration is locked after annotation work "
                "has started. Create a new dataset version to change it."
            ),
        )

    if payload.codebook_id is not None:
        codebook = (
            db.query(Codebook)
            .filter(
                Codebook.id == payload.codebook_id,
                Codebook.project_id == membership.project_id,
                Codebook.status == CodebookStatus.PUBLISHED,
            )
            .first()
        )
        if codebook is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Select a published codebook in this project.",
            )
        if not codebook.labels:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="The selected codebook has no labels.",
            )

    version.codebook_id = payload.codebook_id
    version.annotation_config = payload.model_dump(
        mode="json",
        exclude={"codebook_id"},
    )
    db.commit()
    db.refresh(version)
    return version