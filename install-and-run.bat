@echo off
chcp 65001 >nul
echo ====================================
echo Ketharune - Установка и запуск
echo ====================================
echo.

echo [1/4] Проверка Node.js и npm...
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ОШИБКА: Node.js не установлен!
    echo Скачайте и установите Node.js с https://nodejs.org/
    pause
    exit /b 1
)
node --version
where npm >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ОШИБКА: npm не найден!
    pause
    exit /b 1
)
npm --version
echo.

echo [2/4] Проверка Rust / Cargo...
where cargo >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ОШИБКА: Rust / Cargo не установлен!
    echo Скачайте и установите Rust с https://rustup.rs/
    pause
    exit /b 1
)
cargo --version
echo.

echo [3/4] Установка зависимостей...
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo ОШИБКА: Не удалось установить зависимости!
    echo Попробуйте запустить: npm install
    pause
    exit /b 1
)
echo.

echo [4/4] Запуск Ketharune в режиме разработки...
echo Окно приложения откроется после компиляции.
echo.
call npm run tauri dev

pause
