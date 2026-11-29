from datetime import timedelta
from decimal import Decimal
from uuid import UUID, uuid5

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import Company, Role, User
from app.orders.models import Workflow, WorkOrder
from app.orders.schemas import OrderCreate
from app.orders.service import close_order, create_order
from app.recurrence.models import MaintenanceReminder
from app.recurrence.schemas import ReminderFields
from app.recurrence.service import local_midnight, local_today, schedule
from app.registry.models import CatalogItem, CatalogKind, Customer, Equipment


def seed_recurrence(db: Session, company_id: UUID) -> None:
    """Populate stable demo visits and opportunities with dates relative to first provisioning."""
    db.execute(select(Company.id).where(Company.id == company_id).with_for_update()).scalar_one()
    actor = db.scalars(
        select(User)
        .where(User.company_id == company_id, User.active, User.role == Role.ADMIN)
        .order_by(User.id)
    ).first()
    if actor is None:
        return

    today = local_today()
    for key, area, label, name, days_ago, amount, next_days, estimate in (
        ("recent", "clima", "DEMO-CLIMA-01", "split", 0, "195.00", 5, "215.00"),
        ("past", "clima", "DEMO-CLIMA-01", "split", 37, "179.00", 20, None),
        ("older", "clima", "DEMO-CLIMA-01", "split", 72, "185.00", 68, "200.00"),
        ("inactive", "tecnica", "DEMO-TEC-01", "diagnostico", 210, "95.00", -3, "110.00"),
    ):
        visit_id = uuid5(company_id, f"recurrence-visit:{key}")
        reminder_id = uuid5(company_id, f"recurrence-reminder:{key}")
        if db.get(MaintenanceReminder, reminder_id) is not None:
            continue
        customer = db.get(Customer, uuid5(company_id, f"customer:{area}"))
        equipment = db.get(Equipment, uuid5(company_id, f"equipment:{label}"))
        catalog = db.get(CatalogItem, uuid5(company_id, f"catalog:{name}"))
        flow = db.get(Workflow, uuid5(company_id, f"workflow:{area}"))
        if (
            not customer
            or customer.archived_at
            or not equipment
            or equipment.archived_at
            or not catalog
            or catalog.archived_at
            or catalog.kind != CatalogKind.SERVICE
            or not flow
            or flow.archived_at
        ):
            continue
        order = db.get(WorkOrder, visit_id)
        if order is None:
            closed = local_midnight(today - timedelta(days=days_ago))
            order = create_order(
                db,
                actor,
                OrderCreate(
                    customer_id=customer.id,
                    equipment_id=equipment.id,
                    workflow_id=flow.id,
                    service_id=catalog.id,
                    without_quote=True,
                    service_amount=Decimal(amount),
                ),
                order_id=visit_id,
                created_at=closed - timedelta(hours=24),
            )
            close_order(db, order, actor, closed_at=closed)
        schedule(
            db,
            actor,
            ReminderFields(
                due_date=today + timedelta(days=next_days),
                interval_days=days_ago + next_days,
                estimated_amount=Decimal(estimate) if estimate is not None else None,
                note="Programação fictícia para demonstração.",
                service_id=catalog.id,
            ),
            customer.id,
            equipment.id,
            source=order,
            reminder_id=reminder_id,
        )
    db.commit()
