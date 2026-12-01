# Start both FastAPI backend (port 8000) and Vite frontend (port 5173) together.
# Press Ctrl+C to stop both servers cleanly.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $root "backend"
$frontendDir = Join-Path $root "frontend"
$uvicornExe = Join-Path $backendDir ".venv\Scripts\uvicorn.exe"

if (-not (Test-Path $uvicornExe)) {
    Write-Error "Backend virtual environment not found at $uvicornExe"
    exit 1
}

Write-Host "Starting Backend (http://127.0.0.1:8000)..." -ForegroundColor Cyan
$backendProc = Start-Process `
    -FilePath $uvicornExe `
    -ArgumentList "app.main:app", "--reload", "--port", "8000" `
    -WorkingDirectory $backendDir `
    -NoNewWindow `
    -PassThru

try {
    Write-Host "Starting Frontend (http://localhost:5173)..." -ForegroundColor Green
    Push-Location $frontendDir
    npm run dev
}
finally {
    Pop-Location -ErrorAction SilentlyContinue
    if ($backendProc -and -not $backendProc.HasExited) {
        Write-Host "`nStopping Backend..." -ForegroundColor Yellow
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
