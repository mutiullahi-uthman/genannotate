import unittest
from types import SimpleNamespace
from unittest.mock import Mock, call, patch
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select

from app.api.imports.router import (
    delete_import_job,
    execute_import,
    list_dataset_import_jobs,
)
from app.core.enums import ImportJobStatus
from app.models.annotation import Annotation
from app.models.assignment import Assignment
from app.models.dataset_file import DatasetFile
from app.models.dataset_version import DatasetVersion
from app.models.import_job import ImportJob
from app.models.record import Record
from app.models.review import Review
from app.models.user import User


class ExecuteImportTests(unittest.TestCase):
    def setUp(self):
        self.job = SimpleNamespace(
            id=uuid4(),
            status=ImportJobStatus.PENDING,
        )
        self.db = Mock()
        self.db.query.return_value.filter.return_value.first.return_value = (
            self.job
        )

    def test_queues_pending_job_for_background_validation(self):
        with patch(
            "app.api.imports.router.process_import_job"
        ) as process_import_job:
            response = execute_import(self.job.id, self.db)

        self.assertEqual(
            response,
            {"job_id": str(self.job.id), "status": "queued"},
        )
        self.assertEqual(self.job.status, ImportJobStatus.QUEUED)
        self.db.commit.assert_called_once()
        process_import_job.delay.assert_called_once_with(str(self.job.id))

    def test_rejects_jobs_that_are_not_pending_or_validated(self):
        self.job.status = ImportJobStatus.FAILED

        with patch(
            "app.api.imports.router.process_import_job"
        ) as process_import_job:
            with self.assertRaises(HTTPException) as error:
                execute_import(self.job.id, self.db)

        self.assertEqual(error.exception.status_code, 400)
        self.db.commit.assert_not_called()
        process_import_job.delay.assert_not_called()


class ListDatasetImportJobsTests(unittest.TestCase):
    def test_returns_import_numbers_files_and_uploaders(self):
        newer_job = SimpleNamespace(
            id=uuid4(),
            status=ImportJobStatus.COMPLETED,
            total_rows=10,
            valid_rows=10,
            invalid_rows=0,
            error_message=None,
        )
        older_job = SimpleNamespace(
            id=uuid4(),
            status=ImportJobStatus.FAILED,
            total_rows=0,
            valid_rows=0,
            invalid_rows=0,
            error_message="Import failed",
        )
        query = Mock()
        query.join.return_value = query
        query.outerjoin.return_value = query
        query.filter.return_value = query
        query.order_by.return_value = query
        query.all.return_value = [
            (newer_job, "latest.csv", "Alex Smith"),
            (older_job, "earlier.csv", "Sam Lee"),
        ]
        db = Mock()
        db.query.return_value = query

        result = list_dataset_import_jobs(uuid4(), db)

        actual = [
            (job["number"], job["file_name"], job["uploaded_by"])
            for job in result
        ]
        self.assertEqual(
            actual,
            [(2, "latest.csv", "Alex Smith"), (1, "earlier.csv", "Sam Lee")],
        )


class DeleteImportJobTests(unittest.TestCase):
    def setUp(self):
        self.job = SimpleNamespace(
            id=uuid4(),
            dataset_id=uuid4(),
            dataset_file_id=uuid4(),
            dataset_version_id=None,
            status=ImportJobStatus.VALIDATION_FAILED,
        )
        self.dataset_file = SimpleNamespace(
            id=self.job.dataset_file_id,
            dataset_id=self.job.dataset_id,
            dataset_version_id=None,
            object_key="projects/test/source.csv",
        )
        self.db = Mock()
        self.db.connection.return_value.execute.return_value.first.return_value = (
            None
        )

    @staticmethod
    def query_result(
        *,
        first=None,
        rows=None,
        count=0,
        subquery=None,
    ):
        query = Mock()
        query.filter.return_value = query
        query.first.return_value = first
        query.all.return_value = [] if rows is None else rows
        query.count.return_value = count
        query.subquery.return_value = subquery
        return query

    def configure_queries(self, dataset_version=None, annotation=None):
        def query_for(entity):
            if entity is ImportJob:
                return self.query_result(first=self.job)
            if entity is DatasetVersion:
                return self.query_result(first=dataset_version)
            if entity is Record.id:
                return self.query_result(
                    subquery=select(Record.id).subquery()
                )
            if entity is Annotation.id:
                return self.query_result(first=annotation)
            if entity is Review.id:
                return self.query_result()
            if entity is DatasetFile:
                return self.query_result(
                    first=self.dataset_file,
                    rows=[],
                )
            if entity is ImportJob.id:
                return self.query_result(count=0)
            if entity is Assignment or entity is Record:
                return self.query_result()
            self.fail(f"Unexpected database query: {entity!r}")

        self.db.query.side_effect = query_for

    def test_deletes_failed_job_and_source_file(self):
        self.configure_queries()
        with patch(
            "app.api.imports.router.BlobStorageService"
        ) as storage_service:
            response = delete_import_job(self.job.id, self.db)

        self.assertEqual(response.status_code, 204)
        storage_service.return_value.delete_file.assert_called_once_with(
            self.dataset_file.object_key
        )
        self.db.delete.assert_any_call(self.dataset_file)
        self.db.delete.assert_any_call(self.job)
        self.db.assert_has_calls(
            [
                call.delete(self.job),
                call.flush(),
                call.delete(self.dataset_file),
                call.flush(),
                call.commit(),
            ]
        )
        self.db.commit.assert_called_once()

    def test_keeps_source_file_when_another_import_job_references_it(self):
        self.db.query.side_effect = [
            self.query_result(first=self.job),
            self.query_result(first=self.dataset_file),
        ]
        self.db.connection.return_value.execute.return_value.first.return_value = (
            SimpleNamespace(id=uuid4())
        )

        with patch(
            "app.api.imports.router.BlobStorageService"
        ) as storage_service:
            response = delete_import_job(self.job.id, self.db)

        self.assertEqual(response.status_code, 204)
        self.db.delete.assert_called_once_with(self.job)
        storage_service.assert_not_called()
        self.db.commit.assert_called_once()

    def test_rejects_active_job(self):
        self.job.status = ImportJobStatus.QUEUED
        self.configure_queries()

        with self.assertRaises(HTTPException) as error:
            delete_import_job(self.job.id, self.db)

        self.assertEqual(error.exception.status_code, 409)
        self.db.delete.assert_not_called()
        self.db.commit.assert_not_called()

    def test_deletes_only_completed_import_version(self):
        self.job.status = ImportJobStatus.COMPLETED
        self.job.dataset_version_id = uuid4()
        dataset_version = SimpleNamespace(
            id=self.job.dataset_version_id,
            dataset_id=self.job.dataset_id,
        )
        self.configure_queries(dataset_version=dataset_version)

        with patch(
            "app.api.imports.router.BlobStorageService"
        ) as storage_service:
            response = delete_import_job(self.job.id, self.db)

        self.assertEqual(response.status_code, 204)
        self.db.delete.assert_any_call(self.job)
        self.db.delete.assert_any_call(dataset_version)
        storage_service.return_value.delete_file.assert_called_once_with(
            self.dataset_file.object_key
        )
        self.db.commit.assert_called_once()

    def test_rejects_completed_version_with_annotation_work(self):
        self.job.status = ImportJobStatus.COMPLETED
        self.job.dataset_version_id = uuid4()
        dataset_version = SimpleNamespace(
            id=self.job.dataset_version_id,
            dataset_id=self.job.dataset_id,
        )
        annotation = SimpleNamespace(id=uuid4())
        self.configure_queries(
            dataset_version=dataset_version,
            annotation=annotation,
        )

        with self.assertRaises(HTTPException) as error:
            delete_import_job(self.job.id, self.db)

        self.assertEqual(error.exception.status_code, 409)
        self.db.delete.assert_not_called()
        self.db.commit.assert_not_called()


if __name__ == "__main__":
    unittest.main()
