#!/bin/bash
# SentrySOC AI — One-command local startup script

set -e

echo "🛡️  SentrySOC AI — Starting up..."

# 1. Check Python
if ! command -v python3 &>/dev/null; then
  echo "❌ Python 3 not found. Please install Python 3.10+"
  exit 1
fi

# 2. Install backend dependencies
echo "📦 Installing backend dependencies..."
pip install -r backend/requirements.txt -q

# 3. Seed DB if needed (idempotent)
echo "🗄️  Initializing database..."
python -m backend.init_db 2>/dev/null || echo "   (DB already seeded or init skipped)"

# 4. Start backend in background
echo "🚀 Starting backend on http://localhost:8000 ..."
uvicorn backend.main:app --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!
echo "   Backend PID: $BACKEND_PID"

# 5. Wait for backend to be ready
sleep 2
if curl -s http://localhost:8000/health > /dev/null; then
  echo "✅ Backend is up"
else
  echo "⚠️  Backend may not be ready yet — check logs"
fi

# 6. Install and start frontend
echo "📦 Installing frontend dependencies (first time may take a minute)..."
npm install -q

echo "🌐 Starting frontend on http://localhost:3000 ..."
npm start

# Cleanup on exit
trap "kill $BACKEND_PID 2>/dev/null" EXIT
