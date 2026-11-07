@echo off
setlocal

set "FRONTEND_DIR=%~dp0"
set "BACKEND_DIR=%~dp0..\backend"

if not exist "%BACKEND_DIR%\api.py" (
    echo Backend not found: "%BACKEND_DIR%"
    pause
    exit /b 1
)

start "InfoChat Backend" cmd /k "cd /d ""%BACKEND_DIR%"" && python -m uvicorn api:app --reload --host 127.0.0.1 --port 8000"
start "InfoChat Frontend" cmd /k "cd /d ""%FRONTEND_DIR%"" && pnpm dev --host 127.0.0.1 --port 5173"

echo Backend:  http://127.0.0.1:8000
echo Frontend: http://127.0.0.1:5173
endlocal
