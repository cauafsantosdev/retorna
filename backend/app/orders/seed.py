from uuid import UUID, uuid5

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import Company, Role, User
from app.orders import service
from app.orders.models import ChecklistTemplate, Workflow, WorkOrder
from app.orders.schemas import OrderCreate
from app.registry.models import CatalogItem, CatalogKind, Customer, Equipment

FLOWS = (
    (
        "oficina",
        "Oficina mecânica",
        [
            "Recebido",
            "Em avaliação",
            "Orçamento enviado",
            "Aguardando aprovação ou peças",
            "Em execução",
            "Em testes",
            "Pronto para retirada ou entrega",
            "Finalizado",
        ],
    ),
    ("clima", "Climatização", ["Visita agendada", "Inspeção técnica", "Higienização", "Entrega"]),
    (
        "tecnica",
        "Assistência técnica",
        ["Entrada", "Análise de bancada", "Orçamento enviado", "Reparo", "Retirada"],
    ),
)
COLORS = ("#28536b", "#096456", "#82560c", "#694a82")


def seed_orders(db: Session, company_id: UUID) -> None:
    """Provision three reusable workflows and independent examples of each lifecycle state."""

    db.execute(select(Company.id).where(Company.id == company_id).with_for_update()).scalar_one()
    actor = db.scalars(
        select(User)
        .where(User.company_id == company_id, User.active, User.role == Role.ADMIN)
        .order_by(User.id)
    ).first()
    if actor is None:
        raise ValueError("A demonstração requer um administrador ativo.")
    for key, name, steps in FLOWS:
        flow_id = uuid5(company_id, f"workflow:{key}")
        if db.get(Workflow, flow_id) is None:
            db.add(
                Workflow(
                    id=flow_id,
                    company_id=company_id,
                    name=name,
                    description="Modelo demonstrativo.",
                    steps=[
                        {"name": step, "color": COLORS[index % len(COLORS)], "public": index != 1}
                        for index, step in enumerate(steps)
                    ],
                )
            )
    db.flush()
    checklist_id = uuid5(company_id, "checklist:diagnostico")
    checklist = db.get(ChecklistTemplate, checklist_id)
    diagnosis = db.get(CatalogItem, uuid5(company_id, "catalog:diagnostico"))
    if (
        checklist is None
        and diagnosis
        and diagnosis.kind == CatalogKind.SERVICE
        and not diagnosis.archived_at
    ):
        checklist = ChecklistTemplate(
            id=checklist_id,
            company_id=company_id,
            service_id=diagnosis.id,
            name="Verificações de bancada",
            items=[
                {"description": "Conferir alimentação e carregador", "required": True},
                {"description": "Verificar inicialização do equipamento", "required": True},
                {"description": "Registrar recomendação complementar", "required": False},
            ],
        )
        db.add(checklist)
    db.flush()
    for key, flow_key, identifier, item, state in (
        ("oficina", "oficina", "DEMO-AUTO-01", "revisao", "open"),
        ("clima", "clima", "DEMO-CLIMA-01", "split", "finished"),
        ("tecnica", "tecnica", "DEMO-TEC-01", "diagnostico", "canceled"),
        ("checklist", "tecnica", "DEMO-TEC-01", "diagnostico", "open"),
    ):
        order_id = uuid5(company_id, f"order:{key}")
        if db.get(WorkOrder, order_id):
            continue
        customer = db.get(Customer, uuid5(company_id, f"customer:{flow_key}"))
        equipment = db.get(Equipment, uuid5(company_id, f"equipment:{identifier}"))
        catalog = db.get(CatalogItem, uuid5(company_id, f"catalog:{item}"))
        flow = db.get(Workflow, uuid5(company_id, f"workflow:{flow_key}"))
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
            or (key == "checklist" and (checklist is None or checklist.archived_at))
        ):
            continue
        order = service.create_order(
            db,
            actor,
            OrderCreate(
                customer_id=customer.id,
                equipment_id=equipment.id,
                workflow_id=flow.id,
                service_id=catalog.id,
                checklist_template_id=checklist_id if key == "checklist" else None,
                without_quote=True,
            ),
            order_id=order_id,
        )
        if state != "open":
            service.close_order(
                db,
                order,
                actor,
                cancel_reason="Visita cancelada a pedido do cliente."
                if state == "canceled"
                else None,
            )
    db.commit()
