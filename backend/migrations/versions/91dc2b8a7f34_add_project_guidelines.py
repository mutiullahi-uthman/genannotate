"""Add versioned project annotation guidelines."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "91dc2b8a7f34"
down_revision: Union[str, Sequence[str], None] = "c14f6e2a9b73"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


DEFAULT_CONTENT = """# Annotation guidelines

## Project purpose
Describe the purpose and scope of this project.

## Annotation task
Explain what annotators should identify and how to record each decision.

## Definitions and examples
Define project-specific labels and include examples where helpful.

## Unclear or missing information
Explain how to handle ambiguous, incomplete, or inaudible content.

## Safety and escalation
Describe any risk indicators and the project-approved escalation process.
"""


def upgrade() -> None:
    op.create_table(
        "project_guidelines",
        sa.Column("project_id", sa.UUID(), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column(
            "status",
            sa.String(length=16),
            server_default="DRAFT",
            nullable=False,
        ),
        sa.Column("created_by_id", sa.UUID(), nullable=True),
        sa.Column("published_by_id", sa.UUID(), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED')",
            name=op.f("ck_project_guidelines_status"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_id"],
            ["users.id"],
            name=op.f("fk_project_guidelines_created_by_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["projects.id"],
            name=op.f("fk_project_guidelines_project_id_projects"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["published_by_id"],
            ["users.id"],
            name=op.f("fk_project_guidelines_published_by_id_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_project_guidelines")),
        sa.UniqueConstraint(
            "project_id",
            "version_number",
            name="uq_project_guidelines_project_version",
        ),
    )
    op.create_index(
        op.f("ix_project_guidelines_project_id"),
        "project_guidelines",
        ["project_id"],
        unique=False,
    )
    op.create_table(
        "guideline_acknowledgements",
        sa.Column("guideline_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column(
            "acknowledged_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["guideline_id"],
            ["project_guidelines.id"],
            name=op.f("fk_guideline_acknowledgements_guideline_id_project_guidelines"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_guideline_acknowledgements_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_guideline_acknowledgements"),
        ),
        sa.UniqueConstraint(
            "guideline_id",
            "user_id",
            name="uq_guideline_acknowledgements_guideline_user",
        ),
    )
    op.create_index(
        op.f("ix_guideline_acknowledgements_guideline_id"),
        "guideline_acknowledgements",
        ["guideline_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_guideline_acknowledgements_user_id"),
        "guideline_acknowledgements",
        ["user_id"],
        unique=False,
    )
    op.execute(
        sa.text(
            "INSERT INTO project_guidelines "
            "(id, project_id, version_number, content, status) "
            "SELECT gen_random_uuid(), id, 1, :content, 'DRAFT' FROM projects"
        ).bindparams(content=DEFAULT_CONTENT)
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_guideline_acknowledgements_user_id"),
        table_name="guideline_acknowledgements",
    )
    op.drop_index(
        op.f("ix_guideline_acknowledgements_guideline_id"),
        table_name="guideline_acknowledgements",
    )
    op.drop_table("guideline_acknowledgements")
    op.drop_index(
        op.f("ix_project_guidelines_project_id"),
        table_name="project_guidelines",
    )
    op.drop_table("project_guidelines")
