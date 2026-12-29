from alembic import context
from sqlalchemy import create_engine

from taskflow_worker.config import load_database_settings

engine = create_engine(load_database_settings().sqlalchemy_url)

with engine.connect() as connection:
    context.configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()
