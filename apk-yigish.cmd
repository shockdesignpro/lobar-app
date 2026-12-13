@echo off
chcp 65001 >nul
cd /d "%~dp0"
set EAS_NO_VCS=1
set EAS_PROJECT_ROOT=%cd%
echo.
echo === Darcha.apk yig'ilmoqda (Expo serverida 10-20 daqiqa). Oynani yopmang! ===
echo.
call npx.cmd --yes eas-cli@latest build -p android --profile preview --non-interactive --wait --json > "%TEMP%\darcha-build.json"
if errorlevel 1 (
  echo.
  echo XATO: APK yig'ilmadi. Yuqoridagi yozuvni rasmga olib yuboring.
  pause
  exit /b 1
)
echo.
echo === Yuklab olinmoqda... ===
powershell -NoProfile -Command "$j = Get-Content (Join-Path $env:TEMP 'darcha-build.json') -Raw | ConvertFrom-Json; $b = @($j)[0]; Invoke-WebRequest $b.artifacts.buildUrl -OutFile (Join-Path (Get-Location) 'Darcha.apk')"
if exist "Darcha.apk" (
  echo.
  echo TAYYOR: %cd%\Darcha.apk
  explorer /select,"%cd%\Darcha.apk"
) else (
  echo Yuklab bo'lmadi - expo.dev saytidagi Builds bo'limidan yuklab oling.
)
pause
