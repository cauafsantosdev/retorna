from alembic import context

from app.auth import models as models
from app.config import get_settings
from app.db import Base, get_engine
from app.evidence import models as evidence_models  # noqa: F401
from app.orders import models as order_models  # noqa: F401
from app.portal import models as portal_models  # noqa: F401
from app.recurrence import models as recurrence_models  # noqa: F401
from app.registry import models as registry_models  # noqa: F401

if context.is_offline_mode():
    context.configure(
        url=get_settings().database_url.get_secret_value(),
        target_metadata=Base.metadata,
        literal_binds=True,
    )
    with context.begin_transaction():
        context.run_migrations()
else:
    with get_engine().connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata)
        with context.begin_transaction():
            context.run_migrations()
