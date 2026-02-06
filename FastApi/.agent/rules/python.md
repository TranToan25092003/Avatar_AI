---
trigger: glob
globs: *.py, *.ipynb
---

# Repository Guidelines

## Project Structure and Module Organization

- `main.py` is the FastAPI entry point; `config.py` reads `.env` settings.
- `routers/` defines API endpoints (see `routers/ai.py`); keep routing thin.
- `services/` holds business logic (LLM chat, embeddings, workflows).
- `schemas/` contains Pydantic request/response models.
- `type_definitions/` stores enums/constants; `prompts/` stores LLM prompts.
- `tests/` contains pytest tests; `data/` holds local test assets; `docs/` has architecture notes; `public/` is for static files.

## Build, Test, and Development Commands

- `uv sync` install dependencies from `pyproject.toml`/`uv.lock`.
- `uv run main.py` run the server using the app entry point.
- `uv run uvicorn main:app --reload --host 0.0.0.0 --port 8000` dev server with auto-reload.
- `uv run pytest` run the test suite.
- `uv run black .` format Python code.

## Coding Style and Naming Conventions

- Python 3.12, 4-space indentation, and `black` formatting.
- `snake_case` for modules/functions/variables, `PascalCase` for classes, `UPPER_SNAKE_CASE` for constants.
- Keep request/response models in `schemas/` and logic in `services/` to avoid router bloat.

## Testing Guidelines

- Framework: `pytest`.
- Naming: files `tests/test_*.py`, functions `test_*`.
- Some tests (e.g., embedding loader) require local data under `data/` and API keys in `.env`; document prerequisites inside the test file.

## Configuration and Secrets

- Runtime config is managed via `.env` and `config.py` (`LLM_PROVIDER`, `DEEPSEEK_API_KEY`, `PINECONE_API_KEY`, `PORT`).
- Never commit `.env` or credentials; update docs when new env vars are added.

## Commit and Pull Request Guidelines

- Commit style uses short types with optional scope: `feat (rag): answer by rag`, `fix (stt): ...`, `build graph`, `lib: add ...`.
- PRs should include a summary, test commands run, and note any API or prompt changes; include screenshots only for UI-facing updates.
