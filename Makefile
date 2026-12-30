.PHONY: up down restart logs ps build docker-build build-backend test deploy dev-up dev-down dev-logs prod-up prod-down lint format format-check architecture-check security-check

COMPOSE = docker compose
DEV_COMPOSE = $(COMPOSE) -f compose.yml -f infrastructure/compose.dev.yml
PNPM ?= $(shell if command -v pnpm >/dev/null 2>&1; then echo pnpm; else echo "npx --yes pnpm@12.30.1"; fi)

up: dev-up

down:
	$(DEV_COMPOSE) down

restart:
	$(DEV_COMPOSE) restart

logs:
	$(DEV_COMPOSE) logs -f nginx frontend backend

ps:
	$(DEV_COMPOSE) ps

build:
	$(PNPM) --dir frontend build

build-backend:
	npm run build --prefix backend

test:
	npm test --prefix backend
	$(PNPM) --dir frontend test

deploy:
	./scripts/deploy-serv00.sh

docker-build:
	$(DEV_COMPOSE) build

dev-up:
	$(DEV_COMPOSE) stop backend frontend
	$(DEV_COMPOSE) run --rm --no-deps --user root backend npm ci --cache /tmp/npm-cache
	$(DEV_COMPOSE) build frontend
	$(DEV_COMPOSE) run --rm --no-deps --user root frontend pnpm install --frozen-lockfile --store-dir /app/node_modules/.pnpm-store
	$(DEV_COMPOSE) up --build -d

dev-down:
	$(DEV_COMPOSE) down

dev-logs:
	$(DEV_COMPOSE) logs -f nginx frontend backend

prod-up:
	$(COMPOSE) up --build -d

prod-down:
	$(COMPOSE) down

lint:
	backend/node_modules/.bin/oxlint frontend/src backend/src

format:
	backend/node_modules/.bin/oxfmt --config frontend/.oxfmtrc.json frontend/src
	backend/node_modules/.bin/oxfmt --config backend/.oxfmtrc.json backend/src

format-check:
	backend/node_modules/.bin/oxfmt --check --config frontend/.oxfmtrc.json frontend/src
	backend/node_modules/.bin/oxfmt --check --config backend/.oxfmtrc.json backend/src

architecture-check:
	cd backend && node_modules/.bin/depcruise --config dependency-cruiser.config.cjs ../frontend/src src

security-check:
	npm audit --prefix backend --audit-level=moderate
	$(PNPM) --dir frontend audit --audit-level moderate
