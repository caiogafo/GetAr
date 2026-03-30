$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "Docker nao esta no PATH. Instale o Docker Desktop e reinicie o terminal, depois rode de novo: npm run db:setup" -ForegroundColor Red
  exit 1
}

Write-Host "Subindo MySQL (docker compose)..." -ForegroundColor Cyan
docker compose up -d

Write-Host "Aguardando porta 3306..." -ForegroundColor Cyan
$ready = $false
for ($i = 0; $i -lt 90; $i++) {
  $t = Test-NetConnection -ComputerName 127.0.0.1 -Port 3306 -WarningAction SilentlyContinue
  if ($t.TcpTestSucceeded) { $ready = $true; break }
  Start-Sleep -Seconds 2
}
if (-not $ready) {
  Write-Host "MySQL nao respondeu em 127.0.0.1:3306. Veja: docker compose logs mysql" -ForegroundColor Red
  exit 1
}

Write-Host "Prisma generate + migrate deploy..." -ForegroundColor Cyan
npx prisma generate
npx prisma migrate deploy

Write-Host ""
Write-Host "OK. Agora: npm run start:dev" -ForegroundColor Green
