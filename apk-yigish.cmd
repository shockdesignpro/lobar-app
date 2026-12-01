@echo off
chcp 65001 >nul
cd /d "%~dp0"
set EAS_NO_VCS=1
set EAS_PROJECT_ROOT=%cd%
echo.
echo === Lobar-Parda.apk yig'ilmoqda (Expo serverida 10-20 daqiqa). Oynani yopmang! ===
echo.
call npx.cmd --yes eas-cli@latest build -p android --profile preview --non-interactive --wait --json > "%TEMP%\lobar-build.json"
if errorlevel 1 (
  echo.
  echo XATO: APK yig'ilmadi. Yuqoridagi yozuvni rasmga olib yuboring.
  pause
  exit /b 1
)
echo.
echo === Yuklab olinmoqda... ===
powershell -NoProfile -Command "$j = Get-Content (Join-Path $env:TEMP 'lobar-build.json') -Raw | ConvertFrom-Json; $b = @($j)[0]; Invoke-WebRequest $b.artifacts.buildUrl -OutFile (Join-Path (Get-Location) 'Lobar-Parda.apk')"
if exist "Lobar-Parda.apk" (
  echo.
  echo TAYYOR: %cd%\Lobar-Parda.apk
  explorer /select,"%cd%\Lobar-Parda.apk"
) else (
  echo Yuklab bo'lmadi - expo.dev saytidagi Builds bo'limidan yuklab oling.
)
pause
