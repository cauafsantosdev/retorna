from sqlalchemy.orm import Session

from app.db import get_engine
from app.evidence.service import pending_cleanup, try_purge
from app.evidence.storage import get_storage


def main() -> None:
    with Session(get_engine()) as db:
        storage = get_storage()
        failures = sum(not try_purge(db, storage, row) for row in pending_cleanup(db))
    if failures:
        raise SystemExit("Há evidências com limpeza pendente. Tente novamente.")
    print("Limpeza de evidências concluída.")


if __name__ == "__main__":
    main()
