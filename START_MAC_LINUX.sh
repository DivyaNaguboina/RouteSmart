#!/bin/bash

echo ""
echo "============================================="
echo "  RouteSmart v2.0 — Setup Script (Mac/Linux)"
echo "============================================="
echo ""

# Check Python
if ! command -v python3 &>/dev/null; then
    echo "ERROR: Python3 not found. Install from https://python.org"
    exit 1
fi

# Check Node
if ! command -v node &>/dev/null; then
    echo "ERROR: Node.js not found. Install from https://nodejs.org"
    exit 1
fi

echo "[1/4] Installing Python backend dependencies..."
cd backend
pip3 install flask flask-cors --quiet
cd ..

echo "[2/4] Installing React frontend dependencies..."
cd frontend
npm install --silent
cd ..

echo "[3/4] Starting backend server (port 5000)..."
cd backend
python3 app.py &
BACKEND_PID=$!
cd ..

echo "[4/4] Starting frontend dev server (port 3000)..."
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo "============================================="
echo "  Both servers running!"
echo "  Open browser: http://localhost:3000"
echo "  Press Ctrl+C to stop both servers"
echo "============================================="
echo ""

# Keep script alive and clean up on exit
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT
wait
