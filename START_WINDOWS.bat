@echo off
echo.
echo =============================================
echo   RouteSmart v2.0 — Setup Script (Windows)
echo =============================================
echo.

:: Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found. Install from https://python.org
    pause
    exit /b 1
)

:: Check Node
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js not found. Install from https://nodejs.org
    pause
    exit /b 1
)

echo [1/4] Installing Python backend dependencies...
cd backend
pip install flask flask-cors --quiet
cd ..

echo [2/4] Installing React frontend dependencies...
cd frontend
npm install --silent
cd ..

echo [3/4] Starting backend server (port 5000)...
start "RouteSmart Backend" cmd /k "cd backend && python app.py"

echo [4/4] Starting frontend dev server (port 3000)...
timeout /t 3 /nobreak >nul
start "RouteSmart Frontend" cmd /k "cd frontend && npm run dev"

echo.
echo =============================================
echo   Setup complete!
echo   Open browser: http://localhost:3000
echo =============================================
echo.
timeout /t 5
start http://localhost:3000
