#!/usr/bin/env bash
set -euo pipefail

image="${1:?image URI is required}"
registry="${2:?Artifact Registry hostname is required}"
env_file="/etc/genannotate/worker.env"
container_name="genannotate-celery-worker"

if [[ ! -r "$env_file" ]]; then
  echo "Worker environment file is missing or unreadable: $env_file" >&2
  exit 1
fi

gcloud auth configure-docker "$registry" --quiet
docker pull "$image"
docker rm --force "$container_name" >/dev/null 2>&1 || true
docker run \
  --detach \
  --restart unless-stopped \
  --name "$container_name" \
  --env-file "$env_file" \
  "$image" \
  celery -A app.tasks.celery_app worker --loglevel=info
