@echo off
chcp 65001 >nul
title Yureval
cd /d "%~dp0"
echo.
echo   Preparando Yureval...
echo.

set "PY="
py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
if not errorlevel 1 set "PY=py -3"
if defined PY goto tengo_python
python -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
if not errorlevel 1 set "PY=python"
if defined PY goto tengo_python
if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" set "PY="%LOCALAPPDATA%\Programs\Python\Python312\python.exe""
if defined PY goto tengo_python

echo   No encontre Python. Lo voy a instalar con winget (solo esta vez)...
winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" set "PY="%LOCALAPPDATA%\Programs\Python\Python312\python.exe""
if defined PY goto tengo_python
echo.
echo   No pude instalar Python automaticamente.
echo   Instalalo desde https://www.python.org/downloads/ (marca "Add python.exe to PATH")
echo   y vuelve a abrir este archivo.
pause
exit /b 1

:tengo_python
if exist ".venv\Scripts\python.exe" goto tengo_venv
echo   Creando el entorno de Yureval (solo la primera vez)...
%PY% -m venv .venv
if errorlevel 1 goto error_venv

:tengo_venv
echo   Instalando o actualizando yt-dlp, ffmpeg y deno...
".venv\Scripts\python.exe" -m pip install --upgrade --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 echo   Aviso: no pude actualizar los componentes. Sigo con los que ya estan instalados.

".venv\Scripts\python.exe" yureval.py
if errorlevel 1 pause
exit /b 0

:error_venv
echo   No pude crear el entorno de Python. Borra la carpeta .venv y vuelve a intentarlo.
pause
exit /b 1
