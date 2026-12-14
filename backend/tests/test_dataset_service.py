import unittest
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

from fastapi import HTTPException

from app.services.dataset_service import DatasetService


class DeleteDatasetTests(unittest.TestCase):
    def test_rejects_deletion_while_import_is_active(self):
        repository = Mock()
        repository.get_by_id.return_value = SimpleNamespace(id=uuid4())
        repository.db.query.return_value.filter.return_value.first.return_value = (
            SimpleNamespace(id=uuid4())
        )

        with self.assertRaises(HTTPException) as error:
            DatasetService(repository).delete_dataset(uuid4())

        self.assertEqual(error.exception.status_code, 409)
        repository.delete.assert_not_called()


if __name__ == "__main__":
    unittest.main()
