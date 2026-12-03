import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from app.core.enums import RecordState
from app.services.reporting_service import ReportingService


class DashboardReportingTests(unittest.TestCase):
    def test_dashboard_workflow_includes_every_record_state(self):
        db = Mock()
        db.query.return_value.group_by.return_value.all.return_value = [
            SimpleNamespace(state=RecordState.IMPORTED, count=3),
            SimpleNamespace(state=RecordState.RETURNED, count=2),
            SimpleNamespace(state=RecordState.APPROVED, count=1),
        ]

        result = ReportingService(db).dashboard_summary()

        self.assertEqual(result["total_records"], 6)
        self.assertEqual(result["approved_records"], 1)
        self.assertEqual(
            result["record_workflow"],
            [
                {"state": state.value, "count": count}
                for state, count in (
                    (RecordState.IMPORTED, 3),
                    (RecordState.UNASSIGNED, 0),
                    (RecordState.ASSIGNED, 0),
                    (RecordState.IN_PROGRESS, 0),
                    (RecordState.SUBMITTED, 0),
                    (RecordState.FLAGGED, 0),
                    (RecordState.SUPERVISOR_REVIEW, 0),
                    (RecordState.RETURNED, 2),
                    (RecordState.APPROVED, 1),
                    (RecordState.EXPORTED, 0),
                )
            ],
        )


if __name__ == "__main__":
    unittest.main()
