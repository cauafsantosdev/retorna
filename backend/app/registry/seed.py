from decimal import Decimal
from uuid import UUID, uuid5

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.auth.models import Company
from app.registry.models import CatalogItem, CatalogKind, Customer, Equipment

DEMO_CUSTOMERS = (
    (
        "oficina",
        "Frota Aurora (Fictícia)",
        "frota@aurora.example.com",
        "Manutenção de veículos leves.",
    ),
    (
        "clima",
        "Ateliê Brisa (Fictício)",
        "equipe@brisa.example.com",
        "Equipamento de climatização.",
    ),
    (
        "tecnica",
        "Estúdio Pinhão (Fictício)",
        "oficina@pinhao.example.com",
        "Equipamentos usados em bancada.",
    ),
)

DEMO_EQUIPMENT = (
    ("oficina", "Veículo leve", "Via Clara", "Hatch Executivo", "DEMO-AUTO-01"),
    ("clima", "Ar-condicionado split", "Ar da Serra", "Split 12000", "DEMO-CLIMA-01"),
    ("tecnica", "Notebook", "Circuito Sul", "Bancada 14", "DEMO-TEC-01"),
    ("tecnica", "Impressora", "Linha Norte", "Jato Compacto", "DEMO-TEC-02"),
    ("tecnica", "Notebook", "Circuito Sul", "Bancada Demo", "DEMO-APRESENTACAO"),
)

DEMO_ITEMS = (
    ("revisao", "Revisão preventiva de veículo leve", CatalogKind.SERVICE, "240.00"),
    ("filtro", "Filtro de ar automotivo", CatalogKind.PART, "56.90"),
    ("lubrificante", "Lubrificante multiuso", CatalogKind.MATERIAL, "38.50"),
    ("split", "Limpeza de ar-condicionado split", CatalogKind.SERVICE, "195.00"),
    ("isolante", "Isolante térmico", CatalogKind.MATERIAL, "24.90"),
    ("diagnostico", "Diagnóstico de notebook", CatalogKind.SERVICE, "95.00"),
    ("ventoinha", "Ventoinha de notebook", CatalogKind.PART, "82.30"),
)


def seed_registry(db: Session, company_id: UUID) -> None:
    """Insert synthetic records by stable IDs, leaving existing edits intact."""

    db.execute(select(Company.id).where(Company.id == company_id).with_for_update()).scalar_one()
    for key, name, email, notes in DEMO_CUSTOMERS:
        db.execute(
            insert(Customer)
            .values(
                id=uuid5(company_id, f"customer:{key}"),
                company_id=company_id,
                name=name,
                email=email,
                notes=notes,
            )
            .on_conflict_do_nothing(index_elements=[Customer.id])
        )
    for key, category, brand, model, identifier in DEMO_EQUIPMENT:
        customer_id = uuid5(company_id, f"customer:{key}")
        customer = db.get(Customer, customer_id)
        if customer is not None and customer.archived_at is None:
            db.execute(
                insert(Equipment)
                .values(
                    id=uuid5(company_id, f"equipment:{identifier}"),
                    company_id=company_id,
                    customer_id=customer_id,
                    category=category,
                    brand=brand,
                    model=model,
                    identifier=identifier,
                )
                .on_conflict_do_nothing(index_elements=[Equipment.id])
            )
    for key, name, kind, price in DEMO_ITEMS:
        db.execute(
            insert(CatalogItem)
            .values(
                id=uuid5(company_id, f"catalog:{key}"),
                company_id=company_id,
                name=name,
                kind=kind,
                unit_price=Decimal(price),
            )
            .on_conflict_do_nothing(index_elements=[CatalogItem.id])
        )
    db.commit()
