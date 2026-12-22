@echo off
rem Jejak PM - satu pintu untuk cek laptop dan upload hasil ke Jejak. Created with SatuInti
rem Versi paket: 2026.12.22-c
rem Bagian pertama menjalankan dirinya lagi di jendela cmd /k, jadi jendela TIDAK PERNAH
rem menutup sendiri, walaupun ada error (termasuk nama folder dengan tanda kurung).
if "%JEJAK_CHILD%"=="1" goto main
set "JEJAK_CHILD=1"
cmd /k ""%~f0" %*"
exit /b

:main
setlocal
title Jejak PM
echo Jejak PM - versi paket 2026.12.22-c
echo Folder: "%~dp0"
echo.

rem ---- pengaturan (ubah kalau perlu) ----
set "JEJAK_API=https://jejak-api-satuinti.vercel.app"
rem Kode unit untuk laptop yang belum ada di Jejak. Kosongkan kalau tidak mau membuat aset baru.
set "JEJAK_UNIT=ACM"
rem ---------------------------------------

if exist "%~dp0jejak-pm.ps1" goto ada
echo File jejak-pm.ps1 tidak ditemukan di folder ini.
echo Kemungkinan Jejak-PM.bat dibuka langsung dari dalam file zip.
echo Klik kanan zip, pilih Extract All, lalu buka dari folder hasil ekstrak.
goto selesai

:ada
rem Hapus tanda "diunduh dari internet" di folder ini, supaya peringatan Windows tidak muncul lagi.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath '%~dp0.' -Recurse -File | Unblock-File" >nul 2>&1

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0jejak-pm.ps1" %*
echo.
echo Kode keluar PowerShell: %errorlevel%
if not "%errorlevel%"=="0" echo Ada masalah. Foto layar ini dan kirim ke Mat.

:selesai
echo.
echo Selesai. Jendela ini boleh ditutup.
pause >nul
exit /b
