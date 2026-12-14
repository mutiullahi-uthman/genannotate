import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import HTTPException

from app.api.imports.router import execute_import
from app.core.enums import ImportJobStatus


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


if __name__ == "__main__":
    unittest.main()
