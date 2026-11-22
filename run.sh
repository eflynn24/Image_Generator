#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$project_root"

if [[ ! -f .env.local ]]; then
  echo ".env.local is missing. Run ./install.sh and configure Supabase first." >&2
  exit 1
fi

docker compose --env-file .env.local up --detach --wait
echo "Image Studio is running at http://127.0.0.1:3000"
echo "Follow logs with: docker compose --env-file .env.local logs --follow"
