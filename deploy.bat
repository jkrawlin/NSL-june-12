@echo off
REM Quick Deploy Script for NSL Transport & Services
REM Run this after making any updates

echo ========================================
echo NSL Transport ^& Services - Quick Deploy
echo ========================================
echo.

echo [1/4] Cleaning previous builds...
call npm run clean
echo.

echo [2/4] Building app with cache busting...
call npm run build
if %errorlevel% neq 0 (
    echo Build failed! Please check the errors above.
    pause
    exit /b %errorlevel%
)
echo.

echo [3/4] Deploying to Firebase...
call firebase deploy --only hosting
if %errorlevel% neq 0 (
    echo Deployment failed! Please check the errors above.
    pause
    exit /b %errorlevel%
)
echo.

echo ========================================
echo Deployment Successful!
echo ========================================
echo.
echo Cache busting is automatically applied.
echo Users will see the latest version on next page load.
echo.
echo Build completed at: %date% %time%
echo.
pause
