import argparse
import sys
from getpass import GetPassWarning, getpass
from uuid import UUID, uuid5
from warnings import catch_warnings, simplefilter

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth.models import Company, Role, User
from app.auth.security import hash_password
from app.config import get_settings
from app.db import get_engine
from app.demo import seed_showcase
from app.errors import AppError
from app.evidence.storage import StorageError, get_storage
from app.orders.seed import seed_orders
from app.recurrence.seed import seed_recurrence
from app.registry.seed import seed_registry

DEMO_COMPANY_ID = UUID("e09b8b45-3e65-4126-ae1c-6a9bda24b434")
DEMO_EMAIL = "admin@oficina-horizonte.example.com"
DEMO_STAFF = (
    ("atendimento@oficina-horizonte.example.com", "Atendimento Horizonte", Role.ATTENDANT),
    ("tecnico@oficina-horizonte.example.com", "Bancada Horizonte", Role.TECHNICIAN),
)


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
    if db.scalar(
        select(User.id).where(User.company_id == DEMO_COMPANY_ID, User.role == Role.ADMIN).limit(1)
    ):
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


def seed_staff(db: Session, passwords: tuple[str, str]) -> None:
    """Add missing demo roles, preserving profiles, edits, sessions and account state."""
    db.execute(
        select(Company.id).where(Company.id == DEMO_COMPANY_ID).with_for_update()
    ).scalar_one()
    for (email, name, role), password in zip(DEMO_STAFF, passwords, strict=True):
        # Older data may already have a user with this address.
        user_id = uuid5(DEMO_COMPANY_ID, f"staff:{role}")
        if db.scalar(select(User.id).where((User.id == user_id) | (User.email == email))):
            continue
        db.execute(
            insert(User)
            .values(
                id=user_id,
                company_id=DEMO_COMPANY_ID,
                email=email,
                name=name,
                role=role,
                password_hash=hash_password(password),
            )
            .on_conflict_do_nothing()
        )
    db.commit()


def read_password(*, stdin: bool, label: str) -> str:
    if stdin:
        password = sys.stdin.readline(130).removesuffix("\n")
    else:
        with catch_warnings():
            simplefilter("error", GetPassWarning)
            password = getpass(f"{label} (12 a 128 caracteres): ")
            if password != getpass("Confirme a senha: "):
                raise SystemExit("As senhas não conferem.")
    if not 12 <= len(password) <= 128 or "\x00" in password:
        raise SystemExit("A senha precisa ter entre 12 e 128 caracteres válidos.")
    return password


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Provisionar os dados fictícios da Oficina Horizonte."
    )
    inputs = parser.add_mutually_exclusive_group()
    inputs.add_argument(
        "--password-stdin", action="store_true", help="Ler uma senha para os perfis no modo local."
    )
    inputs.add_argument(
        "--passwords-stdin",
        action="store_true",
        help="Ler três linhas: senhas de administrador, atendente e técnico.",
    )
    parser.add_argument(
        "--allow-production", action="store_true", help="Autorizar seed aditivo em produção."
    )
    args = parser.parse_args()
    settings = get_settings()
    production = settings.app_env == "production"
    if production and (not args.allow_production or args.password_stdin):
        raise SystemExit("Em produção, autorize o seed explicitamente e use três senhas distintas.")
    try:
        password = read_password(
            stdin=args.password_stdin or args.passwords_stdin,
            label="Senha da administração" if production else "Senha inicial da demonstração",
        )
        if production or args.passwords_stdin:
            staff_passwords = (
                read_password(stdin=args.passwords_stdin, label="Senha do atendimento"),
                read_password(stdin=args.passwords_stdin, label="Senha da bancada técnica"),
            )
        else:
            staff_passwords = (password, password)
    except (EOFError, GetPassWarning, KeyboardInterrupt):
        raise SystemExit(
            "Use um terminal interativo ou forneça a senha pela entrada padrão."
        ) from None
    if production and len({password, *staff_passwords}) != 3:
        raise SystemExit("Use uma senha distinta para cada perfil em produção.")
    try:
        with Session(get_engine()) as db:
            created = seed_demo(db, password)
            seed_staff(db, staff_passwords)
            seed_registry(db, DEMO_COMPANY_ID)
            seed_orders(db, DEMO_COMPANY_ID)
            seed_recurrence(db, DEMO_COMPANY_ID)
            order_number = seed_showcase(db, DEMO_COMPANY_ID, get_storage())
    except SQLAlchemyError:
        raise SystemExit(
            "Falha ao provisionar. Verifique a conexão e execute as migrações."
        ) from None
    except (AppError, StorageError, ValueError):
        raise SystemExit(
            "Falha no cenário demonstrativo. Confira os cadastros e o armazenamento."
        ) from None
    if created:
        print(f"Empresa de demonstração criada. E-mail de acesso: {DEMO_EMAIL}")
    else:
        print("A empresa de demonstração já está provisionada.")
    print("Cadastros fictícios de demonstração disponíveis.")
    if order_number is not None:
        print(f"Roteiro da demonstração: OS-{order_number} · Circuito Sul Bancada Demo.")


if __name__ == "__main__":
    main()
