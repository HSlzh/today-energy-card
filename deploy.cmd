@echo off
REM Today Energy Card - one-click deploy (double-click me)
cd /d "%~dp0"
echo Starting deploy script...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy.ps1"
echo.
echo ============================================
echo  Script finished.
echo  If you see red error above, screenshot it and send to AI.
echo ============================================
pause
