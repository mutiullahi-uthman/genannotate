from sqlalchemy import func

from app.core.enums import RecordState
from app.models.record import Record


class QueueService:
    def __init__(self, db):
        self.db = db

    def get_my_queue(
        self,
        user_id,
        project_id,
    ):
        rows = (
            self.db.query(
                Record.id,
                Record.record_id,
                Record.language,
                Record.state,
            )
            .filter(
                Record.assignee_id == user_id,
                Record.project_id == project_id,
            )
            .order_by(
                Record.created_at.asc()
            )
            .all()
        )
        return [
            {
                "id": row.id,
                "record_id": row.record_id,
                "language": row.language,
                "state": row.state,
            }
            for row in rows
        ]

    def get_next_record(
        self,
        user_id,
        project_id,
    ):
        return (
            self.db.query(Record)
            .filter(
                Record.assignee_id == user_id,
                Record.project_id == project_id,
                Record.state.in_(
                    [
                        RecordState.ASSIGNED,
                        RecordState.RETURNED,
                    ]
                ),
            )
            .order_by(
                Record.created_at.asc()
            )
            .first()
        )

    def get_queue_stats(
        self,
        user_id,
        project_id,
    ):
        rows = (
            self.db.query(
                Record.state,
                func.count(Record.id).label("count"),
            )
            .filter(
                Record.assignee_id == user_id,
                Record.project_id == project_id,
            )
            .group_by(Record.state)
            .all()
        )
        counts = {
            (
                row.state.value
                if hasattr(row.state, "value")
                else row.state
            ): row.count
            for row in rows
        }

        return {
            "assigned": counts.get(RecordState.ASSIGNED.value, 0),
            "in_progress": counts.get(RecordState.IN_PROGRESS.value, 0),
            "submitted": counts.get(RecordState.SUBMITTED.value, 0),
            "returned": counts.get(RecordState.RETURNED.value, 0),
            "flagged": counts.get(RecordState.FLAGGED.value, 0),
        }

    def start_annotation(
        self,
        record_id,
        user_id,
        project_id,
    ):
        record = (
            self.db.query(Record)
            .filter(
                Record.id == record_id,
                Record.assignee_id == user_id,
                Record.project_id == project_id,
            )
            .first()
        )

        if not record:
            return None

        if record.state == RecordState.ASSIGNED:
            record.state = (
                RecordState.IN_PROGRESS
            )

            self.db.commit()
            self.db.refresh(record)

        return record