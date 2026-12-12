@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo Node.js не найден. Установите Node.js 18+ или запустите из папки, где он доступен.
    pause
    exit /b 1
)
if not exist "node_modules" (
    echo Устанавливаю зависимости...
    call npm install --no-audit --no-fund
    if errorlevel 1 goto fail
)
if not exist "dist\index.html" (
    echo Собираю интерфейс...
    call npm run build
    if errorlevel 1 goto fail
)
start "" "node_modules\electron\dist\electron.exe" .
exit /b 0
:fail
echo Не удалось запустить приложение.
pause
exit /b 1
