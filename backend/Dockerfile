FROM python:3.10-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Install python requirements
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend files
COPY backend/ ./backend/
COPY .env .

# Expose FastAPI port
EXPOSE 8000

# Script to run database seeding and uvicorn server
CMD python -m backend.init_db && uvicorn backend.main:app --host 0.0.0.0 --port 8000
