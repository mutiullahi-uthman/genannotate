#!/usr/bin/env bash
set -euo pipefail

redis_env_file="/etc/genannotate/redis.env"
container_name="genannotate-redis"
data_dir="/var/lib/genannotate/redis"

if [[ ! -r "$redis_env_file" ]]; then
  echo "Redis environment file is missing or unreadable: $redis_env_file" >&2
  exit 1
fi

redis_internal_ip="$(
  awk -F= '$1 == "REDIS_INTERNAL_IP" { print substr($0, index($0, "=") + 1); exit }' \
    "$redis_env_file"
)"
if [[ ! "$redis_internal_ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
  echo "REDIS_INTERNAL_IP must be set to the VM's internal IPv4 address in $redis_env_file" >&2
  exit 1
fi

if ! grep --quiet --extended-regexp '^REDIS_PASSWORD=.+$' "$redis_env_file"; then
  echo "REDIS_PASSWORD must be set in $redis_env_file" >&2
  exit 1
fi

install -d --mode=700 "$data_dir"

if docker container inspect "$container_name" >/dev/null 2>&1; then
  if [[ "$(docker inspect --format='{{.State.Running}}' "$container_name")" != "true" ]]; then
    docker start "$container_name" >/dev/null
  fi
else
  docker pull redis:7-alpine
  redis_uid="$(docker run --rm --entrypoint sh redis:7-alpine -c 'id -u redis')"
  redis_gid="$(docker run --rm --entrypoint sh redis:7-alpine -c 'id -g redis')"
  chown "$redis_uid:$redis_gid" "$data_dir"
  docker run \
    --detach \
    --restart unless-stopped \
    --name "$container_name" \
    --env-file "$redis_env_file" \
    --publish "${redis_internal_ip}:6379:6379" \
    --volume "${data_dir}:/data" \
    --user "$redis_uid:$redis_gid" \
    --entrypoint sh \
    redis:7-alpine \
    -c 'exec redis-server --bind 0.0.0.0 --dir /data --appendonly yes --requirepass "$REDIS_PASSWORD"'
fi

for attempt in {1..10}; do
  if docker exec "$container_name" \
    sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli ping' 2>/dev/null \
    | grep --quiet --fixed-strings PONG; then
    echo "Redis is running and accepting authenticated connections."
    exit 0
  fi
  sleep 1
done

echo "Redis did not become ready; inspect the $container_name container logs." >&2
exit 1
