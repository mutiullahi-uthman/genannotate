import logging
from uuid import UUID

from fastapi import APIRouter
from fastapi import Depends
from fastapi import HTTPException
from fastapi import Response
from fastapi import status

from google.auth.exceptions import GoogleAuthError
from google.cloud.exceptions import GoogleCloudError
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.enums import Permission
from app.core.permissions import require_permission
from app.database.session import get_db

from app.models.dataset import Dataset
from app.models.dataset_file import DatasetFile
from app.models.dataset_version import DatasetVersion
from app.models.annotation import Annotation
from app.models.assignment import Assignment
from app.models.import_job import ImportJob
from app.models.record import Record
from app.models.review import Review
from app.models.user import User

from app.core.enums import ImportJobStatus

from app.services.blob_storage_service import BlobStorageService
from app.services.validation_service import (
    ValidationService,
)
from app.tasks.import_tasks import (
    process_import_job,
)

router = APIRouter(
    prefix="/imports",
    tags=["Imports"],
    dependencies=[Depends(require_permission(Permission.DATASET_CREATE))],
)
logger = logging.getLogger(__name__)

# Create a new import job for a dataset
@router.post(
    "/datasets/{dataset_id}/files/{file_id}",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(get_current_user)],
)
def create_import_job(
    dataset_id: UUID,
    file_id: UUID,
    db: Session = Depends(get_db),
):
    dataset = (
        db.query(Dataset)
        .filter(
            Dataset.id == dataset_id
        )
        .first()
    )

    if not dataset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset not found",
        )

    dataset_file = (
        db.query(DatasetFile)
        .filter(
            DatasetFile.id == file_id
        )
        .first()
    )

    if not dataset_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found",
        )
    if dataset_file.dataset_id != dataset_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found",
        )
    if not dataset_file.upload_complete:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="File upload has not been completed.",
        )

    import_job = ImportJob(
        dataset_id=dataset_id,
        dataset_file_id=file_id,
        status=ImportJobStatus.PENDING,
    )

    db.add(import_job)
    db.commit()
    db.refresh(import_job)

    return {
        "job_id": str(import_job.id),
        "status": import_job.status,
    }
    
# Run validation on a dataset
@router.post(
    "/{job_id}/validate",
    dependencies=[Depends(get_current_user)],
)
def validate_import(
    job_id: UUID,
    db: Session = Depends(get_db),
):
    job = (
        db.query(ImportJob)
        .filter(
            ImportJob.id == job_id
        )
        .first()
    )

    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Import job not found",
        )

    if job.status in {
        ImportJobStatus.QUEUED,
        ImportJobStatus.VALIDATING,
        ImportJobStatus.IMPORTING,
        ImportJobStatus.COMPLETED,
    }:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Import job cannot be validated in its current state",
        )

    validation_service = (
        ValidationService()
    )

    validation = validation_service.validate_job(
        job=job,
        db=db,
    )

    if validation.errors:
        job.total_rows = validation.total_rows
        job.valid_rows = validation.valid_rows
        job.invalid_rows = validation.invalid_rows
        job.status = (
            ImportJobStatus.VALIDATION_FAILED
        )

        job.error_message = "\n".join(
            validation.errors
        )

        db.commit()

        return {
            "success": False,
            "errors": validation.errors,
            "total_rows": validation.total_rows,
            "valid_rows": validation.valid_rows,
            "invalid_rows": validation.invalid_rows,
        }

    job.total_rows = validation.total_rows
    job.valid_rows = validation.valid_rows
    job.invalid_rows = validation.invalid_rows
    job.status = ImportJobStatus.VALIDATED
    job.error_message = None

    db.commit()

    return {
        "success": True,
        "errors": [],
        "total_rows": validation.total_rows,
        "valid_rows": validation.valid_rows,
        "invalid_rows": validation.invalid_rows,
    }
    
# Execute the import job to import records into the dataset
@router.post(
    "/{job_id}/execute",
    dependencies=[Depends(get_current_user)],
)
def execute_import(
    job_id: UUID,
    db: Session = Depends(get_db),
):
    job = (
        db.query(ImportJob)
        .filter(
            ImportJob.id == job_id
        )
        .first()
    )

    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Import job not found",
        )

    if (
        job.status
        not in {
            ImportJobStatus.PENDING,
            ImportJobStatus.VALIDATED,
        }
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Import must be pending or validated before it can be queued."
            ),
        )

    job.status = ImportJobStatus.QUEUED
    db.commit()
    try:
        process_import_job.delay(str(job.id))
    except Exception as exc:
        job.status = ImportJobStatus.FAILED
        job.error_message = "The import worker could not be reached"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to queue the import job",
        ) from exc

    return {
        "job_id": str(job.id),
        "status": "queued",
    }
    
# Get import jobs for a dataset
@router.get(
    "/datasets/{dataset_id}",
    dependencies=[Depends(get_current_user)],
)
def list_dataset_import_jobs(
    dataset_id: UUID,
    db: Session = Depends(get_db),
):
    jobs = (
        db.query(
            ImportJob,
            DatasetFile.file_name,
            User.full_name,
        )
        .join(
            DatasetFile,
            ImportJob.dataset_file_id == DatasetFile.id,
        )
        .outerjoin(
            User,
            DatasetFile.uploaded_by_id == User.id,
        )
        .filter(ImportJob.dataset_id == dataset_id)
        .order_by(
            ImportJob.created_at.desc(),
            ImportJob.id.desc(),
        )
        .all()
    )
    return [
        {
            "id": str(job.id),
            "number": len(jobs) - index,
            "file_name": file_name,
            "uploaded_by": uploaded_by,
            "status": job.status,
            "total_rows": job.total_rows,
            "valid_rows": job.valid_rows,
            "invalid_rows": job.invalid_rows,
            "error_message": job.error_message,
        }
        for index, (job, file_name, uploaded_by) in enumerate(jobs)
    ]


# Delete an unsuccessful upload or one imported dataset version.
@router.delete(
    "/{job_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(get_current_user)],
)
def delete_import_job(
    job_id: UUID,
    db: Session = Depends(get_db),
):
    job = (
        db.query(ImportJob)
        .filter(ImportJob.id == job_id)
        .first()
    )
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Import job not found",
        )
    if job.status in {
        ImportJobStatus.QUEUED,
        ImportJobStatus.VALIDATING,
        ImportJobStatus.IMPORTING,
    }:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Active imports cannot be deleted.",
        )

    dataset_version = None
    record_ids = None
    if job.status == ImportJobStatus.COMPLETED:
        if job.dataset_version_id is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The completed import has no dataset version to delete.",
            )
        dataset_version = (
            db.query(DatasetVersion)
            .filter(
                DatasetVersion.id == job.dataset_version_id,
                DatasetVersion.dataset_id == job.dataset_id,
            )
            .first()
        )
        if dataset_version is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The imported dataset version could not be found.",
            )
        record_ids = (
            db.query(Record.id)
            .filter(
                Record.dataset_id == job.dataset_id,
                Record.dataset_version_id == dataset_version.id,
            )
            .subquery()
        )
        has_annotations = (
            db.query(Annotation.id)
            .filter(Annotation.record_id.in_(record_ids))
            .first()
        )
        has_reviews = (
            db.query(Review.id)
            .filter(Review.record_id.in_(record_ids))
            .first()
        )
        if has_annotations is not None or has_reviews is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "This version has annotation or review work and cannot "
                    "be deleted."
                ),
            )
        other_version_job = db.connection().execute(
            select(ImportJob.__table__.c.id).where(
                ImportJob.__table__.c.dataset_version_id
                == dataset_version.id,
                ImportJob.__table__.c.id != job.id,
            )
        ).first()
        if other_version_job is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This version is referenced by another import job.",
            )

    dataset_file = (
        db.query(DatasetFile)
        .filter(
            DatasetFile.id == job.dataset_file_id,
            DatasetFile.dataset_id == job.dataset_id,
        )
        .first()
    )
    dataset_files = {dataset_file.id: dataset_file} if dataset_file else {}
    if dataset_version is not None:
        for version_file in (
            db.query(DatasetFile)
            .filter(
                DatasetFile.dataset_id == job.dataset_id,
                DatasetFile.dataset_version_id == dataset_version.id,
            )
            .all()
        ):
            dataset_files[version_file.id] = version_file

    files_to_delete = []
    for file in dataset_files.values():
        other_job = db.connection().execute(
            select(ImportJob.__table__.c.id).where(
                ImportJob.__table__.c.dataset_file_id == file.id,
                ImportJob.__table__.c.id != job.id,
            )
        ).first()
        if other_job is not None:
            if dataset_version is not None:
                file.dataset_version_id = None
        else:
            files_to_delete.append(file)

    try:
        if record_ids is not None:
            db.query(Assignment).filter(
                Assignment.record_id.in_(record_ids)
            ).delete(synchronize_session=False)
            db.query(Record).filter(
                Record.id.in_(record_ids)
            ).delete(synchronize_session=False)

        db.delete(job)
        db.flush()
        for file in files_to_delete:
            db.delete(file)
        db.flush()
        if dataset_version is not None:
            db.delete(dataset_version)
            db.flush()

        if files_to_delete:
            storage = BlobStorageService()
            for file in files_to_delete:
                storage.delete_file(file.object_key)
        db.commit()
    except (GoogleAuthError, GoogleCloudError) as exc:
        db.rollback()
        logger.exception(
            "Unable to delete uploaded source file",
            extra={"import_job_id": str(job.id)},
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "The uploaded file could not be deleted from storage. "
                "Check the Cloud Run service account's storage delete access."
            ),
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        logger.exception(
            "Unable to delete import history",
            extra={"import_job_id": str(job.id)},
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="The import history could not be deleted from the database.",
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# Get the status of an import job
@router.get(
    "/{job_id}",
    dependencies=[Depends(get_current_user)],
)
def get_import_job(
    job_id: UUID,
    db: Session = Depends(get_db),
):
    job = (
        db.query(ImportJob)
        .filter(
            ImportJob.id == job_id
        )
        .first()
    )

    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Import job not found",
        )

    return {
        "id": str(job.id),
        "status": job.status,
        "total_rows": job.total_rows,
        "valid_rows": job.valid_rows,
        "invalid_rows": job.invalid_rows,
        "error_message": job.error_message,
    }            