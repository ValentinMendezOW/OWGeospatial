.PHONY: setup dev api web test lint sample-data demo docker-up docker-down

PYTHON ?= python3
VENV_BIN ?= .venv/bin

setup:
	$(PYTHON) -m venv .venv
	$(VENV_BIN)/pip install -e "apps/api[dev]"
	cd apps/web && npm ci
	cd apps/web && npx playwright install chromium
	$(VENV_BIN)/python scripts/generate_sample_data.py

dev:
	$(MAKE) -j2 api web

api:
	$(VENV_BIN)/uvicorn app.main:app --app-dir apps/api --reload --port 8000

web:
	cd apps/web && npm run dev

test:
	$(VENV_BIN)/pytest apps/api/tests
	cd apps/web && npm test
	cd apps/web && npm run build
	cd apps/web && npm run test:e2e

lint:
	$(VENV_BIN)/ruff check apps/api
	cd apps/web && npm run lint

sample-data:
	$(VENV_BIN)/python scripts/generate_sample_data.py

demo:
	$(VENV_BIN)/python scripts/verify_demo.py

docker-up:
	docker compose up --build

docker-down:
	docker compose down
