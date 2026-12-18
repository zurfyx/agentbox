IMAGE ?= agentbox-runtime:dev
SHELL := bash

.DEFAULT_GOAL := help

.PHONY: check test test-unit test-static lint format format-check docs-check docs-lint docs-reference install-hooks docker-build help

check: test lint format-check ## Run the complete local/CI quality gate (no network; prose rules: make docs-lint)

test: ## Run all deterministic tests (no Docker or network)
	npm test

test-unit: ## Run CLI, state, and runtime contract tests
	npm run test:unit

test-static: ## Run repository policy and syntax tests
	npm run test:static

lint: ## Run ShellCheck on shell entry points
	npm run lint

format-check: ## Check shell formatting without changing files
	npm run format:check

docs-check: ## Quickly check the command reference is current and skills are linked (npm test does too)
	npm run docs:check

docs-lint: ## Run the prose rules on README.md and docs/ (Vale; npm run docs:setup once)
	npm run docs:lint

docs-reference: ## Write docs/commands.md and the help's grammar from cli.json
	npm run docs:reference

format: ## Format shell entry points
	npm run format

install-hooks: ## Install pinned development dependencies and the Husky hook
	npm install

docker-build: ## Build the payload-free development runtime image
	docker build -t "$(IMAGE)" .

help: ## Show available targets
	@awk 'BEGIN {FS = ":.*## "}; /^[a-zA-Z_-]+:.*## / {printf "  %-16s %s\n", $$1, $$2}' $(MAKEFILE_LIST)
