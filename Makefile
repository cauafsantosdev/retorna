COMPOSE := docker compose
CHECK := $(COMPOSE) run --rm --no-deps --build -T

.PHONY: up down build migrate health lint test typecheck e2e seed demo-build demo-up reset-demo deploy rollback health-prod

DEPLOY_SCRIPT := $(dir $(lastword $(MAKEFILE_LIST)))scripts/deploy.sh

up:
	$(COMPOSE) up --build --detach --wait frontend

down:
	$(COMPOSE) --profile checks down

build:
	$(COMPOSE) build backend frontend

migrate:
	$(COMPOSE) run --rm --build -T backend alembic upgrade head

health:
	$(COMPOSE) exec -T frontend node --input-type=module < scripts/health.mjs

lint:
	$(CHECK) backend-check sh -ec 'ruff check . && ruff format --check .'
	$(CHECK) frontend-check pnpm lint

test:
	$(COMPOSE) run --rm --build -T backend-check sh -ec 'alembic upgrade head && alembic check && pytest -q -p no:cacheprovider'

typecheck:
	$(CHECK) backend-check mypy
	$(CHECK) frontend-check pnpm typecheck

e2e:
	sh scripts/e2e.sh

seed: migrate
	$(COMPOSE) run --rm backend python -m app.auth.seed

demo-build:
	sh scripts/demo.sh build

demo-up:
	sh scripts/demo.sh up

reset-demo:
	sh scripts/demo.sh reset

deploy:
	bash "$(DEPLOY_SCRIPT)" deploy "$(IMAGE_TAG)"

rollback:
	bash "$(DEPLOY_SCRIPT)" rollback

health-prod:
	bash "$(DEPLOY_SCRIPT)" health
