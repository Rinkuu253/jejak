@echo off
setlocal
title Jejak - Cek Laptop
rem Jalankan pm-check.ps1 sebagai administrator; hasilnya masuk ke folder "hasil" di sebelah file ini.
rem Created with SatuInti

net session >nul 2>&1
if errorlevel 1 (
  echo Meminta izin administrator supaya BitLocker dan data baterai bisa dibaca...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

cd /d "%~dp0"
if not exist "hasil" mkdir "hasil"
powershell -NoProfile -Command "Get-ChildItem -LiteralPath '%~dp0' -Filter *.ps1 | Unblock-File" >nul 2>&1

echo.
echo Nomor aset laptop ini di Jejak (mis. ACM-IT8024-NBK002).
echo Kosongkan kalau belum tahu; Jejak akan mencocokkan lewat hostname atau serial BIOS.
set "ASET="
set /p "ASET=Nomor aset: "

cd /d "%~dp0hasil"
if defined ASET (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0pm-check.ps1" -AssetNumber "%ASET%"
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0pm-check.ps1"
)

echo.
echo Selesai. File hasil ada di folder: %~dp0hasil
echo Bawa folder ini ke laptop yang ada internet, lalu jalankan Upload-ke-Jejak.bat
pause
