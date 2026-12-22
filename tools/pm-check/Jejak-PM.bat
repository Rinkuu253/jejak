@echo off
rem Jejak PM - satu pintu untuk cek laptop dan upload hasil ke Jejak. Created with SatuInti
rem Versi paket: 2026.12.22-h
rem File ini hanya membuka jejak-pm.ps1. Skrip itu sendiri meminta izin administrator lalu
rem berjalan di SATU jendela PowerShell, jadi jendela hitam ini menutup sendiri.
title Jejak PM

rem ---- pengaturan (ubah kalau perlu) ----
set "JEJAK_API=https://jejak-api-satuinti.vercel.app"
rem Kode unit untuk laptop yang belum ada di Jejak. Kosongkan kalau tidak mau membuat aset baru.
set "JEJAK_UNIT=ACM"
rem ---------------------------------------

if exist "%~dp0jejak-pm.ps1" goto ada
echo File jejak-pm.ps1 tidak ditemukan di folder ini.
echo Kemungkinan Jejak-PM.bat dibuka langsung dari dalam file zip.
echo Klik kanan zip, pilih Extract All, lalu buka dari folder hasil ekstrak.
echo.
pause
exit /b 1

:ada
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0jejak-pm.ps1" %*
if "%errorlevel%"=="0" exit /b 0
echo.
echo Skrip berhenti dengan kode %errorlevel%. Foto layar ini dan kirim ke admin Jejak.
pause
exit /b %errorlevel%
