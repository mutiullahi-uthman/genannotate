import unittest
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.database.base import Base
from app.models.project import Project
from app.models.project_guideline import (
    GuidelineAcknowledgement,
    ProjectGuideline,
)
from app.models.user import User
from app.services.guideline_service import (
    acknowledge_current_guideline,
    get_current_draft,
    get_current_published_guideline,
    has_acknowledged_current_guideline,
    initialize_project_guidelines,
    publish_guideline_draft,
    require_current_guideline_acknowledgement,
    save_guideline_draft,
)


class ProjectGuidelineServiceTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(
            self.engine,
            tables=[
                Project.__table__,
                User.__table__,
                ProjectGuideline.__table__,
                GuidelineAcknowledgement.__table__,
            ],
        )
        self.db = Session(self.engine)
        self.project = Project(name="Research", slug=f"research-{uuid4().hex}")
        self.user = User(
            firebase_uid=f"firebase-{uuid4().hex}",
            email=f"{uuid4().hex}@example.test",
            full_name="Annotator",
        )
        self.db.add_all([self.project, self.user])
        self.db.flush()
        initialize_project_guidelines(
            self.db,
            self.project.id,
            self.user.id,
        )
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_published_versions_require_a_fresh_acknowledgement(self):
        save_guideline_draft(
            self.db,
            self.project.id,
            self.user.id,
            "## First version\nAnnotate the evidence span.",
        )
        first = publish_guideline_draft(
            self.db,
            self.project.id,
            self.user.id,
        )

        self.assertEqual(first.version_number, 1)
        self.assertFalse(
            has_acknowledged_current_guideline(
                self.db,
                self.project.id,
                self.user.id,
            )
        )
        with self.assertRaises(HTTPException) as raised:
            require_current_guideline_acknowledgement(
                self.db,
                self.project.id,
                self.user.id,
            )
        self.assertEqual(raised.exception.status_code, 403)

        acknowledge_current_guideline(
            self.db,
            self.project.id,
            self.user.id,
        )
        self.assertTrue(
            has_acknowledged_current_guideline(
                self.db,
                self.project.id,
                self.user.id,
            )
        )

        draft = get_current_draft(self.db, self.project.id)
        self.assertIsNotNone(draft)
        self.assertEqual(draft.version_number, 2)
        save_guideline_draft(
            self.db,
            self.project.id,
            self.user.id,
            "## Updated version\nEscalate high-risk content.",
        )
        publish_guideline_draft(
            self.db,
            self.project.id,
            self.user.id,
        )

        current = get_current_published_guideline(
            self.db,
            self.project.id,
        )
        self.assertEqual(current.version_number, 2)
        self.assertFalse(
            has_acknowledged_current_guideline(
                self.db,
                self.project.id,
                self.user.id,
            )
        )

    def test_annotation_is_allowed_before_any_guideline_is_published(self):
        self.assertTrue(
            has_acknowledged_current_guideline(
                self.db,
                self.project.id,
                self.user.id,
            )
        )


if __name__ == "__main__":
    unittest.main()
