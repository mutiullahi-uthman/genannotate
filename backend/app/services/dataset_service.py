from fastapi import HTTPException, status

from app.core.enums import DatasetStatus, ImportJobStatus
from app.models.annotation import Annotation
from app.models.assignment import Assignment
from app.models.dataset import Dataset
from app.models.dataset_file import DatasetFile
from app.models.import_job import ImportJob
from app.models.record import Record
from app.models.review import Review
from app.repositories.dataset_repository import DatasetRepository
from app.services.blob_storage_service import BlobStorageService


class DatasetService:
    def __init__(self, repository: DatasetRepository):
        self.repository = repository

    def create_dataset(
        self,
        name,
        language_coverage,
        created_by_id,
    ):
        existing = self.repository.get_by_name(name)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A dataset with this name already exists in the project.",
            )

        dataset = Dataset(
            name=name,
            language_coverage=language_coverage,
            status=DatasetStatus.ACTIVE,
            created_by_id=created_by_id,
        )

        return self.repository.create(dataset)

    def list_datasets(self):
        return self.repository.list_all()

    def get_dataset(self, dataset_id):
        dataset = self.repository.get_by_id(dataset_id)
        if not dataset:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Dataset not found",
            )

        return dataset

    def update_dataset(self, dataset_id, payload):
        dataset = self.get_dataset(dataset_id)

        if payload.name is not None:
            dataset.name = payload.name
        if payload.status is not None:
            dataset.status = payload.status
        if payload.language_coverage is not None:
            dataset.language_coverage = payload.language_coverage

        return self.repository.update(dataset)

    def delete_dataset(self, dataset_id):
        dataset = self.get_dataset(dataset_id)
        active_job = (
            self.repository.db.query(ImportJob)
            .filter(
                ImportJob.dataset_id == dataset_id,
                ImportJob.status.in_(
                    {
                        ImportJobStatus.QUEUED,
                        ImportJobStatus.VALIDATING,
                        ImportJobStatus.IMPORTING,
                    }
                ),
            )
            .first()
        )
        if active_job is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Wait for active imports to finish before deleting this dataset.",
            )

        dataset_files = (
            self.repository.db.query(DatasetFile)
            .filter(DatasetFile.dataset_id == dataset_id)
            .all()
        )
        if dataset_files:
            storage = BlobStorageService()
            for dataset_file in dataset_files:
                storage.delete_file(dataset_file.object_key)

        record_ids = (
            self.repository.db.query(Record.id)
            .filter(Record.dataset_id == dataset_id)
            .subquery()
        )
        self.repository.db.query(Review).filter(
            Review.record_id.in_(record_ids)
        ).delete(synchronize_session=False)
        self.repository.db.query(Annotation).filter(
            Annotation.record_id.in_(record_ids)
        ).delete(synchronize_session=False)
        self.repository.db.query(Assignment).filter(
            Assignment.record_id.in_(record_ids)
        ).delete(synchronize_session=False)
        self.repository.db.query(ImportJob).filter(
            ImportJob.dataset_id == dataset_id
        ).delete(synchronize_session=False)
        self.repository.db.query(DatasetFile).filter(
            DatasetFile.dataset_id == dataset_id
        ).delete(synchronize_session=False)

        self.repository.delete(dataset)
