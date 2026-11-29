from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import aggregate_order_by
from sqlalchemy.orm import Session

from app.errors import AppError
from app.orders.models import Quote, WorkOrder
from app.orders.schemas import OrderStatus
from app.recurrence.models import MaintenanceReminder
from app.recurrence.schemas import (
    DashboardView,
    Forecast,
    MonthRevenue,
    OpenStage,
    Period,
    Revenue,
    TopService,
)
from app.recurrence.service import LOCAL_ZONE, local_midnight

ZERO = Decimal("0.00")


def period_dates(
    period: Period, today: date, start: date | None, end: date | None
) -> tuple[date, date]:
    if period == "month":
        return today.replace(day=1), today
    if period == "30" or period == "90":
        return today - timedelta(days=int(period) - 1), today
    if (
        start is None
        or end is None
        or not (date(1900, 1, 1) <= start <= end <= date(9998, 12, 31) and (end - start).days < 366)
    ):
        raise AppError(
            422,
            "invalid_period",
            "Informe um período de até 366 dias, com início anterior ou igual ao fim.",
            {"query.start": "Confira a data inicial.", "query.end": "Confira a data final."},
        )
    return start, end


def next_month(day: date) -> date:
    return date(day.year + day.month // 12, day.month % 12 + 1, 1)


def dashboard(db: Session, company_id: UUID, start: date, end: date, today: date) -> DashboardView:
    """Aggregate one work order per finished visit and keep projected values separate."""
    lower, upper = local_midnight(start), local_midnight(end + timedelta(days=1))
    amount = sa.case((WorkOrder.without_quote, WorkOrder.service_amount), else_=Quote.total)
    month = sa.cast(
        sa.func.date_trunc("month", sa.func.timezone(LOCAL_ZONE.key, WorkOrder.closed_at)),
        sa.Date,
    )
    completed = (
        sa.select(
            WorkOrder.service_id.label("service_id"),
            WorkOrder.service_name.label("service_name"),
            WorkOrder.closed_at.label("closed_at"),
            month.label("month"),
            amount.label("amount"),
        )
        .outerjoin(Quote, sa.and_(Quote.id == WorkOrder.quote_id, Quote.company_id == company_id))
        .where(
            WorkOrder.company_id == company_id,
            WorkOrder.status == "finished",
            WorkOrder.closed_at >= lower,
            WorkOrder.closed_at < upper,
            sa.or_(WorkOrder.without_quote, Quote.status == "approved"),
        )
        .subquery()
    )
    total, count, priced = db.execute(
        sa.select(
            sa.func.sum(completed.c.amount), sa.func.count(), sa.func.count(completed.c.amount)
        ).select_from(completed)
    ).one()
    average = (total / priced).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if priced else None
    billing = Revenue(
        amount=total if total is not None else ZERO,
        finished_count=count,
        unpriced_count=count - priced,
        average_ticket=average,
    )
    monthly_totals = dict(
        (month, amount)
        for month, amount in db.execute(
            sa.select(completed.c.month, sa.func.sum(completed.c.amount)).group_by(
                completed.c.month
            )
        )
    )
    monthly = []
    bucket = start.replace(day=1)
    while bucket <= end:
        monthly.append(MonthRevenue(month=bucket, amount=monthly_totals.get(bucket) or ZERO))
        bucket = next_month(bucket)

    # Group by service identity, using the most recent name snapshot in the period.
    current_name = sa.func.array_agg(
        aggregate_order_by(
            completed.c.service_name, completed.c.closed_at.desc(), completed.c.service_name.asc()
        )
    )[1]
    visits = sa.func.count()
    top_rows = db.execute(
        sa.select(current_name, visits, sa.func.sum(completed.c.amount))
        .group_by(completed.c.service_id)
        .order_by(visits.desc(), current_name, completed.c.service_id)
        .limit(5)
    )
    top = [TopService(name=name, count=qty, amount=value or ZERO) for name, qty, value in top_rows]
    stage = (WorkOrder.steps.op("->")(WorkOrder.current_step)).op("->>")("name")
    stage_rows = db.execute(
        sa.select(stage, visits)
        .where(WorkOrder.company_id == company_id, WorkOrder.status == "open")
        .group_by(stage)
        .order_by(visits.desc(), stage)
    )
    stages = [OpenStage(name=name, count=qty) for name, qty in stage_rows]
    counted_statuses = {
        status: count
        for status, count in db.execute(
            sa.select(WorkOrder.status, visits)
            .where(
                WorkOrder.company_id == company_id,
                WorkOrder.created_at >= lower,
                WorkOrder.created_at < upper,
            )
            .group_by(WorkOrder.status)
        )
    }
    phases: tuple[OrderStatus, ...] = ("open", "finished", "canceled")
    statuses = {phase: counted_statuses.get(phase, 0) for phase in phases}

    forecast_end = today + timedelta(days=29)
    due = MaintenanceReminder.due_date
    upcoming = due.between(today, forecast_end)
    estimate = MaintenanceReminder.estimated_amount
    forecast_count, forecast_value, no_estimate, overdue = db.execute(
        sa.select(
            visits.filter(upcoming),
            sa.func.sum(estimate).filter(upcoming),
            visits.filter(upcoming, estimate.is_(None)),
            visits.filter(due < today),
        ).where(
            MaintenanceReminder.company_id == company_id,
            MaintenanceReminder.status == "scheduled",
        )
    ).one()
    return DashboardView(
        start=start,
        end=end,
        revenue=billing,
        top_services=top,
        monthly=monthly,
        open_count=sum(item.count for item in stages),
        open_stages=stages,
        statuses=statuses,
        forecast=Forecast(
            start=today,
            end=forecast_end,
            count=forecast_count,
            estimated_amount=forecast_value or ZERO,
            unpriced_count=no_estimate,
            overdue_count=overdue,
        ),
    )
