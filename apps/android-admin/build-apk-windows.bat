@echo off
setlocal
cd /d "%~dp0android"
call gradlew.bat assembleDebug
if errorlevel 1 (
    echo.
    echo APK build failed. Open the android folder in Android Studio to see SDK or Gradle setup prompts.
    pause
    exit /b 1
)
echo.
echo APK created at:
echo %~dp0android\app\build\outputs\apk\debug\app-debug.apk
pause
