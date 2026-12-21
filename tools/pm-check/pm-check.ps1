<#
.SYNOPSIS
  Pemeriksaan umum perangkat untuk PM Jejak. Hanya MEMBACA; menulis satu file report.json.
  Created with SatuInti.

.DESCRIPTION
  Skrip ini tidak mengubah pengaturan, tidak memasang apa pun, tidak memakai jaringan,
  dan tidak menjalankan kode dari luar. Isinya hanya membaca informasi sistem lewat
  perintah Windows standar, lalu menulis hasilnya ke satu file JSON.

  Nama file default: report-<NAMAKOMPUTER>-<yyyyMMdd-HHmmss>.json, waktunya WIB (UTC+7)
  apa pun zona waktu laptopnya. Contoh: report-LAPTOP-IT01-20261221-151230.json.
  Jadi hasil dari banyak laptop bisa dikumpulkan di satu folder tanpa saling menimpa.
  Pakai -OutFile kalau mau nama atau folder lain.

  Upload file itu di Jejak: Maintenance > buka PM aset > kartu "Pengecekan otomatis".
  Nomor di kolom "No" cocok dengan "Nomor item di hasil alat" pada template checklist.

.EXAMPLE
  powershell -ExecutionPolicy RemoteSigned -File .\pm-check.ps1 -AssetNumber ACM-IT8024-NBK002

.EXAMPLE
  .\pm-check.ps1 -AssetNumber ACM-IT8024-NBK002 -RequiredApps "Google Chrome","Microsoft Office"

  Jalankan sebagai administrator supaya BitLocker (No 17) dan beberapa data baterai bisa dibaca.
#>
param(
  # Nomor aset di Jejak. Kalau kosong, Jejak mencocokkan lewat serial BIOS atau hostname.
  [string]$AssetNumber = "",
  # Kosong = report-<NAMAKOMPUTER>-<yyyyMMdd-HHmmss WIB>.json di folder saat ini.
  [string]$OutFile = "",
  # Daftar aplikasi standar (sebagian nama cukup). Kosong = item 12 tidak diisi (isi manual).
  [string[]]$RequiredApps = @(),
  # Update Windows dianggap baik kalau pembaruan terakhir tidak lebih lama dari ini.
  [int]$UpdateMaxDays = 60
)

$ErrorActionPreference = "Stop"
$credit = "Created with SatuInti"
Write-Host ""
Write-Host "Jejak PM Check  |  $credit" -ForegroundColor Cyan
$items = New-Object System.Collections.ArrayList
$device = [ordered]@{}

function Add-Item([int]$No, [string]$Result, [string]$Value) {
  [void]$items.Add([pscustomobject]@{ No = $No; Result = $Result; Value = $Value })
}

# Jalankan satu pemeriksaan; kalau gagal dibaca, item ditandai "check" (cek manual), bukan "ok".
function Run-Check([int]$No, [scriptblock]$Body) {
  try { & $Body }
  catch { Add-Item $No "check" "Tidak bisa dibaca otomatis; periksa manual." }
}

# Kode status dari Windows Security Center (antivirus / firewall).
function Read-ProductState([int]$State) {
  $hex = [Convert]::ToString($State, 16).PadLeft(6, "0")
  $on = $hex.Substring(2, 2)
  $sig = $hex.Substring(4, 2)
  return [pscustomobject]@{ Enabled = ($on -eq "10" -or $on -eq "11"); UpToDate = ($sig -eq "00") }
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

# ---- info perangkat ----
$cs = $null; $os = $null; $bios = $null; $cpu = $null
try { $cs = Get-CimInstance Win32_ComputerSystem } catch {}
try { $os = Get-CimInstance Win32_OperatingSystem } catch {}
try { $bios = Get-CimInstance Win32_BIOS } catch {}
try { $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1 } catch {}

if ($cpu) { $device["cpu"] = ([string]$cpu.Name).Trim() }
if ($cs) {
  $device["model"] = ("{0} {1}" -f $cs.Manufacturer, $cs.Model).Trim()
  $device["ram_gb"] = [string][math]::Round($cs.TotalPhysicalMemory / 1GB, 1)
}
if ($os) { $device["os"] = ("{0} (build {1})" -f $os.Caption, $os.BuildNumber).Trim() }
if ($bios) { $device["bios_version"] = ([string]$bios.SMBIOSBIOSVersion).Trim() }

# ---- 3: akses admin ----
Run-Check 3 {
  if ($isAdmin) { Add-Item 3 "ok" "Skrip dijalankan sebagai administrator." }
  else { Add-Item 3 "check" "Tidak dijalankan sebagai administrator; pastikan teknisi punya akses admin." }
}

# ---- 6: kesehatan disk ----
Run-Check 6 {
  $disks = @(Get-PhysicalDisk)
  if ($disks.Count -eq 0) { throw "no disk" }
  $bad = @($disks | Where-Object { $_.HealthStatus -ne "Healthy" })
  $text = ($disks | ForEach-Object { "{0}: {1}" -f $_.FriendlyName, $_.HealthStatus }) -join "; "
  if ($bad.Count -eq 0) { Add-Item 6 "ok" $text } else { Add-Item 6 "ng" $text }
}

# ---- 7: pemakaian RAM dan disk ----
Run-Check 7 {
  $ramTotal = [double]$os.TotalVisibleMemorySize
  $ramUsedPct = [math]::Round((($ramTotal - [double]$os.FreePhysicalMemory) / $ramTotal) * 100)
  $sysDrive = $env:SystemDrive
  $vol = Get-CimInstance Win32_LogicalDisk -Filter ("DeviceID='{0}'" -f $sysDrive)
  $freePct = [math]::Round(([double]$vol.FreeSpace / [double]$vol.Size) * 100)
  $device["disk_sistem_gb"] = [string][math]::Round($vol.Size / 1GB)
  $text = "RAM terpakai $ramUsedPct%, disk $sysDrive sisa $freePct%"
  if ($ramUsedPct -gt 90 -or $freePct -lt 10) { Add-Item 7 "ng" $text } else { Add-Item 7 "ok" $text }
}

# ---- 8: kesehatan baterai ----
Run-Check 8 {
  $bat = Get-CimInstance Win32_Battery | Select-Object -First 1
  if (-not $bat) { Add-Item 8 "na" "Tidak ada baterai (perangkat desktop)."; return }
  $pct = $null
  try {
    $full = (Get-CimInstance -Namespace root\wmi -ClassName BatteryFullChargedCapacity | Select-Object -First 1).FullChargedCapacity
    $design = (Get-CimInstance -Namespace root\wmi -ClassName BatteryStaticData | Select-Object -First 1).DesignedCapacity
    if ($full -and $design) { $pct = [math]::Round(($full / $design) * 100) }
  } catch {}
  if ($null -eq $pct) { Add-Item 8 "check" ("Kapasitas desain tidak terbaca; muatan sekarang {0}%." -f $bat.EstimatedChargeRemaining); return }
  $text = "Kapasitas $pct% dari desain"
  if ($pct -ge 70) { Add-Item 8 "ok" $text } else { Add-Item 8 "ng" $text }
}

# ---- 11: update Windows ----
Run-Check 11 {
  $fix = Get-HotFix | Where-Object { $_.InstalledOn } | Sort-Object InstalledOn -Descending | Select-Object -First 1
  if (-not $fix) { Add-Item 11 "check" "Riwayat pembaruan tidak terbaca."; return }
  $days = [int]((Get-Date) - $fix.InstalledOn).TotalDays
  $reboot = Test-Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired"
  $text = "Pembaruan terakhir $days hari lalu ($($fix.HotFixID))"
  if ($reboot) { $text += "; menunggu restart" }
  if ($days -le $UpdateMaxDays -and -not $reboot) { Add-Item 11 "ok" $text } else { Add-Item 11 "ng" $text }
}

# ---- 12: aplikasi standar (hanya kalau daftar diberikan) ----
if ($RequiredApps.Count -gt 0) {
  Run-Check 12 {
    $paths = @(
      "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*",
      "HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*",
      "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*"
    )
    $names = @(Get-ItemProperty $paths -ErrorAction SilentlyContinue | ForEach-Object { $_.DisplayName } | Where-Object { $_ })
    $missing = @($RequiredApps | Where-Object { $app = $_; -not ($names | Where-Object { $_ -like "*$app*" }) })
    if ($missing.Count -eq 0) { Add-Item 12 "ok" "Semua aplikasi standar terpasang." }
    else { Add-Item 12 "ng" ("Belum terpasang: " + ($missing -join ", ")) }
  }
}

# ---- 13: antivirus ----
$avList = @()
try { $avList = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct) } catch {}
Run-Check 13 {
  if ($avList.Count -eq 0) { Add-Item 13 "check" "Antivirus tidak terdeteksi oleh Windows Security Center."; return }
  $parts = @(); $good = $false
  foreach ($av in $avList) {
    $s = Read-ProductState $av.productState
    $parts += ("{0}: {1}, definisi {2}" -f $av.displayName, $(if ($s.Enabled) { "aktif" } else { "nonaktif" }), $(if ($s.UpToDate) { "terbaru" } else { "kedaluwarsa" }))
    if ($s.Enabled -and $s.UpToDate) { $good = $true }
  }
  if ($good) { Add-Item 13 "ok" ($parts -join "; ") } else { Add-Item 13 "ng" ($parts -join "; ") }
}

# ---- 16: firewall (Windows Firewall, atau firewall antivirus pihak ketiga seperti Kaspersky) ----
Run-Check 16 {
  $winOn = $false; $winText = ""
  try {
    $profiles = @(Get-NetFirewallProfile)
    $winOn = (@($profiles | Where-Object { -not $_.Enabled }).Count -eq 0)
    $winText = ($profiles | ForEach-Object { "{0}={1}" -f $_.Name, $(if ($_.Enabled) { "aktif" } else { "mati" }) }) -join ", "
  } catch {}
  if ($winOn) { Add-Item 16 "ok" "Windows Firewall aktif ($winText)"; return }

  $fwList = @()
  try { $fwList = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName FirewallProduct) } catch {}
  $thirdOn = @($fwList | Where-Object { $_.displayName -notlike "*Windows*" -and (Read-ProductState $_.productState).Enabled })
  if ($thirdOn.Count -gt 0) { Add-Item 16 "ok" ("Firewall pihak ketiga aktif: " + (($thirdOn | ForEach-Object { $_.displayName }) -join ", ")); return }

  $avOn = @($avList | Where-Object { (Read-ProductState $_.productState).Enabled })
  if ($avOn.Count -gt 0) {
    Add-Item 16 "check" ("Windows Firewall mati. Antivirus aktif: " + (($avOn | ForEach-Object { $_.displayName }) -join ", ") + ". Pastikan modul firewall-nya menyala.")
  } else {
    Add-Item 16 "ng" "Tidak ada firewall yang aktif. $winText"
  }
}

# ---- 17: enkripsi disk (BitLocker) ----
Run-Check 17 {
  if (-not $isAdmin) { Add-Item 17 "check" "Perlu dijalankan sebagai administrator untuk membaca BitLocker."; return }
  $v = Get-BitLockerVolume -MountPoint $env:SystemDrive
  $text = "Drive {0}: perlindungan {1}, status {2}" -f $env:SystemDrive, $v.ProtectionStatus, $v.VolumeStatus
  if ($v.ProtectionStatus -eq "On") { Add-Item 17 "ok" $text } else { Add-Item 17 "ng" $text }
}

# ---- 18: akun admin lokal (daftar saja; penilaian oleh teknisi) ----
Run-Check 18 {
  $members = @(Get-LocalGroupMember -SID "S-1-5-32-544" | ForEach-Object { $_.Name })
  Add-Item 18 "check" ("Anggota grup Administrators ({0}): {1}" -f $members.Count, ($members -join ", "))
}

# ---- 19: kunci layar otomatis ----
Run-Check 19 {
  $desk = Get-ItemProperty "HKCU:\Control Panel\Desktop" -ErrorAction SilentlyContinue
  $pol = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" -ErrorAction SilentlyContinue
  $seconds = $null
  if ($pol -and $pol.InactivityTimeoutSecs) { $seconds = [int]$pol.InactivityTimeoutSecs }
  elseif ($desk -and $desk.ScreenSaveActive -eq "1" -and $desk.ScreenSaverIsSecure -eq "1" -and $desk.ScreenSaveTimeOut) { $seconds = [int]$desk.ScreenSaveTimeOut }
  if ($null -eq $seconds) { Add-Item 19 "ng" "Layar tidak terkunci otomatis."; return }
  $minutes = [math]::Round($seconds / 60, 1)
  $text = "Layar terkunci otomatis setelah $minutes menit"
  if ($seconds -le 900) { Add-Item 19 "ok" $text } else { Add-Item 19 "ng" "$text (lebih dari 15 menit)" }
}

# ---- 22: domain dan Group Policy ----
Run-Check 22 {
  if ($cs.PartOfDomain) { Add-Item 22 "ok" ("Tergabung domain " + $cs.Domain) }
  else { Add-Item 22 "na" "Tidak tergabung domain (workgroup)." }
}

# ---- tulis report.json ----
$report = [ordered]@{}
$report["generated_by"] = $credit
$report["generated_at"] = (Get-Date).ToString("yyyy-MM-ddTHH:mm:sszzz")
if ($AssetNumber) { $report["asset_number"] = $AssetNumber }
$report["hostname"] = $env:COMPUTERNAME
if ($bios -and $bios.SerialNumber) { $report["bios_serial"] = ([string]$bios.SerialNumber).Trim() }
$report["device"] = $device
$report["items"] = @($items)

$json = $report | ConvertTo-Json -Depth 5
if (-not $OutFile) {
  # Waktu WIB (UTC+7) dipakai di nama file, tidak ikut zona waktu laptop.
  $wib = [DateTime]::UtcNow.AddHours(7).ToString("yyyyMMdd-HHmmss")
  $name = ($env:COMPUTERNAME -replace '[^A-Za-z0-9_.-]', '_')
  $OutFile = ".\report-$name-$wib.json"
}
$path = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutFile)
[IO.File]::WriteAllText($path, $json, (New-Object System.Text.UTF8Encoding($false)))

Write-Host ""
Write-Host "Hasil pemeriksaan ($env:COMPUTERNAME)" -ForegroundColor Cyan
foreach ($i in $items) { Write-Host ("  [{0,-5}] No {1,2}  {2}" -f $i.Result, $i.No, $i.Value) }
Write-Host ""
Write-Host "Disimpan ke: $path" -ForegroundColor Green
Write-Host $credit -ForegroundColor DarkGray
if (-not $AssetNumber) { Write-Host "Catatan: -AssetNumber kosong; Jejak akan mencocokkan lewat serial BIOS atau hostname." -ForegroundColor Yellow }
