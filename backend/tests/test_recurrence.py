from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from uuid import UUID

import pytest
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session
from test_orders import Office
from test_orders import office as office

from app.orders.models import WorkOrder
from app.recurrence import service
from app.recurrence.models import MaintenanceReminder
from app.recurrence.seed import seed_recurrence


def reminder_fields(office: Office, due: date) -> dict[str, object]:
    return {"service_id": office.record("catalog:diagnostico"), "due_date": due.isoformat()}


def test_finalization_conversion_and_history(office: Office) -> None:
    quote = office.quote()
    quote_path = f"/quotes/{quote['id']}"
    checklist = office.record("checklist:diagnostico")
    order = office.order(quote["id"], checklist_template_id=checklist)
    path = f"/orders/{order['id']}"
    data = {
        **reminder_fields(office, service.local_today() + timedelta(days=2)),
        "interval_days": 90,
        "estimated_amount": "850.75",
        "note": "Retorno de bancada.",
    }
    office.write(path + "/finish", role="technician", status=409)
    office.write(path + "/recurrence", data, status=409)
    office.write(quote_path + "/send")
    office.write(quote_path + "/decision", {"status": "approved"})
    assert office.write(path + "/finish", role="technician", status=409)["error"]["code"] == (
        "checklist_incomplete"
    )
    for item in order["checklist_items"]:
        if item["required"]:
            office.write(
                f"{path}/checklist/{item['id']}",
                {"completed": True},
                method="PUT",
                role="technician",
            )
    office.write(path + "/finish", role="technician")
    office.write(path + "/recurrence", data, role="technician", status=403)
    reminder = office.write(path + "/recurrence", data, role="attendant", status=201)
    office.write(path + "/recurrence", data, role="attendant", status=409)
    assert office.read(path + "/recurrence")["next"]["id"] == reminder["id"]
    reminder_path = f"/recurrence/{reminder['id']}"
    assert office.read("/recurrence?window=7&status=scheduled")["total"] == 1
    assert office.read(reminder_path)["source_order"]["id"] == order["id"]
    office.read(reminder_path, role="foreign-admin", status=404)
    setup = {"workflow_id": office.record("workflow:tecnica"), "without_quote": True}
    office.write(reminder_path + "/convert", setup, role="foreign-admin", status=404)
    office.write(
        reminder_path + "/convert", {**setup, "equipment_id": order["equipment_id"]}, status=422
    )
    with ThreadPoolExecutor(2) as pool:
        results = list(
            pool.map(
                lambda _: office.write(reminder_path + "/convert", setup, role="attendant"),
                range(2),
            )
        )
    new_order = results[0]
    assert new_order["id"] != order["id"]
    assert new_order["id"] == results[1]["id"]
    assert new_order["equipment_id"] == order["equipment_id"]
    related_orders = office.read(f"/orders?equipment_id={order['equipment_id']}")["items"]
    assert (
        sum(
            row["id"]
            not in {order["id"], office.record("order:checklist"), office.record("order:tecnica")}
            for row in related_orders
        )
        == 1
    )
    assert office.read(reminder_path)["status"] == "converted"
    assert office.read("/dashboard")["forecast"]["count"] == 0
    new_path = f"/orders/{new_order['id']}"
    assert office.read(new_path + "/recurrence")["origin"]["id"] == reminder["id"]
    finished = office.write(new_path + "/finish", role="technician")
    office.write(new_path + "/finish", role="technician")
    record = office.read(reminder_path)
    assert record["status"] == "completed"
    assert record["resolved_at"] == finished["closed_at"]
    assert record["generated_order"] == {
        "id": new_order["id"],
        "number": new_order["number"],
        "status": "finished",
    }
    assert office.write(reminder_path + "/convert", setup)["id"] == new_order["id"]


def test_agenda_filters_and_cancellation(office: Office, monkeypatch: pytest.MonkeyPatch) -> None:
    today = date(2025, 2, 4)
    monkeypatch.setattr(service, "local_today", lambda: today)
    created = []
    for day in (6, -1, 7, 29, 30, 89, 90, 0):
        body = {**office.equipment, **reminder_fields(office, today + timedelta(days=day))}
        row = office.write("/recurrence", body, status=201)
        assert row["estimated_amount"] is None
        created.append(row["id"])
    assert [r["id"] for r in office.read("/recurrence?window=7")["items"]] == [
        created[7],
        created[0],
    ]
    assert office.read("/recurrence?window=30")["total"] == 4
    assert office.read("/recurrence?window=90")["total"] == 6
    assert office.read("/recurrence?window=overdue")["items"][0]["id"] == created[1]
    body["customer_id"] = office.record("customer:clima")
    office.write("/recurrence", body, status=404)
    body.update(office.equipment)
    office.write("/recurrence", {**body, "estimated_amount": "-1"}, status=422)
    office.write("/recurrence", {**body, "interval_days": 0}, status=422)
    reminder_path = f"/recurrence/{created[1]}"
    canceled = office.write(reminder_path + "/cancel")
    assert canceled["status"] == "canceled"
    assert canceled == office.write(reminder_path + "/cancel")
    assert office.read("/recurrence?window=overdue")["total"] == 0
    assert office.read("/recurrence?window=all&status=canceled")["total"] == 1
    setup = {"workflow_id": office.record("workflow:tecnica"), "without_quote": True}
    office.write(reminder_path + "/convert", setup, status=409)
    converted_path = f"/recurrence/{created[0]}"
    order = office.write(converted_path + "/convert", setup)
    office.write(converted_path + "/cancel", status=409)
    closed = office.write(f"/orders/{order['id']}/cancel", {"reason": "Cliente cancelou."})
    reminder = office.read(converted_path)
    assert reminder["status"] == "canceled"
    assert reminder["resolved_at"] == closed["closed_at"]
    assert office.write(converted_path + "/convert", setup)["id"] == order["id"]


def test_inactivity_uses_last_finished_local_date(
    office: Office, monkeypatch: pytest.MonkeyPatch
) -> None:
    today = date(2025, 8, 20)
    monkeypatch.setattr(service, "local_today", lambda: today)
    current_day = today - timedelta(days=180)
    earlier = office.order()
    recent = office.order()
    for row in (earlier, recent):
        office.write(f"/orders/{row['id']}/finish")
    with Session(office.engine) as db:
        for row, days_before in ((earlier, 2), (recent, 0)):
            last_local_minute = service.local_midnight(current_day + timedelta(days=1))
            db.execute(
                update(WorkOrder)
                .where(WorkOrder.id == UUID(row["id"]))
                .values(closed_at=last_local_minute - timedelta(minutes=1, days=days_before))
            )
        db.commit()
    assert office.read("/recurrence/settings") == {"inactivity_days": 180}
    inactive = office.read("/recurrence/inactivity")["items"]
    assert [(row["id"], row["last_finished_on"]) for row in inactive] == [
        (office.equipment["customer_id"], current_day.isoformat()),
    ]
    no_history = office.read("/recurrence/inactivity?status=no_history")["items"]
    assert [row["id"] for row in no_history] == [office.record("customer:oficina")]
    office.write(
        "/recurrence/settings", {"inactivity_days": 181}, method="PUT", role="attendant", status=403
    )
    office.write("/recurrence/settings", {"inactivity_days": 181}, method="PUT")
    assert office.read("/recurrence/inactivity")["total"] == 0
    assert office.read("/recurrence/inactivity?status=no_history")["items"] == no_history


def test_dashboard_known_amounts_and_boundaries(
    office: Office, monkeypatch: pytest.MonkeyPatch
) -> None:
    today = date(2025, 2, 28)
    monkeypatch.setattr(service, "local_today", lambda: today)
    quote = office.write(
        "/quotes",
        {
            **office.equipment,
            "items": [
                {
                    "catalog_id": office.record("catalog:diagnostico"),
                    "quantity": "1",
                    "unit_price": "200.40",
                }
            ],
        },
        status=201,
    )
    quote_path = f"/quotes/{quote['id']}"
    office.write(quote_path + "/send")
    office.write(quote_path + "/decision", {"status": "approved"})
    rejected = office.quote()
    rejected_order = office.order(rejected["id"])
    office.write(f"/quotes/{rejected['id']}/send")
    office.write(f"/quotes/{rejected['id']}/decision", {"status": "rejected"})
    office.write(f"/orders/{rejected_order['id']}/finish", status=409)
    canceled = office.order(service_amount="999.00")
    office.write(f"/orders/{canceled['id']}/cancel", {"reason": "Cancelamento de ensaio."})
    finished_rows = (
        (office.order(quote["id"]), datetime(2025, 1, 1, 3, tzinfo=UTC)),
        (office.order(service_amount="101.01"), datetime(2025, 2, 1, 2, 59, tzinfo=UTC)),
        (office.order(service_amount="0"), datetime(2025, 2, 1, 3, tzinfo=UTC)),
        (office.order(), datetime(2025, 3, 1, 2, 59, tzinfo=UTC)),
        (office.order(service_amount="876.00"), datetime(2025, 1, 1, 2, 59, tzinfo=UTC)),
        (office.order(service_amount="543.00"), datetime(2025, 3, 1, 3, tzinfo=UTC)),
    )
    for row, _ in finished_rows:
        office.write(f"/orders/{row['id']}/finish")
    with Session(office.engine) as db:
        for row, at in finished_rows:
            db.execute(
                update(WorkOrder)
                .where(WorkOrder.id == UUID(row["id"]))
                .values(
                    closed_at=at,
                    created_at=at,
                )
            )
        for row in (rejected_order, canceled):
            moment = datetime(2025, 2, 1, 3, tzinfo=UTC)
            db.execute(
                update(WorkOrder)
                .where(WorkOrder.id == UUID(row["id"]))
                .values(
                    created_at=moment,
                    closed_at=moment if row == canceled else None,
                )
            )
        db.commit()

    for offset, price in ((0, "300.00"), (29, None), (4, "0"), (-1, "900.00"), (30, "800.00")):
        office.write(
            "/recurrence",
            {
                **office.equipment,
                **reminder_fields(office, today + timedelta(days=offset)),
                "estimated_amount": price,
            },
            status=201,
        )

    path = "/dashboard?period=custom&start=2025-01-01&end=2025-02-28"
    result = office.read(path, role="attendant")
    assert result["revenue"] == {
        "amount": "301.41",
        "finished_count": 4,
        "unpriced_count": 1,
        "average_ticket": "100.47",
    }
    assert result["monthly"] == [
        {"month": "2025-01-01", "amount": "301.41"},
        {"month": "2025-02-01", "amount": "0.00"},
    ]
    assert result["top_services"] == [
        {"name": "Diagnóstico de notebook", "count": 4, "amount": "301.41"},
    ]
    assert result["statuses"] == {"open": 1, "finished": 4, "canceled": 1}
    assert result["open_count"] == 3
    assert sum(row["count"] for row in result["open_stages"]) == 3
    assert result["forecast"] == {
        "start": "2025-02-28",
        "end": "2025-03-29",
        "count": 3,
        "estimated_amount": "300.00",
        "unpriced_count": 1,
        "overdue_count": 1,
    }
    month = office.read("/dashboard")
    assert month["start"] == "2025-02-01"
    assert month["revenue"]["finished_count"] == 2
    assert month["revenue"]["average_ticket"] == "0.00"
    assert office.read("/dashboard?period=30")["start"] == "2025-01-30"
    assert office.read("/dashboard?period=90")["start"] == "2024-12-01"
    office.read("/dashboard?period=custom&start=2025-02-01&end=2024-01-01", status=422)
    office.read(path, role="technician", status=403)
    foreign = office.read(path, role="foreign-admin")
    assert foreign["revenue"]["average_ticket"] is None
    assert foreign["forecast"]["count"] == 0
    assert foreign["open_count"] == 0


def test_local_simulations_persist_and_require_permissions(office: Office) -> None:
    order = office.order()
    path = f"/orders/{order['id']}"
    simulation = path + "/fiscal"
    assert office.read(simulation) is None
    office.write(simulation, {"kind": "nfe"}, status=409)
    office.write(simulation, {"kind": "nfe"}, role="attendant", status=403)
    office.write(path + "/finish", role="technician")
    office.write(simulation, {"kind": "nfe"}, role="technician", status=403)
    office.write(simulation, {"kind": "nfe"}, role="foreign-admin", status=404)
    csrf_missing = office.headers["admin"].copy()
    del csrf_missing["X-CSRF-Token"]
    assert (
        office.client.post(
            "/api/v1" + simulation, headers=csrf_missing, json={"kind": "nfe"}
        ).status_code
        == 403
    )
    with ThreadPoolExecutor(2) as pool:
        records = list(pool.map(lambda _: office.write(simulation, {"kind": "nfse"}), range(2)))
    first = records[0]
    assert records[1] == first
    assert first["reference"].startswith("SIMULACAO-")
    assert office.read(simulation) == first
    office.write(simulation, {"kind": "nfe"}, status=409)

    reminder = office.write(
        "/recurrence",
        {
            **office.equipment,
            **reminder_fields(office, service.local_today()),
        },
        status=201,
    )
    reminder_message = f"/recurrence/{reminder['id']}/notifications"
    office.write(reminder_message, {"channel": "email"}, role="foreign-admin", status=404)
    office.write(path + "/notifications", {"channel": "whatsapp"}, role="technician", status=403)
    update_notice = office.write(
        path + "/notifications",
        {"channel": "whatsapp"},
        role="attendant",
        status=201,
    )
    reminder_notice = office.write(
        reminder_message,
        {"channel": "email"},
        role="attendant",
        status=201,
    )
    assert update_notice["order_id"] == order["id"]
    assert reminder_notice["reminder_id"] == reminder["id"]
    assert reminder_notice["actor_name"] == "Operador attendant"
    assert reminder_notice["created_at"]
    assert reminder_notice["status"] == update_notice["status"] == "SIMULADO"
    assert office.read("/notifications?kind=reminder&channel=email")["items"] == [reminder_notice]
    assert office.read("/notifications", role="foreign-admin")["total"] == 0


def test_seed_keeps_relative_history_and_existing_records(office: Office) -> None:
    with Session(office.engine) as db:
        seed_recurrence(db, office.company)
        seed_recurrence(db, office.company)
        assert db.scalar(select(func.count()).select_from(MaintenanceReminder)) == 4
    forecast = office.read("/dashboard")["forecast"]
    assert forecast["estimated_amount"] == "215.00"
    assert forecast["overdue_count"] == 1
    assert Decimal(office.read("/dashboard?period=90")["revenue"]["amount"]) == Decimal("559.00")
