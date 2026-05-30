# 🛡️ SentrySOC AI — Enterprise Security Operations Center

A full-stack enterprise SOC platform with AI-powered threat analysis, incident management, and real-time monitoring.

---

## 🏗️ Architecture

```
sentrysoc/
├── backend/          # FastAPI Python backend
│   ├── main.py       # All API routes
│   ├── auth.py       # JWT authentication
│   ├── config.py     # Environment settings
│   ├── database.py   # PostgreSQL / SQLite engine
│   ├── models.py     # SQLAlchemy ORM models
│   ├── schemas.py    # Pydantic request/response schemas
│   ├── init_db.py    # Database seeder (demo data)
│   └── requirements.txt
├── src/
│   └── App.jsx       # React single-page application
├── public/
│   └── index.html
├── .env              # Environment variables (EDIT THIS)
├── .env.example      # Template
├── docker-compose.yml
└── package.json
```

---

## ⚡ Quick Start

### Option A — Local Development (Recommended)

**Prerequisites:** Python 3.10+, Node.js 18+

#### 1. Configure Environment
```bash
cp .env.example .env
# Edit .env and set:
#   ANTHROPIC_API_KEY=your_key_here    (get from console.anthropic.com)
#   SECRET_KEY=your-secret-key-here   (use a long random string in production)
```

#### 2. Start the Backend
```bash
# Install Python dependencies
pip install -r backend/requirements.txt

# Seed the database with demo data (first time only)
python -m backend.init_db

# Start the API server
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```
Backend runs at: **http://localhost:8000**
API docs at: **http://localhost:8000/docs**

#### 3. Start the Frontend
```bash
# In a new terminal
npm install
npm start
```
Frontend runs at: **http://localhost:3000**

---

### Option B — Docker Compose (Full Stack)

```bash
docker-compose up --build
```
- Frontend: http://localhost:3000
- Backend: http://localhost:8000
- PostgreSQL: localhost:5432

---

## 🔐 Default Demo Credentials

| Email | Password | Role |
|-------|----------|------|
| alex.chen@corp.com | password123 | **Admin** |
| sarah.kim@corp.com | password123 | SOC Analyst |
| t.novak@corp.com | password123 | SOC Analyst |

---

## 🗝️ Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `ANTHROPIC_API_KEY` | Enables AI Copilot & Malware Analyzer | *(empty = demo mode)* |
| `DATABASE_URL` | PostgreSQL or SQLite URL | SQLite fallback |
| `SECRET_KEY` | JWT signing key | **Change in production!** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Session duration | 1440 (24 hrs) |

---

## 🚀 Production Deployment Checklist

- [ ] Set a strong random `SECRET_KEY` (32+ chars)
- [ ] Set `DATABASE_URL` to a production PostgreSQL instance
- [ ] Add `ANTHROPIC_API_KEY` from [console.anthropic.com](https://console.anthropic.com)
- [ ] Add your production domain to `ALLOWED_ORIGINS` in `backend/config.py`
- [ ] Run `python -m backend.init_db` once to seed initial data
- [ ] Set up SSL/TLS termination (nginx recommended)
- [ ] Enable firewall rules to protect port 8000

---

## 📡 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/signup` | Register new user |
| POST | `/api/auth/login` | Login, get JWT |
| GET | `/api/auth/me` | Current user profile |
| GET | `/api/alerts` | List all alerts |
| PUT | `/api/alerts/:id` | Update alert status |
| GET | `/api/incidents` | List all incidents |
| POST | `/api/incidents` | Create incident |
| PUT | `/api/incidents/:id` | Update incident |
| GET | `/api/analytics` | Dashboard analytics |
| GET | `/api/audit-logs` | Audit trail |
| POST | `/api/copilot/chat` | AI Copilot (Claude) |
| POST | `/api/analyzer/upload` | Malware file analysis |
| GET | `/health` | Health check |

Full interactive docs: `http://localhost:8000/docs`

---

## 🧪 Running Tests

```bash
# Backend health check
curl http://localhost:8000/health

# Login test
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alex.chen@corp.com","password":"password123"}'
```
