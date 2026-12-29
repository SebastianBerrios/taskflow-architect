"""Read model of the tasks and the log of processed events."""

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE task_projection (
            task_id       uuid PRIMARY KEY,
            owner_id      uuid NOT NULL,
            status        text NOT NULL,
            version       integer NOT NULL,
            created_at    timestamptz NOT NULL,
            completed_at  timestamptz,
            deleted       boolean NOT NULL,
            last_event_at timestamptz NOT NULL
        )
        """
    )
    op.execute("CREATE INDEX task_projection_owner ON task_projection (owner_id)")
    op.execute(
        """
        CREATE TABLE processed_events (
            event_id     uuid PRIMARY KEY,
            processed_at timestamptz NOT NULL DEFAULT now()
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE processed_events")
    op.execute("DROP TABLE task_projection")
