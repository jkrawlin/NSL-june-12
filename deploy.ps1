# Quick Deploy Script for NSL Transport & Services
# Run this after making any updates

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "NSL Transport & Services - Quick Deploy" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if in correct directory
$currentDir = Get-Location
if (-not (Test-Path "package.json")) {
    Write-Host "Error: package.json not found. Please run this from the root directory." -ForegroundColor Red
    exit 1
}

Write-Host "[1/4] Cleaning previous builds..." -ForegroundColor Yellow
npm run clean
if ($LASTEXITCODE -ne 0) {
    Write-Host "Clean completed (this is normal if no previous build exists)" -ForegroundColor Gray
}

Write-Host ""
Write-Host "[2/4] Building app with cache busting..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "Build failed! Please check the errors above." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "[3/4] Deploying to Firebase..." -ForegroundColor Yellow
firebase deploy --only hosting
if ($LASTEXITCODE -ne 0) {
    Write-Host "Deployment failed! Please check the errors above." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "Deployment Successful!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Cache busting is automatically applied." -ForegroundColor Cyan
Write-Host "Users will see the latest version on next page load." -ForegroundColor Cyan
Write-Host ""
Write-Host "Build completed at: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Gray
