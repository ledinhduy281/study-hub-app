PYTHON ?= python3
DUCKDB_PATH ?= $(CURDIR)/data/studyhub_dwh.duckdb
DBT_DIR ?= $(CURDIR)/dbt

.PHONY: install ingest build test docs publish verify unit-test run

install:
	$(PYTHON) -m pip install -r requirements.txt

ingest:
	$(PYTHON) ingest.py

build:
	cd $(DBT_DIR) && DUCKDB_PATH=$(DUCKDB_PATH) dbt build --profiles-dir . && cp target/run_results.json target/build_results.json

test:
	cd $(DBT_DIR) && DUCKDB_PATH=$(DUCKDB_PATH) dbt test --profiles-dir .

docs:
	cd $(DBT_DIR) && DUCKDB_PATH=$(DUCKDB_PATH) dbt docs generate --profiles-dir .

publish:
	$(PYTHON) publish.py

verify:
	$(PYTHON) verify.py

unit-test:
	$(PYTHON) -m pytest tests -v

run: ingest build docs publish verify
