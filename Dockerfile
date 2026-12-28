# Stage 1: Build the React + Vite frontend
FROM node:22-slim AS frontend-builder

WORKDIR /frontend

COPY frontend/package.json ./
RUN npm install

COPY frontend/ ./

ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY

RUN npm run build

# Stage 2: Python backend serving API + compiled frontend in /app/web
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=10000 \
    BELIEVFIT_DATA_DIR=/var/data \
    BELIEVFIT_DB_PATH=/var/data/gym_coach.db \
    BELIEVFIT_MODEL_PATH=/var/data/models/pose_landmarker_full.task

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg libglib2.0-0 libgl1 libsm6 libxext6 libxrender1 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

COPY . .
RUN rm -rf /app/web /app/frontend/node_modules /app/frontend/dist && mkdir -p /app/web
COPY --from=frontend-builder /frontend/dist/ /app/web/

RUN mkdir -p /var/data/videos /var/data/output /var/data/models

EXPOSE 10000
CMD ["python", "app.py"]
