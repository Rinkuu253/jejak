@echo off
setlocal
title Jejak PM
rem Satu pintu untuk cek laptop dan upload hasil ke Jejak. Created with SatuInti
rem Versi paket: 2026.12.22-b

rem ---- pengaturan (ubah kalau perlu) ----
set "JEJAK_API=https://jejak-api-satuinti.vercel.app"
rem Kode unit untuk laptop yang belum ada di Jejak. Kosongkan kalau tidak mau membuat aset baru.
set "JEJAK_UNIT=ACM"
rem ---------------------------------------

if not exist "%~dp0jejak-pm.ps1" (
  echo.
  echo File jejak-pm.ps1 tidak ditemukan di folder ini:
  echo   %~dp0
  echo Kemungkinan Jejak-PM.bat dibuka langsung dari dalam file zip.
  echo Klik kanan zip, pilih Extract All, lalu buka dari folder hasil ekstrak.
  echo.
  pause
  exit /b 1
)

rem Hapus tanda "diunduh dari internet" di folder ini, supaya peringatan Windows tidak muncul lagi.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath '%~dp0.' -Recurse -File | Unblock-File" >nul 2>&1

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0jejak-pm.ps1" %*
set "KODE=%errorlevel%"

rem Jendela selalu tertahan, apa pun kode keluarnya (termasuk kode negatif).
echo.
echo Selesai. Kode keluar PowerShell: %KODE%
if not "%KODE%"=="0" echo Ada masalah. Foto layar ini dan kirim ke Mat.
pause
