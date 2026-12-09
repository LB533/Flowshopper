# Recommendation API (FastAPI): the app object in app/main.py, GET /health without key.
# requirements.txt is exported from uv.lock (AI/README.md § Dependencies): API only, no training.
# Model files are not in the image: they are mounted read-only at /app/models, and the API's own
# state (erased villagers) lives in a volume at /app/state (see docker-compose.yml).

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY requirements.txt ./
RUN pip install -r requirements.txt
COPY . .
# /app/state is created here, owned by app: a new volume mounted on it keeps this owner, so the API
# can write the erasures there.
RUN mkdir -p /app/state && useradd --create-home --uid 1001 app && chown -R app /app
USER app
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')" || exit 1
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
