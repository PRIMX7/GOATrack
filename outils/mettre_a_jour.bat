@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0.."
if exist ".venv\Scripts\python.exe" (set "PY=.venv\Scripts\python.exe") else (set "PY=python")
"%PY%" -c "import openpyxl, xlrd" 2>nul || "%PY%" -m pip install --quiet openpyxl xlrd
"%PY%" outils\mettre_a_jour.py %*
echo.
pause
