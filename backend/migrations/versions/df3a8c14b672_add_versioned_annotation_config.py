"""Add versioned annotation configuration and support partial drafts."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "df3a8c14b672"
down_revision: Union[str, Sequence[str], None] = "91dc2b8a7f34"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


FREQUENCY_CATEGORY = sa.Enum(
    "DAILY",
    "SEVERAL_DAYS",
    "MORE_THAN_HALF_THE_DAYS",
    "NEARLY_EVERY_DAY",
    "NOT_STATED",
    "NOT_APPLICABLE",
    name="frequency_category",
)
CULTURAL_FLAG = sa.Enum(
    "NONE",
    "PRESENT",
    "NEEDS_REVIEW",
    name="cultural_flag",
)
RISK_LEVEL = sa.Enum(
    "NONE",
    "NEEDS_REVIEW",
    "HIGH",
    name="risk_level",
)


def upgrade() -> None:
    op.add_column(
        "dataset_versions",
        sa.Column("codebook_id", sa.UUID(), nullable=True),
    )
    op.add_column(
        "dataset_versions",
        sa.Column(
            "annotation_config",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text(
                """'{"frequency_options":[],"cultural_flag_options":[],"risk_options":[]}'::jsonb"""
            ),
            nullable=False,
        ),
    )
    op.create_foreign_key(
        "fk_dataset_versions_codebook_id_codebooks",
        "dataset_versions",
        "codebooks",
        ["codebook_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_dataset_versions_codebook_id",
        "dataset_versions",
        ["codebook_id"],
        unique=False,
    )
    op.execute(
        sa.text(
            "UPDATE dataset_versions AS version "
            "SET codebook_id = dataset.codebook_id "
            "FROM datasets AS dataset "
            "WHERE dataset.id = version.dataset_id "
            "AND dataset.codebook_id IS NOT NULL"
        )
    )

    op.alter_column(
        "annotations",
        "construct",
        existing_type=sa.String(length=255),
        nullable=True,
    )
    op.alter_column(
        "annotations",
        "evidence_span",
        existing_type=sa.Text(),
        nullable=True,
    )
    op.add_column(
        "annotations",
        sa.Column("evidence_start", sa.Integer(), nullable=True),
    )
    op.add_column(
        "annotations",
        sa.Column("evidence_end", sa.Integer(), nullable=True),
    )
    op.alter_column(
        "annotations",
        "frequency",
        existing_type=FREQUENCY_CATEGORY,
        type_=sa.String(length=100),
        postgresql_using="frequency::text",
        nullable=True,
    )
    op.alter_column(
        "annotations",
        "cultural_flag",
        existing_type=CULTURAL_FLAG,
        type_=sa.String(length=100),
        postgresql_using="cultural_flag::text",
        nullable=True,
    )
    op.alter_column(
        "annotations",
        "risk_level",
        existing_type=RISK_LEVEL,
        type_=sa.String(length=100),
        postgresql_using="risk_level::text",
        nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "annotations",
        "risk_level",
        existing_type=sa.String(length=100),
        type_=RISK_LEVEL,
        postgresql_using="risk_level::risk_level",
        nullable=False,
    )
    op.alter_column(
        "annotations",
        "cultural_flag",
        existing_type=sa.String(length=100),
        type_=CULTURAL_FLAG,
        postgresql_using="cultural_flag::cultural_flag",
        nullable=False,
    )
    op.alter_column(
        "annotations",
        "frequency",
        existing_type=sa.String(length=100),
        type_=FREQUENCY_CATEGORY,
        postgresql_using="frequency::frequency_category",
        nullable=False,
    )
    op.drop_column("annotations", "evidence_end")
    op.drop_column("annotations", "evidence_start")
    op.alter_column(
        "annotations",
        "evidence_span",
        existing_type=sa.Text(),
        nullable=False,
    )
    op.alter_column(
        "annotations",
        "construct",
        existing_type=sa.String(length=255),
        nullable=False,
    )
    op.drop_index(
        "ix_dataset_versions_codebook_id",
        table_name="dataset_versions",
    )
    op.drop_constraint(
        "fk_dataset_versions_codebook_id_codebooks",
        "dataset_versions",
        type_="foreignkey",
    )
    op.drop_column("dataset_versions", "annotation_config")
    op.drop_column("dataset_versions", "codebook_id")
