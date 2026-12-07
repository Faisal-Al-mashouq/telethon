# syntax=docker/dockerfile:1
# The CaseRelay API. Build from backend/:
#   docker build -t caserelay-backend .
#   docker run --rm -p 8000:8000 --env-file ../.env -e STATE_FILE=/app/var/state.json \
#     -v caserelay-state:/app/var caserelay-backend
# One worker only: the demo's state lives in the process (see PLAN.md §10).

# Tags, not digests: pin them with `docker buildx imagetools inspect <image>` when the build
# matters. Dependabot's docker entry (.github/dependabot.yml) proposes newer versions weekly.
FROM ghcr.io/astral-sh/uv:0.13.13 AS uv

FROM python:3.13.18-slim-bookworm AS build
COPY --from=uv /uv /bin/uv
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=0
WORKDIR /app
# Dependencies first, in their own layer, so a code change doesn't reinstall them.
RUN --mount=type=cache,target=/root/.cache/uv \
    --mount=type=bind,source=uv.lock,target=uv.lock \
    --mount=type=bind,source=pyproject.toml,target=pyproject.toml \
    uv sync --locked --no-dev --no-install-project
COPY pyproject.toml uv.lock ./
COPY app ./app
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev

FROM python:3.13.18-slim-bookworm
RUN groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --no-create-home --shell /usr/sbin/nologin app
WORKDIR /app
COPY --from=build --chown=root:root /app /app
# The only folder the app may write to: mount a volume here and set STATE_FILE=/app/var/state.json.
RUN mkdir /app/var && chown app:app /app/var
ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ENVIRONMENT=production
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import sys, urllib.request; sys.exit(urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2).status != 200)"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", \
     "--timeout-graceful-shutdown", "5", "--proxy-headers"]
