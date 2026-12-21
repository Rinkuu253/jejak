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

  Selain checklist, file juga berisi data perangkat: model, serial BIOS, CPU, RAM, OS, disk, TPM,
  domain/Entra ID, BitLocker (status, ID dan recovery key), lisensi
  Windows/Office (hanya 5 karakter terakhir kunci), Office terpasang, kartu jaringan (MAC asli, IP),
  dan kesehatan baterai (powercfg /batteryreport).

  Opsional: taruh licenses.csv (kolom BU,Version,PIDKEY) di folder yang sama untuk mencocokkan
  lisensi Office ke BU. Kunci lengkapnya tidak ikut ke laporan. Jangan masukkan file itu ke repo.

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

# Nilai di "device" harus teks pendek (Jejak menyimpan maksimal 200 karakter per nilai).
function Set-Device([string]$Key, $Value) {
  if ($null -eq $Value) { return }
  $t = ([string]$Value).Trim()
  if (-not $t) { return }
  if ($t.Length -gt 200) { $t = $t.Substring(0, 197) + "..." }
  $device[$Key] = $t
}

# ---- kueri lambat dijalankan paralel: lisensi Windows/Office dan laporan baterai ----
$pool = [RunspaceFactory]::CreateRunspacePool(1, 3)
$pool.Open()
$psLic = [PowerShell]::Create()
$psLic.RunspacePool = $pool
[void]$psLic.AddScript({
  @(Get-CimInstance SoftwareLicensingProduct -Filter "PartialProductKey IS NOT NULL" -ErrorAction SilentlyContinue)
})
$hLic = $psLic.BeginInvoke()
$psBatt = [PowerShell]::Create()
$psBatt.RunspacePool = $pool
[void]$psBatt.AddScript({
  $wb = @(Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue)
  $xmlPath = Join-Path $env:TEMP ("batt_" + [guid]::NewGuid().ToString("N") + ".xml")
  $null = powercfg /batteryreport /xml /output $xmlPath 2>$null
  $rep = @()
  if (Test-Path $xmlPath) {
    try {
      [xml]$bx = Get-Content $xmlPath -ErrorAction Stop
      if ($bx.BatteryReport.Batteries.Battery) { $rep = @($bx.BatteryReport.Batteries.Battery) }
    } catch {}
    Remove-Item $xmlPath -Force -ErrorAction SilentlyContinue
  }
  @{ WB = $wb; Rep = $rep }
})
$hBatt = $psBatt.BeginInvoke()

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
if ($os) { $device["os"] = ("{0} {1} (build {2})" -f $os.Caption, $os.OSArchitecture, $os.BuildNumber).Trim() }
if ($bios) { $device["bios_version"] = ([string]$bios.SMBIOSBIOSVersion).Trim() }
Set-Device "computer_name" $env:COMPUTERNAME
if ($bios) { Set-Device "bios_serial" $bios.SerialNumber }
if ($cs) { Set-Device "domain" $(if ($cs.PartOfDomain) { "Domain: " + $cs.Domain } else { "Workgroup: " + $cs.Domain }) }

# Entra ID (Azure AD) dari dsregcmd.
try {
  $ds = @{}
  foreach ($line in @(dsregcmd /status 2>$null)) {
    if ($line -match '^\s*([^:]+?)\s*:\s*(.+?)\s*$') { $ds[$matches[1].Trim()] = $matches[2].Trim() }
  }
  if ($ds.Count -gt 0) {
    $aad = if ($ds["AzureAdJoined"]) { $ds["AzureAdJoined"] } else { "N/A" }
    $parts = @($(if ($aad -eq "YES" -and $ds["TenantName"]) { "AzureAD=YES (" + $ds["TenantName"] + ")" } else { "AzureAD=$aad" }))
    if ($ds["WorkplaceJoined"] -eq "YES") { $parts += ("Workplace=YES" + $(if ($ds["WorkplaceTenantName"]) { " (" + $ds["WorkplaceTenantName"] + ")" } else { "" })) }
    Set-Device "entra_id" ($parts -join " | ")
  }
} catch {}

try {
  $t = Get-Tpm -ErrorAction Stop
  Set-Device "tpm" $(if ($null -ne $t.TpmPresent) { "Present=$($t.TpmPresent), Ready=$($t.TpmReady)" } else { "Unavailable" })
} catch { Set-Device "tpm" "Unavailable (perlu administrator)" }

# Semua drive terenkripsi, termasuk recovery key-nya (keputusan Mat): file laporan dan data perangkat di Jejak
# jadi berisi kunci pemulihan laptop, simpan dan bagikan dengan hati-hati.
if ($isAdmin) {
  try {
    $enc = @(Get-BitLockerVolume -ErrorAction Stop | Where-Object { $_.VolumeStatus -ne "FullyDecrypted" -or $_.ProtectionStatus -eq "On" })
    if ($enc.Count -eq 0) { Set-Device "bitlocker" "Tidak ada drive terenkripsi" }
    $i = 0
    foreach ($bv in $enc) {
      $i++
      $rks = @($bv.KeyProtector | Where-Object { $_.KeyProtectorType -eq "RecoveryPassword" })
      $rk = if ($rks.Count -gt 0) { "ID recovery key " + (($rks | ForEach-Object { $_.KeyProtectorId }) -join ", ") } else { "tanpa recovery key" }
      Set-Device ("bitlocker_" + $i) ("{0} {1} (Protection: {2}), {3}" -f $bv.MountPoint, $bv.VolumeStatus, $bv.ProtectionStatus, $rk)
      $k = 0
      foreach ($r in $rks) {
        $k++
        Set-Device ("bitlocker_" + $i + "_recovery_key" + $(if ($k -gt 1) { "_$k" } else { "" })) $r.RecoveryPassword
      }
    }
  } catch {}
}

# Kartu jaringan fisik: MAC asli (bukan acak), mode MAC, IP.
try {
  $nets = @(Get-NetAdapter -ErrorAction Stop | Where-Object { $_.HardwareInterface -eq $true -and $_.Virtual -eq $false } |
    Sort-Object @{ Expression = { if ($_.Name -match "Wi-?Fi|WLAN|Wireless") { 0 } else { 1 } } }, Name)
  $fmt = { param($h) if ($h.Length -eq 12) { $h -replace "(.{2})(?=.)", '$1-' } else { $h } }
  $i = 0
  foreach ($n in $nets) {
    $i++
    $ip = if ($n.Status -eq "Up") { (Get-NetIPAddress -InterfaceIndex $n.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | Select-Object -First 1).IPAddress } else { $null }
    $cur = ([string]$n.MacAddress -replace "[^0-9A-Fa-f]", "").ToUpper()
    $perm = ([string]$n.PermanentAddress -replace "[^0-9A-Fa-f]", "").ToUpper()
    $curFmt = & $fmt $cur
    $fixed = if ($perm.Length -eq 12) { & $fmt $perm } else { $curFmt }
    $local = if ($cur.Length -ge 2) { ([Convert]::ToInt32($cur.Substring(0, 2), 16) -band 2) -ne 0 } else { $false }
    $mode = if ($perm.Length -eq 12 -and $cur -ne $perm) { "Randomized ($curFmt)" } elseif ($local) { "Randomized / Local" } else { "Fixed" }
    $link = if ($ip) { "$($n.Status) ($ip)" } else { [string]$n.Status }
    Set-Device ("net_" + $i) ("{0}: MAC {1} [{2}], {3}" -f $n.Name, $fixed, $mode, $link)
  }
} catch {}

# Office terpasang (Click-to-Run).
$c2rYear = $null
$c2r = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Office\ClickToRun\Configuration" -ErrorAction SilentlyContinue
if ($c2r -and $c2r.ProductReleaseIds) {
  Set-Device "office_installed" ("{0} ({1}, v{2})" -f $c2r.ProductReleaseIds, $c2r.Platform, $c2r.VersionToReport)
  if ($c2r.ProductReleaseIds -match "(2019|2021|2024)") { $c2rYear = $matches[1] }
} else { Set-Device "office_installed" "Tidak terpasang" }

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
  Set-Device "drive_sistem" ("{0} {1} GB kosong / {2} GB total" -f $sysDrive, [math]::Round($vol.FreeSpace / 1GB, 1), [math]::Round($vol.Size / 1GB, 1))
  $text = "RAM terpakai $ramUsedPct%, disk $sysDrive sisa $freePct%"
  if ($ramUsedPct -gt 90 -or $freePct -lt 10) { Add-Item 7 "ng" $text } else { Add-Item 7 "ok" $text }
}

# ---- hasil kueri paralel ----
$lics = @(); $battRes = $null
try { $lics = @($psLic.EndInvoke($hLic)) } catch {}
try { $battRes = $psBatt.EndInvoke($hBatt) | Select-Object -First 1 } catch {}
$psLic.Dispose(); $psBatt.Dispose(); $pool.Close(); $pool.Dispose()

$licMap = @{ 0 = "Unlicensed"; 1 = "Licensed"; 2 = "OOB Grace"; 3 = "OOT Grace"; 4 = "Non-Genuine Grace"; 5 = "Notification"; 6 = "Extended Grace" }
function Lic-Status($l) { $s = $licMap[[int]$l.LicenseStatus]; if (-not $s) { $s = "Code " + $l.LicenseStatus }; $s }

# Lisensi Windows: hanya 5 karakter terakhir kunci yang dibaca Windows (dan disimpan di sini).
$i = 0
foreach ($w in @($lics | Where-Object { $_.ApplicationID -eq "55c92734-d682-4d71-983e-d6ec3f16059f" })) {
  $i++
  Set-Device $(if ($i -eq 1) { "windows_license" } else { "windows_license_$i" }) ("{0} | {1} | key ...{2}" -f $w.Name, (Lic-Status $w), $w.PartialProductKey)
}
if ($i -eq 0) { Set-Device "windows_license" "Tidak ada kunci aktif terdeteksi" }

# Lisensi Office, dicocokkan ke licenses.csv (BU,Version,PIDKEY) kalau file itu ada di folder skrip.
# Yang dipakai dari CSV hanya BU, versi, dan 5 karakter terakhir kunci; kunci lengkap tidak ikut ke laporan.
$dbEntries = @()
$licDb = Join-Path $PSScriptRoot "licenses.csv"
if (Test-Path $licDb) {
  try {
    $dbEntries = @(Import-Csv $licDb -ErrorAction Stop | Where-Object {
        $_.BU -and $_.Version -and $_.PIDKEY -and (@("", "key", "N/A", "NONE") -notcontains $_.PIDKEY.Trim())
      } | ForEach-Object {
        $k = ($_.PIDKEY.Trim() -replace "[^A-Za-z0-9]", "").ToUpper()
        [pscustomobject]@{ BU = $_.BU.Trim(); Version = $_.Version.Trim(); Last5 = $(if ($k.Length -ge 5) { $k.Substring($k.Length - 5) } else { $k }) }
      })
  } catch {}
}
$i = 0
foreach ($o in @($lics | Where-Object { $_.ApplicationID -eq "0ff1ce15-a989-479d-af46-f275c6370663" })) {
  $i++
  $partial = if ($o.PartialProductKey) { ([string]$o.PartialProductKey).Trim().ToUpper() } else { "" }
  $licYear = $null
  if ($o.Name -match "Office\s*(19|21|24)") { $licYear = "20" + $matches[1] } elseif ($o.Name -match "(2019|2021|2024)") { $licYear = $matches[1] }
  $match = @($dbEntries | Where-Object { $_.Last5 -eq $partial } | Select-Object -First 1)
  if ($match) {
    $m = $match[0]
    $check = if ($c2rYear) { $(if ($m.Version -eq $c2rYear) { "OK, cocok dengan Office $c2rYear" } else { "TIDAK COCOK, Office terpasang $c2rYear, lisensi $($m.Version)" }) }
      elseif ($licYear) { $(if ($m.Version -eq $licYear) { "OK, cocok dengan edisi $licYear" } else { "TIDAK COCOK, edisi $licYear, data $($m.Version)" }) }
      else { "versi data $($m.Version)" }
    $bu = "BU=$($m.BU), $check"
  } elseif ($dbEntries.Count -gt 0) {
    $bu = "BU tidak dikenal (key ...$partial tidak ada di licenses.csv)"
    if ($c2rYear -and $licYear -and $c2rYear -ne $licYear) { $bu += ", TIDAK COCOK, Office terpasang $c2rYear, lisensi $licYear" }
  } else { $bu = $null }
  $text = "{0} | {1} | key ...{2}" -f $o.Name, (Lic-Status $o), $partial
  if ($bu) { $text += " | " + $bu }
  Set-Device $(if ($i -eq 1) { "office_license" } else { "office_license_$i" }) $text
}
if ($i -eq 0) { Set-Device "office_license" "Tidak ada kunci Office aktif terdeteksi" }

# Detail baterai dari powercfg /batteryreport.
$repBatts = @(); $wbs = @()
if ($battRes) { $repBatts = @($battRes.Rep); $wbs = @($battRes.WB) }
$battHealth = $null
$statusMap = @{ 1 = "Pakai baterai"; 2 = "AC terhubung"; 3 = "Penuh"; 4 = "Rendah"; 5 = "Kritis"; 6 = "Mengisi"; 7 = "Mengisi (tinggi)"; 8 = "Mengisi (rendah)"; 9 = "Mengisi (kritis)"; 10 = "Tidak diketahui"; 11 = "Terisi sebagian" }
$count = [math]::Max($repBatts.Count, $wbs.Count)
for ($b = 0; $b -lt $count; $b++) {
  $rb = if ($b -lt $repBatts.Count) { $repBatts[$b] } else { $null }
  $w = if ($b -lt $wbs.Count) { $wbs[$b] } else { $null }
  $parts = @()
  if ($rb) {
    $design = [double]$rb.DesignCapacity; $full = [double]$rb.FullChargeCapacity
    $parts += ("{0} ({1}, {2})" -f $rb.Id, $rb.Manufacturer, $rb.Chemistry)
    $parts += ("desain {0} mWh, penuh {1} mWh" -f $rb.DesignCapacity, $rb.FullChargeCapacity)
    if ($design -gt 0) {
      $h = [math]::Round(($full / $design) * 100, 1)
      if ($null -eq $battHealth) { $battHealth = $h }
      $grade = if ($h -ge 80) { "Good" } elseif ($h -ge 60) { "Fair" } else { "Degraded / Replace Soon" }
      $parts += "health $h% ($grade)"
    }
    if ($rb.CycleCount) { $parts += ("cycle " + $rb.CycleCount) }
  }
  if ($w) {
    $st = $statusMap[[int]$w.BatteryStatus]; if (-not $st) { $st = "Kode " + $w.BatteryStatus }
    $parts += ("muatan {0}% ({1})" -f $w.EstimatedChargeRemaining, $st)
  }
  Set-Device $(if ($b -eq 0) { "battery" } else { "battery_" + ($b + 1) }) ($parts -join " | ")
  if ($rb -and $rb.SerialNumber) { Set-Device $(if ($b -eq 0) { "battery_serial" } else { "battery_serial_" + ($b + 1) }) $rb.SerialNumber }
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
  if ($null -eq $pct -and $null -ne $battHealth) { $pct = [math]::Round($battHealth) }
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
