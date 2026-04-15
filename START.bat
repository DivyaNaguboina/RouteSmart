@echo off
title RouteSmart Startup
color 0B
echo.
echo  =====================================================
echo    RouteSmart v3 - Smart City Navigation Platform
echo  =====================================================
echo.

:: Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo  ERROR: Python not found.
    echo  Download from: https://python.org
    pause
    exit /b 1
)

:: Check if Node is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo  ERROR: Node.js not found.
    echo  Download from: https://nodejs.org
    pause
    exit /b 1
)

echo  [Step 1/4] Installing Python backend packages...
cd /d "%~dp0backend"
pip install flask flask-cors requests --quiet 2>nul
echo  Done.

echo.
echo  [Step 2/4] Installing React frontend packages...
echo  (This takes 2-3 minutes on first run - please wait)
cd /d "%~dp0frontend"
npm install --silent
echo  Done.

echo.
echo  [Step 3/4] Starting backend server on port 5000...
cd /d "%~dp0backend"
start "RouteSmart Backend" cmd /k "color 0A && echo Backend running on port 5000 && python app.py"
timeout /t 3 /nobreak >nul

echo.
echo  [Step 4/4] Starting frontend on port 3000...
cd /d "%~dp0frontend"
start "RouteSmart Frontend" cmd /k "color 0B && echo Frontend running on port 3000 && npm run dev"
timeout /t 5 /nobreak >nul

echo.
echo  =====================================================
echo    Both servers are starting up!
echo    Opening browser in 3 seconds...
echo  =====================================================
echo.
timeout /t 3 /nobreak >nul
start http://localhost:3000

echo  Press any key to close this window.
echo  (Keep the other two terminal windows open)
pause >nul
