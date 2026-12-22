@echo off
setlocal
title Jejak PM
rem Satu pintu untuk cek laptop dan upload hasil ke Jejak. Created with SatuInti

rem ---- pengaturan (ubah kalau perlu) ----
set "JEJAK_API=https://jejak-api-satuinti.vercel.app"
rem Kode unit untuk laptop yang belum ada di Jejak. Kosongkan kalau tidak mau membuat aset baru.
set "JEJAK_UNIT=ACM"
rem ---------------------------------------

rem Hapus tanda "diunduh dari internet" di folder ini, supaya peringatan Windows tidak muncul lagi.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath '%~dp0.' -Recurse -File | Unblock-File" >nul 2>&1

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0jejak-pm.ps1" %*
rem Kalau PowerShell sendiri gagal jalan, jendela tetap terbuka supaya pesannya terbaca.
if errorlevel 1 pause
