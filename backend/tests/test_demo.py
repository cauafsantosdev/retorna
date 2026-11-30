from pathlib import Path
from secrets import token_urlsafe
from typing import BinaryIO
from uuid import UUID, uuid5

import pytest
from PIL import Image
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from test_orders import Office
from test_orders import office as office

from app.auth.models import Company, Role, User
from app.auth.seed import DEMO_COMPANY_ID, seed_demo, seed_staff
from app.demo import seed_showcase
from app.evidence.models import Attachment
from app.evidence.storage import LocalStorage, StorageError
from app.orders.models import OrderEvent, Quote, WorkOrder
from app.orders.seed import seed_orders
from app.recurrence.models import FiscalSimulation, MaintenanceReminder, NotificationLog
from app.recurrence.seed import seed_recurrence
from app.registry.seed import seed_registry


def test_demo_resumes_storage_and_preserves_edits(
    office: Office, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = LocalStorage(tmp_path)
    company_id = DEMO_COMPANY_ID
    password = token_urlsafe(24)
    order_id = uuid5(company_id, "order:showcase")

    original_put = storage.put

    def interrupted_put(key: UUID, file: BinaryIO, size: int, media_type: str) -> None:
        original_put(key, file, size, media_type)
        raise StorageError("simulated write interruption")

    def provision(db: Session, password: str) -> int | None:
        seed_demo(db, password)
        seed_staff(db, (password, password))
        seed_registry(db, company_id)
        seed_orders(db, company_id)
        seed_recurrence(db, company_id)
        return seed_showcase(db, company_id, storage)

    with Session(office.engine) as db:
        with monkeypatch.context() as patch:
            patch.setattr(storage, "put", interrupted_put)
            with pytest.raises(StorageError):
                provision(db, password)
        db.rollback()
        pending = db.scalars(select(Attachment).where(Attachment.order_id == order_id)).one()
        assert pending.stored_at is None and not pending.public
        key = pending.object_key

        number = provision(db, password)
        order = db.get(WorkOrder, order_id)
        assert order is not None and number == order.number
        quote = db.get(Quote, order.quote_id)
        assert quote is not None and quote.status == "sent"
        assert order.steps[order.current_step]["name"] == "Orçamento enviado"
        event = db.scalars(
            select(OrderEvent).where(OrderEvent.order_id == order_id, OrderEvent.public)
        ).one()
        assert event.public_note == "Orçamento disponível para consulta."
        assert pending.object_key == key and pending.stored_at and pending.public
        private = db.scalars(
            select(Attachment).where(Attachment.order_id == order_id, Attachment.public.is_(False))
        ).one()
        assert private.stored_at is not None and private.object_key != key
        with Image.open(tmp_path / key.hex) as image:
            assert image.size == (768, 480) and not image.getexif()
        assert len(list(tmp_path.iterdir())) == 2

        users = list(db.scalars(select(User).where(User.company_id == company_id)))
        assert {user.role for user in users} == set(Role)
        attendant = next(user for user in users if user.role == Role.ATTENDANT)
        password_hash = attendant.password_hash
        attendant.name = "Equipe editada"
        attendant.active = False
        pending.public = False
        order.public_note = "Observação da equipe"
        db.commit()

        assert provision(db, token_urlsafe(24)) == number
        assert order.public_note == "Observação da equipe"
        assert not pending.public and len(list(tmp_path.iterdir())) == 2
        assert not attendant.active and attendant.name == "Equipe editada"
        assert attendant.password_hash == password_hash
        assert db.get(Company, office.company) is not None
        assert db.scalar(select(func.count()).select_from(MaintenanceReminder)) == 4
        assert db.scalar(select(func.count()).select_from(NotificationLog)) == 1
        assert db.scalar(select(func.count()).select_from(FiscalSimulation)) == 1
