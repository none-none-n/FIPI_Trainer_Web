@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo Node.js не найден.
    pause
    exit /b 1
)
if not exist "node_modules" call npm install --no-audit --no-fund
call npm run build
if errorlevel 1 goto fail
call npx electron-builder --win --x64
if errorlevel 1 goto fail
echo Готово: release\ (установщик Setup и portable .exe)
pause
exit /b 0
:fail
echo Сборка не удалась.
pause
exit /b 1
