@echo off
setlocal

echo =========================================
echo       NeonBounce Studio Launcher
echo =========================================
echo.

echo Choose launch option:
echo 1. Launch locally (Python / Node.js)
echo 2. Launch via Docker Compose (Backend only)
echo.

set /p choice="Enter your choice (1 or 2): "

if "%choice%"=="1" (
    echo.
    echo Checking Python...
    python --version >nul 2>&1
    if errorlevel 1 (
        echo Python is not installed or not in PATH! Please install Python 3.10+.
        pause
        exit /b 1
    )

    echo Checking Node.js...
    node --version >nul 2>&1
    if errorlevel 1 (
        echo Node.js is not installed or not in PATH! Please install Node.js.
        pause
        exit /b 1
    )

    echo Setting up backend...
    cd backend
    if not exist ".venv" (
        echo Creating virtual environment...
        python -m venv .venv
    )
    echo Installing requirements...
    call .venv\Scripts\activate.bat
    pip install -r requirements.txt

    echo Starting FastAPI Backend...
    start cmd /k "title FastAPI Backend && uvicorn main:app --reload --port 8000"

    cd ..

    echo Starting Frontend...
    if exist "frontend" (
        cd frontend
        if not exist "node_modules" (
            echo Installing Node modules...
            npm install
        )
        start cmd /k "title Vite Frontend && npm run dev"
        cd ..
    ) else (
        echo Frontend directory not found. Skipping frontend launch.
    )

    echo Application launched.
    pause
    exit /b 0

) else if "%choice%"=="2" (
    echo.
    echo Checking Docker...
    docker --version >nul 2>&1
    if errorlevel 1 (
        echo Docker is not installed or not running!
        pause
        exit /b 1
    )

    echo Starting Docker Compose...
    docker-compose up --build

    pause
    exit /b 0
) else (
    echo Invalid choice.
    pause
    exit /b 1
)
