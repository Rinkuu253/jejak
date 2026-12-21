@echo off
setlocal
title Jejak - Upload hasil pengecekan
rem Unggah semua file di folder "hasil" ke Jejak. Rencana ditampilkan dulu, lalu ditanya Y/N.
rem Created with SatuInti

rem ---- pengaturan (ubah kalau perlu) ----
set "JEJAK_API=https://jejak-api-satuinti.vercel.app"
rem Kode unit untuk laptop yang belum ada di Jejak. Kosongkan kalau tidak mau membuat aset baru.
set "UNIT_ASET_BARU=ACM"
rem ---------------------------------------

cd /d "%~dp0"
if not exist "hasil" (
  echo Folder "hasil" belum ada. Jalankan Cek-Laptop.bat dulu, atau taruh file report-*.json di folder "hasil".
  pause
  exit /b 1
)
powershell -NoProfile -Command "Get-ChildItem -LiteralPath '%~dp0' -Filter *.ps1 | Unblock-File" >nul 2>&1

set "JEJAK_USER="
set /p "JEJAK_USER=Username atau email Jejak: "
if not defined JEJAK_USER exit /b 1

set "EXTRA="
if defined UNIT_ASET_BARU set "EXTRA=-CreateAssets -Unit %UNIT_ASET_BARU%"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0pm-upload.ps1" -Folder "%~dp0hasil" -ApiUrl "%JEJAK_API%" -User "%JEJAK_USER%" -StartPm -Ask %EXTRA%

echo.
pause
