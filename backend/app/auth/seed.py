import argparse
import sys
from getpass import GetPassWarning, getpass
from uuid import UUID
from warnings import catch_warnings, simplefilter

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth.models import Company, Role, User
from app.auth.security import hash_password
from app.db import get_engine
from app.orders.seed import seed_orders
from app.recurrence.seed import seed_recurrence
from app.registry.seed import seed_registry

DEMO_COMPANY_ID = UUID("e09b8b45-3e65-4126-ae1c-6a9bda24b434")
DEMO_EMAIL = "admin@oficina-horizonte.example.com"


def seed_demo(db: Session, password: str) -> bool:
    """Provision the initial demo administrator without overwriting existing accounts."""

    db.execute(
        insert(Company)
        .values(id=DEMO_COMPANY_ID, name="Oficina Horizonte")
        .on_conflict_do_nothing()
    )
    db.execute(
        select(Company.id).where(Company.id == DEMO_COMPANY_ID).with_for_update()
    ).scalar_one()
    if db.scalar(select(User.id).where(User.company_id == DEMO_COMPANY_ID).limit(1)):
        db.commit()
        return False
    db.add(
        User(
            company_id=DEMO_COMPANY_ID,
            name="Administração Horizonte",
            email=DEMO_EMAIL,
            role=Role.ADMIN,
            password_hash=hash_password(password),
        )
    )
    db.commit()
    return True


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Provisionar a empresa e o administrador de demonstração."
    )
    parser.add_argument(
        "--password-stdin", action="store_true", help="Ler a senha de uma linha da entrada padrão."
    )
    args = parser.parse_args()
    try:
        if args.password_stdin:
            password = sys.stdin.readline(130).removesuffix("\n")
        else:
            with catch_warnings():
                simplefilter("error", GetPassWarning)
                password = getpass("Senha inicial (12 a 128 caracteres): ")
                if password != getpass("Confirme a senha: "):
                    raise SystemExit("As senhas não conferem.")
    except (EOFError, GetPassWarning, KeyboardInterrupt):
        raise SystemExit(
            "Use um terminal interativo ou forneça a senha pela entrada padrão."
        ) from None
    if not 12 <= len(password) <= 128:
        raise SystemExit("A senha precisa ter entre 12 e 128 caracteres.")
    try:
        with Session(get_engine()) as db:
            created = seed_demo(db, password)
            seed_registry(db, DEMO_COMPANY_ID)
            seed_orders(db, DEMO_COMPANY_ID)
            seed_recurrence(db, DEMO_COMPANY_ID)
    except SQLAlchemyError:
        raise SystemExit(
            "Falha ao provisionar. Verifique a conexão e execute as migrações."
        ) from None
    if created:
        print(f"Empresa de demonstração criada. E-mail de acesso: {DEMO_EMAIL}")
    else:
        print("A empresa de demonstração já está provisionada.")
    print("Cadastros fictícios de demonstração disponíveis.")


if __name__ == "__main__":
    main()
