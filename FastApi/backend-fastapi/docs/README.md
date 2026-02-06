# Hướng Dẫn Chạy Dự Án

## 📋 Yêu Cầu Hệ Thống

- **Python**: 3.12 trở lên
- **UV**: Package manager (khuyến nghị)

---

## 🚀 Cài Đặt & Chạy

### Bước 1: Cài đặt UV (nếu chưa có)

```bash
# Windows (PowerShell)
irm https://astral.sh/uv/install.ps1 | iex

# macOS/Linux
curl -LsSf https://astral.sh/uv/install.sh | sh
```

### Bước 2: Clone và cài dependencies

```bash
# Di chuyển vào thư mục dự án
cd convert-backend

# Cài đặt dependencies với UV
uv sync
```

### Bước 3: Cấu hình Environment

Tạo file `.env` trong thư mục root:

```env
DEEPSEEK_API_KEY=your_deepseek_api_key_here
PORT=8000
```

### Bước 4: Chạy Server

```bash
# Chạy với UV
uv run main.py

# Hoặc chạy với uvicorn (dev mode với auto-reload)
uv run uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

---

## 🌐 Truy Cập API

Sau khi chạy, mở trình duyệt:

| URL                         | Mô tả                    |
| --------------------------- | ------------------------ |
| http://localhost:8000       | Root endpoint            |
| http://localhost:8000/docs  | Swagger UI (API docs)    |
| http://localhost:8000/redoc | ReDoc (alternative docs) |

---
