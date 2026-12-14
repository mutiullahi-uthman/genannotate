import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select

from app.api.imports.router import delete_import_job, execute_import
from app.core.enums import ImportJobStatus
from app.models.record import Record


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

    def test_deletes_failed_job_and_source_file(self):
        self.db.query.side_effect = [
            self.query_result(first=self.job),
            self.query_result(first=self.dataset_file),
            self.query_result(count=0),
        ]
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
        self.db.commit.assert_called_once()

    def test_rejects_active_job(self):
        self.job.status = ImportJobStatus.QUEUED
        self.db.query.side_effect = [self.query_result(first=self.job)]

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
        self.db.query.side_effect = [
            self.query_result(first=self.job),
            self.query_result(first=dataset_version),
            self.query_result(subquery=select(Record.id).subquery()),
            self.query_result(first=None),
            self.query_result(first=None),
            self.query_result(count=0),
            self.query_result(first=self.dataset_file),
            self.query_result(rows=[]),
            self.query_result(count=0),
            self.query_result(),
            self.query_result(),
        ]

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
        self.db.query.side_effect = [
            self.query_result(first=self.job),
            self.query_result(first=dataset_version),
            self.query_result(subquery=select(Record.id).subquery()),
            self.query_result(first=annotation),
        ]

        with self.assertRaises(HTTPException) as error:
            delete_import_job(self.job.id, self.db)

        self.assertEqual(error.exception.status_code, 409)
        self.db.delete.assert_not_called()
        self.db.commit.assert_not_called()


if __name__ == "__main__":
    unittest.main()
