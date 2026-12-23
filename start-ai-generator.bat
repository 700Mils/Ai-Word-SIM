@echo off
setlocal
cd /d "%~dp0"
title AI World Simulator - Free Local AI Generator
echo.
echo ================================================
echo   AI WORLD SIMULATOR - FREE LOCAL PIXEL AI
echo ================================================
echo.
where py >nul 2>nul
if errorlevel 1 (
  echo Python Launcher was not found.
  echo Install Python 3.11 from https://www.python.org/downloads/windows/
  echo During setup, enable "Add python.exe to PATH".
  pause
  exit /b 1
)
py -3.11 --version >nul 2>nul
if errorlevel 1 (
  echo Python 3.11 is required. Install it from:
  echo https://www.python.org/downloads/windows/
  pause
  exit /b 1
)
if not exist ".ai-generator-venv\Scripts\python.exe" (
  echo Creating the isolated AI environment...
  py -3.11 -m venv .ai-generator-venv
  if errorlevel 1 goto :failed
)
if not exist ".ai-generator-venv\installed.marker" (
  echo Installing CPU PyTorch. This is a one-time download...
  ".ai-generator-venv\Scripts\python.exe" -m pip install --upgrade pip
  if errorlevel 1 goto :failed
  ".ai-generator-venv\Scripts\python.exe" -m pip install torch --index-url https://download.pytorch.org/whl/cpu
  if errorlevel 1 goto :failed
  echo installed> ".ai-generator-venv\installed.marker"
)
echo Checking and installing the image model requirements...
".ai-generator-venv\Scripts\python.exe" -m pip install -r requirements-ai-generator.txt
if errorlevel 1 (
  if exist ".ai-generator-venv\installed.marker" del ".ai-generator-venv\installed.marker"
  goto :failed
)
echo.
echo Starting the local AI server...
".ai-generator-venv\Scripts\python.exe" ai-generator-server.py
goto :eof
:failed
echo.
echo Setup failed. Check your internet connection and Python 3.11 installation.
pause
exit /b 1
