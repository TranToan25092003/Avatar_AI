# Convert Backend - Kiến Trúc Dự Án

```
convert-backend/
├── main.py              # Entry point của ứng dụng
├── config.py            # Cấu hình ứng dụng (env variables)
├── pyproject.toml       # Dependencies và project metadata
│
├── routers/             # API Routes (Controllers)
│   ├── __init__.py
│   └── ai.py            # AI endpoints (/ai/*)
│
├── schemas/             # Pydantic models (Request/Response)
│   ├── __init__.py
│   ├── chat.py          # ChatRequest, ChatResponse, Language
│   ├── question.py      # QuestionRequest
│   ├── response.py      # EmbeddingResponse
│   └── embedding.py     # Embedding schemas
│
├── services/            # Business Logic Layer
│   ├── __init__.py
│   ├── ai_service.py    # LLM service (DeepSeek)
│   └── arcface_service.py # Face embedding extraction
│
├── type_definitions/    # Enums & Constants
│   ├── __init__.py
│   ├── categories.py    # ServiceCategory enum
│   └── lang_map.py      # Language mapping
│
├── prompts/             # LLM Prompts
│   ├── __init__.py
│   └── system.py        # SYSTEM_PROMPT, SCRIPT_EDITOR_PROMPT
│
└── docs/                # Documentation
    ├── ARCHITECTURE.md  # File này
    └── README.md        # Hướng dẫn chạy project
```
