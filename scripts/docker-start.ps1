$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker Desktop is required."
}
if (-not (Test-Path ".env.local")) {
    Copy-Item ".env.example" ".env.local"
    throw "Created .env.local. Add your Supabase credentials, then run this command again."
}

docker compose --env-file .env.local up --build
