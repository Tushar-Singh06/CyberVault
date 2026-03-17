@echo off
echo Starting Backend...
start "Backend" cmd /k "cd /d %~dp0cybervault_backend && python manage.py runserver 0.0.0.0:8000"

echo Starting Frontend...
start "Frontend" cmd /k "cd /d %~dp0CyberVault_Frontend && npm run dev -- --host 0.0.0.0 --port 5173"

echo Both backend and frontend have been started.
pause
