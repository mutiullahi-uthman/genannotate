"""Allow pending dataset files without a checksum."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c14f6e2a9b73"
down_revision: Union[str, Sequence[str], None] = "b7f2d4a91c30"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column(
        "dataset_files",
        "checksum",
        existing_type=sa.String(length=255),
        nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "dataset_files",
        "checksum",
        existing_type=sa.String(length=255),
        nullable=False,
    )
