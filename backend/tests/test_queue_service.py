import unittest
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

from fastapi import HTTPException

from app.core.enums import RecordState
from app.services.assignment_service import AssignmentService
from app.services.queue_service import QueueService


class QueueServiceTests(unittest.TestCase):
    def test_queue_stats_use_one_grouped_query(self):
        db = Mock()
        project_id = uuid4()
        db.query.return_value.filter.return_value.group_by.return_value.all.return_value = [
            SimpleNamespace(state=RecordState.ASSIGNED, count=2),
            SimpleNamespace(state=RecordState.RETURNED, count=1),
        ]

        result = QueueService(db).get_queue_stats(uuid4(), project_id)

        self.assertEqual(
            result,
            {
                "assigned": 2,
                "in_progress": 0,
                "submitted": 0,
                "returned": 1,
                "flagged": 0,
            },
        )
        db.query.assert_called_once()
        self.assertEqual(
            db.query.return_value.filter.call_args.args[1].right.value,
            project_id,
        )

    def test_queue_reads_only_fields_displayed_in_the_queue(self):
        record_id = uuid4()
        project_id = uuid4()
        db = Mock()
        db.query.return_value.filter.return_value.order_by.return_value.all.return_value = [
            SimpleNamespace(
                id=record_id,
                record_id="record-1",
                language="YORUBA",
                state=RecordState.ASSIGNED,
            )
        ]

        records = QueueService(db).get_my_queue(uuid4(), project_id)

        self.assertEqual(
            records,
            [
                {
                    "id": record_id,
                    "record_id": "record-1",
                    "language": "YORUBA",
                    "state": RecordState.ASSIGNED,
                }
            ],
        )
        self.assertEqual(
            db.query.return_value.filter.call_args.args[1].right.value,
            project_id,
        )


class AssignmentBatchReadTests(unittest.TestCase):
    def test_manual_assignment_fetches_all_records_in_one_read(self):
        first_record = SimpleNamespace(
            id=uuid4(),
            assignee_id=None,
            state=RecordState.UNASSIGNED,
        )
        second_record = SimpleNamespace(
            id=uuid4(),
            assignee_id=None,
            state=RecordState.UNASSIGNED,
        )
        repository = Mock()
        repository.db = Mock()
        repository.get_records.return_value = [first_record, second_record]
        db = repository.db
        assignee_id = uuid4()
        service = AssignmentService(repository, db)
        service._validate_assignee = Mock()
        service.audit_service.log = Mock()

        assignments = service.assign_records_manually(
            [first_record.id, second_record.id],
            assignee_id,
            uuid4(),
        )

        repository.get_records.assert_called_once_with(
            [first_record.id, second_record.id]
        )
        repository.get_record.assert_not_called()
        self.assertEqual(len(assignments), 2)
        db.commit.assert_called_once()


class AssignmentUnassignTests(unittest.TestCase):
    def test_unassign_clears_assignee_and_lock_but_keeps_assignment_history(self):
        record = SimpleNamespace(
            id=uuid4(),
            assignee_id=uuid4(),
            state=RecordState.IN_PROGRESS,
            locked_by_id=uuid4(),
            locked_until=object(),
        )
        repository = Mock()
        repository.db = Mock()
        repository.get_records.return_value = [record]
        service = AssignmentService(repository, repository.db)
        service.audit_service.log = Mock()
        unassigned_by_id = uuid4()

        result = service.unassign_records([record.id], unassigned_by_id)

        self.assertEqual(result, [record])
        self.assertIsNone(record.assignee_id)
        self.assertEqual(record.state, RecordState.UNASSIGNED)
        self.assertIsNone(record.locked_by_id)
        self.assertIsNone(record.locked_until)
        service.audit_service.log.assert_called_once()
        self.assertEqual(
            service.audit_service.log.call_args.kwargs["after_value"],
            {"assignee_id": None, "state": RecordState.UNASSIGNED.value},
        )
        repository.db.commit.assert_called_once()

    def test_unassign_rejects_duplicate_record_ids(self):
        repository = Mock()
        repository.db = Mock()
        service = AssignmentService(repository, repository.db)
        record_id = uuid4()

        with self.assertRaises(HTTPException) as error:
            service.unassign_records([record_id, record_id], uuid4())

        self.assertEqual(error.exception.status_code, 422)
        repository.get_records.assert_not_called()
        repository.db.commit.assert_not_called()


if __name__ == "__main__":
    unittest.main()
