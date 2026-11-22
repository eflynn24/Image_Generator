#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "This installer supports Linux with an NVIDIA GPU. On Windows, use scripts/setup-local.ps1." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major > 20 || (major === 20 && minor >= 9) ? 0 : 1)'; then
  echo "Node.js 20.9 or newer is required." >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "npm is required (it is included with Node.js)." >&2
  exit 1
fi

if ! command -v python3 >/dev/null 2>&1 || ! python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)'; then
  echo "Python 3.11 or newer is required." >&2
  exit 1
fi

if ! command -v nvidia-smi >/dev/null 2>&1 || ! nvidia-smi >/dev/null 2>&1; then
  echo "A working NVIDIA driver and GPU are required for local image generation." >&2
  exit 1
fi

echo "Installing JavaScript dependencies..."
npm ci

venv_python="$project_root/.venv/bin/python"
if [[ ! -x "$venv_python" ]]; then
  echo "Creating Python virtual environment..."
  python3 -m venv "$project_root/.venv"
fi

echo "Installing CUDA-enabled PyTorch..."
"$venv_python" -m pip install --upgrade pip
"$venv_python" -m pip install torch --index-url https://download.pytorch.org/whl/cu128

echo "Installing inference dependencies..."
"$venv_python" -m pip install -r "$project_root/inference/requirements.txt"

echo "Verifying CUDA..."
"$venv_python" -c 'import sys, torch; print("CUDA available:", torch.cuda.is_available()); print("GPU:", torch.cuda.get_device_name(0) if torch.cuda.is_available() else "not detected"); sys.exit(0 if torch.cuda.is_available() else 1)'

if [[ ! -f "$project_root/.env.local" ]]; then
  cp "$project_root/.env.example" "$project_root/.env.local"
  echo "Created .env.local from .env.example; add your Supabase credentials before launching."
fi

echo "Setup complete. Model weights download the first time you generate an image."
