#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$project_root"

if ! command -v docker >/dev/null 2>&1; then
  echo "Install Docker Engine or Docker Desktop with the Compose plugin, then retry." >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose is required. Install or enable the Docker Compose plugin." >&2
  exit 1
fi

if ! docker info --format '{{.OSType}}' | grep -qx linux; then
  echo "Docker must be using Linux containers." >&2
  exit 1
fi

if ! docker run --rm --gpus all nvidia/cuda:12.8.1-runtime-ubuntu24.04 nvidia-smi >/dev/null 2>&1; then
  echo "Docker cannot access the NVIDIA GPU. Configure NVIDIA Container Toolkit (Linux) or GPU support in Docker Desktop, then retry." >&2
  exit 1
fi

if [[ ! -f .env.local ]]; then
  cp .env.example .env.local
  echo "Created .env.local. Add your Supabase URL, anon key, and service-role key, then run ./install.sh again." >&2
  exit 1
fi

if ! grep -Eq '^NEXT_PUBLIC_SUPABASE_URL=.+$' .env.local \
  || ! grep -Eq '^NEXT_PUBLIC_SUPABASE_ANON_KEY=.+$' .env.local \
  || ! grep -Eq '^SUPABASE_SERVICE_ROLE_KEY=.+$' .env.local; then
  echo "Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.local." >&2
  exit 1
fi

echo "Building Image Studio web and Kandinsky GPU service containers..."
docker compose --env-file .env.local build
echo "Install complete. Start the app with ./run.sh"
