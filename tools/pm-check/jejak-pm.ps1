<#
.SYNOPSIS
  Jejak PM: cek laptop (pm-check) dan unggah hasilnya ke Jejak (pm-upload) dalam satu skrip.
  Created with SatuInti.

.DESCRIPTION
  Jalankan lewat Jejak-PM.bat (menu). Bisa juga langsung:
    powershell -ExecutionPolicy Bypass -File .\jejak-pm.ps1 -Mode Check
    powershell -ExecutionPolicy Bypass -File .\jejak-pm.ps1 -Mode Upload

  Cek laptop (butuh administrator, akan minta izin sendiri):
    Hanya MEMBACA informasi sistem lewat perintah Windows standar, tidak mengubah pengaturan,
    tidak memasang apa pun, tidak memakai jaringan. Hasilnya satu file
    hasil\report-<NAMAKOMPUTER>-<yyyyMMdd-HHmmss WIB>.json berisi checklist PM dan data perangkat:
    model, serial BIOS, CPU, RAM, OS, disk, TPM, domain/Entra ID, BitLocker (status, ID dan
    recovery key), lisensi Windows/Office (5 karakter terakhir kunci), Office terpasang, kartu
    jaringan (MAC asli, IP), dan kesehatan baterai.
    Opsional: licenses.csv (BU,Version,PIDKEY) di folder ini untuk mencocokkan lisensi Office ke BU.

  Upload:
    Login ke Jejak, cocokkan tiap file di folder hasil ke aset (nomor aset, hostname, serial BIOS)
    dan ke jadwal PM aset itu yang belum selesai, tampilkan rencana, tanya Y/N, lalu unggah.
    Aset yang belum ada dibuat (kalau file punya nomor aset dan unit diisi). File yang berhasil
    dipindah ke hasil\terkirim dan recovery key-nya dihapus dari file, catatan di hasil\upload-log-<waktu>.csv.
#>
param(
  [string]$AssetNumber = "",
  # Alamat API Jejak dan unit aset baru; default dari env (diatur di Jejak-PM.bat).
  [string]$ApiUrl = $(if ($env:JEJAK_API) { $env:JEJAK_API } else { "https://jejak-api-satuinti.vercel.app" }),
  [string]$Unit = $(if ($null -ne $env:JEJAK_UNIT) { $env:JEJAK_UNIT } else { "" })
)

$root = $PSScriptRoot
$hasil = Join-Path $root "hasil"
if (-not (Test-Path -LiteralPath $hasil)) { [void](New-Item -ItemType Directory -Path $hasil) }

function Test-Admin {
  ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# =============================================================== tampilan
function Show-Wrapped([string]$prefix, [string]$text, [string]$color) {
  # Cetak teks dengan pemotongan baris di batas kata, baris lanjutan menjorok sejajar.
  $width = 100
  try { $width = $Host.UI.RawUI.WindowSize.Width } catch {}
  if ($width -lt 40) { $width = 100 }
  $avail = [math]::Max(20, $width - 2 - $prefix.Length)
  $indent = " " * $prefix.Length
  $line = ""
  $first = $true
  foreach ($word in ($text -split " ")) {
    if ($line.Length -gt 0 -and ($line.Length + 1 + $word.Length) -gt $avail) {
      Write-Host (($(if ($first) { $prefix } else { $indent })) + $line) -ForegroundColor $color
      $first = $false
      $line = $word
    } else {
      $line = $(if ($line.Length -gt 0) { "$line $word" } else { $word })
    }
  }
  Write-Host (($(if ($first) { $prefix } else { $indent })) + $line) -ForegroundColor $color
}
function Show-Title([string]$text) {
  $line = "=" * 58
  Write-Host ""
  Write-Host $line -ForegroundColor Cyan
  Write-Host ("  " + $text) -ForegroundColor Cyan
  Write-Host $line -ForegroundColor Cyan
}
function Show-Step([int]$n, [int]$total, [string]$text) {
  Write-Host ""
  Write-Host ("[Langkah {0} dari {1}] {2}" -f $n, $total, $text) -ForegroundColor Cyan
  Write-Host ("-" * 58) -ForegroundColor DarkGray
}
function Show-Banner {
  # Gambar pembuka. Sengaja hanya karakter ASCII supaya tampil benar di semua jendela PowerShell.
  $art = @(
    @('   o o o    ','  ###   #####     ###    ###    #   #','          '),
    @('  (     )   ','   #    #          #    #   #   #  # ','    o o o '),
    @('   \   /    ','   #    ####       #    #####   ###  ','   (     )'),
    @('    ^-^     ','#  #    #       #  #    #   #   #  # ','    \   / '),
    @('            ',' ##     #####    ##     #   #   #   #','     ^-^  ')
  )
  $warna = @("Cyan", "Cyan", "Cyan", "DarkCyan", "DarkCyan")
  Write-Host ""
  for ($i = 0; $i -lt $art.Count; $i++) {
    Write-Host $art[$i][0] -NoNewline -ForegroundColor DarkYellow
    Write-Host $art[$i][1] -NoNewline -ForegroundColor $warna[$i]
    Write-Host $art[$i][2] -ForegroundColor DarkYellow
  }
  $w = 62
  $pad = { param($t) "| " + $t.PadRight($w - 4) + " |" }
  $server = ([Uri]$ApiUrl).Host
  Write-Host ("  +" + ("-" * ($w - 2)) + "+") -ForegroundColor DarkGray
  Write-Host ("  " + (& $pad "Alat cek laptop dan upload aset ke Jejak")) -ForegroundColor White
  Write-Host ("  " + (& $pad ("Komputer: {0}   Versi: 2026.12.22-h" -f $env:COMPUTERNAME))) -ForegroundColor Gray
  Write-Host ("  " + (& $pad ("Server  : {0}" -f $server))) -ForegroundColor Gray
  $akses = $(if (Test-Admin) { "Administrator" } else { "Biasa (BitLocker tidak terbaca)" })
  Write-Host ("  " + (& $pad ("Akses   : {0}" -f $akses))) -ForegroundColor Gray
  Write-Host ("  +" + ("-" * ($w - 2)) + "+") -ForegroundColor DarkGray
  Write-Host ""
}
function Show-Ok([string]$text) { Show-Wrapped "  [OK] " $text "Green" }
function Show-Warn([string]$text) { Show-Wrapped "  [!]  " $text "Yellow" }
function Show-Bad([string]$text) { Show-Wrapped "  [X]  " $text "Red" }
function Show-Info([string]$text) { Show-Wrapped "       " $text "Gray" }

# =============================================================== cek laptop
function Invoke-PmCheck {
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
  foreach ($i in $items) {
    $label = switch ($i.Result) { "ok" { "[OK]" } "ng" { "[MASALAH]" } default { "[CEK]" } }
    $col = switch ($i.Result) { "ok" { "Green" } "ng" { "Red" } default { "Yellow" } }
    Show-Wrapped ("  {0,-9} No {1,2}  " -f $label, $i.No) ([string]$i.Value) $col
  }
  Write-Host ""
  $nCek = @($items | Where-Object { $_.Result -eq "check" }).Count
  $nOk = @($items | Where-Object { $_.Result -eq "ok" }).Count
  $nNg = @($items | Where-Object { $_.Result -eq "ng" }).Count
  Write-Host ("Ringkasan: {0} item beres, {1} bermasalah, {2} perlu dicek manual." -f $nOk, $nNg, $nCek) -ForegroundColor White
  Show-Ok "Hasil disimpan: $path"
  if (-not $AssetNumber) { Show-Info "Nomor aset tidak diisi. Jejak mencocokkan laptop ini lewat serial BIOS atau nama komputer." }

}

# =============================================================== upload
function Invoke-PmUpload {
  param(
    # Folder berisi file hasil pm-check (*.json). Default: folder saat ini.
    [string]$Folder = ".",
    # Alamat API Jejak.
    [string]$ApiUrl = "https://jejak-api-satuinti.vercel.app",
    # Username atau email Jejak. Password ditanya saat jalan (atau dari env JEJAK_PASSWORD).
    [string]$User = "",
    # Mulai PM yang statusnya masih terjadwal/disepakati/terlambat sebelum mengunggah.
    [switch]$StartPm,
    # Hanya cek kecocokan, tidak memulai PM, tidak mengunggah, tidak memindahkan file.
    [switch]$DryRun,
    # Jangan pindahkan file yang berhasil ke subfolder "terkirim".
    [switch]$KeepFiles,
    # Buat aset baru untuk laptop yang belum ada di Jejak (butuh nomor aset di file).
    [switch]$CreateAssets,
    # Kode unit untuk aset baru (mis. ACM). Kosong = unit akun yang login.
    [string]$Unit = "",
    # Tampilkan rencana (seperti -DryRun) lalu tanya dulu sebelum mengubah apa pun.
    [switch]$Ask
  )

  $ErrorActionPreference = "Stop"
  $credit = "Created with SatuInti"
  Add-Type -AssemblyName System.Net.Http
  try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }

  Write-Host ""
  if ($DryRun) { Write-Host "Mode simulasi (-DryRun): tidak ada yang diubah di Jejak." -ForegroundColor Yellow }

  $Folder = (Resolve-Path -LiteralPath $Folder).Path
  $ApiUrl = $ApiUrl.TrimEnd("/")
  $http = New-Object System.Net.Http.HttpClient
  $http.Timeout = [TimeSpan]::FromSeconds(60)

  # ---------------------------------------------------------------- HTTP

  function Invoke-Api([string]$Method, [string]$Path, $Body = $null, [System.Net.Http.HttpContent]$Content = $null) {
    $req = New-Object System.Net.Http.HttpRequestMessage ([System.Net.Http.HttpMethod]::new($Method)), ($ApiUrl + $Path)
    if ($script:token) { $req.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue "Bearer", $script:token }
    if ($Content) { $req.Content = $Content }
    elseif ($null -ne $Body) {
      $json = $Body | ConvertTo-Json -Depth 5 -Compress
      $req.Content = New-Object System.Net.Http.StringContent $json, ([Text.Encoding]::UTF8), "application/json"
    }
    try { $res = $http.SendAsync($req).GetAwaiter().GetResult() }
    catch {
      $e = $_.Exception; while ($e.InnerException) { $e = $e.InnerException }
      throw ("Server Jejak tidak bisa dihubungi: " + $e.Message)
    }
    $text = $res.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    $data = $null
    if ($text) { try { $data = $text | ConvertFrom-Json } catch { } }
    $script:lastStatus = [int]$res.StatusCode
    if (-not $res.IsSuccessStatusCode) {
      $msg = if ($data -and $data.message) { [string]$data.message } else { "HTTP " + [int]$res.StatusCode }
      throw $msg
    }
    return $data
  }

  function Enc([string]$s) { [Uri]::EscapeDataString($s) }

  # ---------------------------------------------------------------- login

  $password = $env:JEJAK_PASSWORD
  if (-not $password) {
    $secure = Read-Host "Password Jejak untuk $User" -AsSecureString
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
  }
  $script:token = $null
  try {
    $login = Invoke-Api "POST" "/auth/login" @{ identifier = $User; password = $password }
  } catch {
    Show-Bad "Tidak bisa masuk ke Jejak."
    Show-Info "Penyebab: $_"
    Show-Info "Yang perlu dicek: username dan password benar, dan laptop ini terhubung ke internet."
    Show-Info "File hasil tetap aman di folder hasil. Coba lagi nanti lewat menu 3."
    return
  }
  $script:token = $login.token
  $password = $null
  Show-Ok ("Berhasil masuk sebagai " + $(if ($login.user.name) { $login.user.name } else { $login.user.username }))

  # ---------------------------------------------------------------- baca file

  # Ambil field dengan nama yang longgar (asset_number / assetNumber / AssetNumber), sama seperti Jejak.
  function Get-Field($obj, [string[]]$Names) {
    foreach ($p in $obj.PSObject.Properties) {
      $k = ($p.Name -replace "[^A-Za-z]", "").ToLower()
      if ($Names -contains $k -and $null -ne $p.Value -and ([string]$p.Value).Trim()) { return ([string]$p.Value).Trim() }
    }
    return $null
  }

  # ---------------------------------------------------------------- hapus recovery key dari file terkirim

  $keyPattern = "\d{6}(?:-\d{6}){7}"
  function Get-RecoveryKeys([string]$Text) {
    [regex]::Matches($Text, $keyPattern) | ForEach-Object { $_.Value } | Sort-Object -Unique
  }

  # Menimpa recovery key dengan XXXXXX langsung di file yang sama (panjang sama, tanpa salinan), lalu dibaca ulang.
  function Clear-RecoveryKeys($File) {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    $text = $utf8.GetString([IO.File]::ReadAllBytes($File.FullName))
    $clean = $utf8.GetBytes([regex]::Replace($text, $keyPattern, ((@("XXXXXX") * 8) -join "-")))
    $stream = New-Object System.IO.FileStream($File.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try { $stream.Write($clean, 0, $clean.Length); $stream.SetLength($clean.Length); $stream.Flush($true) } finally { $stream.Dispose() }
    if (@(Get-RecoveryKeys ([IO.File]::ReadAllText($File.FullName))).Count -gt 0) { throw "key masih terbaca di file" }
  }

  # Semua file di folder terkirim, termasuk sisa versi lama alat ini. Key hanya dihapus kalau Jejak memastikan
  # semua key di file itu sudah tersimpan; kalau ragu, file dibiarkan apa adanya.
  function Clear-SentFiles {
    $dir = Join-Path $Folder "terkirim"
    if ($DryRun -or -not (Test-Path -LiteralPath $dir)) { return }
    $cleaned = 0
    foreach ($f in @(Get-ChildItem -LiteralPath $dir -Filter *.json -File)) {
      try {
        $keys = @(Get-RecoveryKeys ([IO.File]::ReadAllText($f.FullName)))
        if ($keys.Count -eq 0) { continue }
        $known = @((Invoke-Api "POST" "/bitlocker/known" @{ recoveryKeys = $keys }).known)
        if (@($keys | Where-Object { $known -notcontains $_ }).Count -gt 0) { throw "ada key yang belum tersimpan di Jejak. Pindahkan file ini ke folder hasil lalu upload lagi" }
        Clear-RecoveryKeys $f
        $cleaned++
      } catch {
        Write-Host "  Recovery key di terkirim\$($f.Name) TIDAK dihapus: $_" -ForegroundColor Yellow
      }
    }
    if ($cleaned -gt 0) { Write-Host "  Recovery key sudah tersimpan di Jejak dan dihapus dari $cleaned file di folder terkirim." -ForegroundColor Green }
  }

  $files = Get-ChildItem -LiteralPath $Folder -Filter *.json -File | Sort-Object Name
  if (-not $files) { Write-Host "Tidak ada file .json di $Folder" -ForegroundColor Yellow; Clear-SentFiles; return }

  $log = New-Object System.Collections.ArrayList
  function Add-Log($File, [string]$Status, [string]$Asset, [string]$Message) {
    [void]$log.Add([pscustomobject]@{ File = $File; Status = $Status; AssetNumber = $Asset; Message = $Message })
    $color = switch ($Status) { "terkirim" { "Green" } "simulasi" { "Cyan" } "dilewati" { "Yellow" } default { "Red" } }
    Show-Wrapped ("  [{0}] " -f $Status) ("{0}  {1}  {2}" -f $File, $Asset, $Message) $color
  }

  $reports = New-Object System.Collections.ArrayList
  foreach ($f in $files) {
    try {
      $raw = [IO.File]::ReadAllText($f.FullName) | ConvertFrom-Json
    } catch { Add-Log $f.Name "gagal" "" "Bukan JSON yang valid"; continue }
    $hasItems = $false
    foreach ($p in $raw.PSObject.Properties) { if (@("items", "checks", "results", "checklist") -contains $p.Name.ToLower() -and $p.Value) { $hasItems = $true } }
    if (-not $hasItems) { Add-Log $f.Name "dilewati" "" "Bukan file hasil pm-check (tidak ada daftar item)"; continue }
    $at = Get-Field $raw @("generatedat")
    $when = [DateTimeOffset]::MinValue
    if ($at) { [void][DateTimeOffset]::TryParse($at, [ref]$when) }
    if ($when -eq [DateTimeOffset]::MinValue) { $when = [DateTimeOffset]$f.LastWriteTime }
    [void]$reports.Add([pscustomobject]@{
      File = $f; When = $when
      AssetNumber = Get-Field $raw @("assetnumber", "asset", "nomoraset")
      Hostname = Get-Field $raw @("hostname", "computername", "host")
      BiosSerial = Get-Field $raw @("biosserial", "serial", "serialnumber")
      Model = $(if ($raw.device) { Get-Field $raw.device @("model") } else { $null })
    })
  }

  # ---------------------------------------------------------------- cari aset

  function Find-AssetNumber($r) {
    if ($r.AssetNumber) {
      try { [void](Invoke-Api "GET" ("/assets/" + (Enc $r.AssetNumber))); return $r.AssetNumber }
      catch { if ($script:lastStatus -ne 404) { throw } }
    }
    if ($r.Hostname) {
      $res = Invoke-Api "GET" ("/assets?pageSize=100&q=" + (Enc $r.Hostname))
      $hit = @($res.items | Where-Object { $_.hostname -and $_.hostname.ToLower() -eq $r.Hostname.ToLower() })
      if ($hit.Count -eq 1) { return $hit[0].assetNumber }
      if ($hit.Count -gt 1) { throw "Hostname $($r.Hostname) dipakai $($hit.Count) aset; isi -AssetNumber saat pm-check" }
    }
    if ($r.BiosSerial) {
      $res = Invoke-Api "GET" ("/assets?pageSize=100&q=" + (Enc $r.BiosSerial))
      $hit = @($res.items | Where-Object { $_.biosSerial -eq $r.BiosSerial -or $_.serialNumber -eq $r.BiosSerial })
      if ($hit.Count -eq 1) { return $hit[0].assetNumber }
    }
    return $null
  }

  # ---------------------------------------------------------------- aset baru

  $unitId = $null
  if ($CreateAssets -and $Unit) {
    $u = @(Invoke-Api "GET" "/units") | ForEach-Object { $_ } | Where-Object { $_.code -eq $Unit }
    if (-not $u) { Write-Host "Unit $Unit tidak ditemukan atau tidak bisa kamu akses." -ForegroundColor Red; return }
    $unitId = @($u)[0].id
  }

  # Nomor untuk laptop tanpa nomor aset: <UNIT>-TMP-<serial BIOS atau hostname>. Bisa diganti ke nomor asli
  # di Jejak (Ubah data). Primary key aset tetap UUID.
  function Get-TempNumber($r) {
    $id = if ($r.BiosSerial) { $r.BiosSerial } else { $r.Hostname }
    if (-not $id -or -not $Unit) { return $null }
    return ($Unit.ToUpper() + "-TMP-" + (($id -replace "[^A-Za-z0-9]", "").ToUpper()))
  }

  function New-Asset($r, [string]$Number) {
    $fields = @{ asset_number = $Number }
    if ($r.Model) { $fields["asset_description"] = $r.Model }
    if ($r.BiosSerial) { $fields["serial_number"] = $r.BiosSerial }
    if ($r.Hostname) { $fields["machine_device_name"] = $r.Hostname }
    $body = @{ fields = $fields }
    if ($unitId) { $body["unitId"] = $unitId }
    [void](Invoke-Api "POST" "/assets" $body)
  }

  # ---------------------------------------------------------------- jadwal PM

  # Semua jadwal dari semua kampanye yang bisa dilihat akun ini, dikelompokkan per nomor aset.
  Write-Host "Mengambil jadwal PM..." -ForegroundColor DarkGray
  $schedules = @{}
  $first = Invoke-Api "GET" "/pm/schedules?tab=all&pageSize=1"
  foreach ($c in @($first.campaigns)) {
    $page = 1
    do {
      $res = Invoke-Api "GET" ("/pm/schedules?tab=all&pageSize=100&campaignId=" + (Enc $c.id) + "&page=$page")
      foreach ($s in @($res.items)) {
        $key = $s.assetNumber.ToUpper()
        if (-not $schedules.ContainsKey($key)) { $schedules[$key] = New-Object System.Collections.ArrayList }
        [void]$schedules[$key].Add($s)
      }
      $page++
    } while (($page - 1) * 100 -lt $res.total)
  }

  # Jadwal yang sedang dikerjakan dulu; kalau tidak ada, yang belum selesai dengan jatuh tempo paling awal.
  function Pick-Schedule([string]$AssetNumber) {
    $list = $schedules[$AssetNumber.ToUpper()]
    if (-not $list) { return $null }
    $working = @($list | Where-Object { $_.status -eq "in_progress" } | Sort-Object dueDate)
    if ($working) { return $working[0] }
    $open = @($list | Where-Object { @("planned", "agreed", "overdue") -contains $_.status } | Sort-Object dueDate)
    if ($open) { return $open[0] }
    return $null
  }

  # ---------------------------------------------------------------- proses

  # Dipanggil sekali (atau dua kali dengan -Ask: simulasi dulu, lalu sungguhan setelah dikonfirmasi).
  function Invoke-Run {

    $resolved = New-Object System.Collections.ArrayList
    if (-not $DryRun) { Write-Host ("Mencocokkan {0} file ke aset di Jejak..." -f $reports.Count) -ForegroundColor DarkGray }
    foreach ($r in $reports) {
      try { $num = Find-AssetNumber $r } catch { Add-Log $r.File.Name "gagal" "" "$_"; continue }
      $r | Add-Member -NotePropertyName IsNew -NotePropertyValue $false -Force
      if (-not $num -and $CreateAssets) {
        $newNum = if ($r.AssetNumber) { $r.AssetNumber } else { Get-TempNumber $r }
        if ($newNum) {
          $what = if ($r.AssetNumber) { "Aset dibuat" } else { "Aset dibuat dengan nomor sementara (ganti ke nomor asli di Jejak > Ubah data)" }
          if ($DryRun) {
            Add-Log $r.File.Name "simulasi" $newNum ($what.Replace("Aset dibuat", "Aset belum ada, akan dibuat") + ", lalu data perangkat diunggah")
            continue
          }
          try { New-Asset $r $newNum } catch { Add-Log $r.File.Name "gagal" $newNum "Gagal membuat aset: $_"; continue }
          $num = $newNum
          $r.IsNew = $true
        }
      }
      if (-not $num) {
        $who = (@($r.Hostname, $r.BiosSerial) | Where-Object { $_ }) -join " / "
        Add-Log $r.File.Name "dilewati" "" "Aset tidak ditemukan ($who). Isi unit aset baru (JEJAK_UNIT di Jejak-PM.bat) supaya asetnya dibuat"
        continue
      }
      $r | Add-Member -NotePropertyName Asset -NotePropertyValue $num -Force
      [void]$resolved.Add($r)
    }

    $sentDir = Join-Path $Folder "terkirim"
    $groups = @($resolved | Group-Object { $_.Asset.ToUpper() })
    $n = 0
    foreach ($group in $groups) {
      $n++
      $sorted = @($group.Group | Sort-Object When -Descending)
      $r = $sorted[0]
      if (-not $DryRun) {
        Write-Host ("  ({0}/{1}) {2} ..." -f $n, $groups.Count, $r.File.Name) -ForegroundColor DarkGray
        Write-Progress -Activity "Upload ke Jejak" -Status ("{0}/{1}: {2}" -f $n, $groups.Count, $r.File.Name) -PercentComplete ([int](100 * ($n - 1) / [math]::Max(1, $groups.Count)))
      }
      foreach ($old in ($sorted | Select-Object -Skip 1)) { Add-Log $old.File.Name "dilewati" $old.Asset ("Ada file lebih baru: " + $r.File.Name) }

      # Ada PM yang bisa diisi: unggah ke PM (checklist + data perangkat). Kalau tidak: hanya data perangkat ke aset.
      $sch = Pick-Schedule $r.Asset
      if ($sch -and $sch.status -ne "in_progress" -and -not $StartPm) { $sch = $null }
      $label = if ($sch) { "PM jatuh tempo " + $sch.dueDate } else { $null }
      $newNote = if ($r.IsNew) { "Aset baru dibuat. " } else { "" }

      if ($DryRun) {
        $what = if (-not $sch) { "Belum ada PM yang berjalan; data perangkat akan diunggah ke aset" }
          elseif ($sch.status -eq "in_progress") { "Cocok dengan $label, akan diunggah" }
          else { "Cocok dengan $label, akan dimulai lalu diunggah" }
        Add-Log $r.File.Name "simulasi" $r.Asset $what
        continue
      }
      try {
        $form = New-Object System.Net.Http.MultipartFormDataContent
        $bytes = New-Object System.Net.Http.ByteArrayContent (, [IO.File]::ReadAllBytes($r.File.FullName))
        $bytes.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse("application/json")
        # Nama field dan file diberi tanda kutip: .NET tidak menambahkannya, dan parser multipart Bun menolaknya.
        $form.Add($bytes, "`"file`"", "`"" + $r.File.Name + "`"")
        if ($sch) {
          if ($sch.status -ne "in_progress") { [void](Invoke-Api "POST" ("/pm/schedules/" + $sch.id + "/start")) }
          $out = Invoke-Api "POST" ("/pm/schedules/" + $sch.id + "/report") -Content $form
          Add-Log $r.File.Name "terkirim" $r.Asset ($newNote + "$label, $($out.mapped)/$($out.total) item terisi, dicocokkan lewat $($out.matchedBy)")
        } else {
          $out = Invoke-Api "POST" ("/assets/" + (Enc $r.Asset) + "/device-report") -Content $form
          Add-Log $r.File.Name "terkirim" $r.Asset ($newNote + "Data perangkat tersimpan di aset ($($out.fields) data). Belum ada PM yang berjalan, jadi checklist belum diisi")
        }
        if (-not $KeepFiles) {
          if (-not (Test-Path -LiteralPath $sentDir)) { [void](New-Item -ItemType Directory -Path $sentDir) }
          # File lama aset yang sama ikut dipindah, supaya tidak terunggah menimpa yang baru saat dijalankan lagi.
          foreach ($f in @($r.File) + @($sorted | Select-Object -Skip 1 | ForEach-Object { $_.File })) {
            Move-Item -LiteralPath $f.FullName -Destination $sentDir -Force
          }
        }
      } catch {
        Add-Log $r.File.Name "gagal" $r.Asset "$_"
      }
    }
    Write-Progress -Activity "Upload ke Jejak" -Completed

  }

  if ($Ask -and -not $DryRun) {
    $base = $log.Count
    $DryRun = $true
    Write-Host ""
    Write-Host "Rencana (belum ada yang diubah):" -ForegroundColor Cyan
    Invoke-Run
    $planned = @($log | Select-Object -Skip $base | Where-Object { $_.Status -eq "simulasi" }).Count
    while ($log.Count -gt $base) { $log.RemoveAt($log.Count - 1) }
    $DryRun = $false
    Write-Host ""
    if ($planned -eq 0) { Write-Host "Tidak ada yang perlu diunggah atau dibuat." -ForegroundColor Yellow }
    else {
      $ans = Read-Host "Lanjutkan $planned file di atas? (Y/N)"
      if ($ans -notmatch "^[Yy]") { Write-Host "Dibatalkan, tidak ada yang diubah." -ForegroundColor Yellow; return }
      Write-Host ""
      Invoke-Run
    }
  } else {
    Invoke-Run
  }

  # ---------------------------------------------------------------- ringkasan

  Clear-SentFiles
  $stamp = [DateTime]::UtcNow.AddHours(7).ToString("yyyyMMdd-HHmmss")
  $logFile = Join-Path $Folder "upload-log-$stamp.csv"
  $log | Export-Csv -LiteralPath $logFile -NoTypeInformation -Encoding UTF8
  Write-Host ""
  $cSent = @($log | Where-Object { $_.Status -eq "terkirim" }).Count
  $cSkip = @($log | Where-Object { $_.Status -eq "dilewati" }).Count
  $cFail = @($log | Where-Object { $_.Status -eq "gagal" }).Count
  Write-Host ("Ringkasan upload: {0} terkirim, {1} dilewati, {2} gagal." -f $cSent, $cSkip, $cFail) -ForegroundColor White
  if ($cFail -gt 0) { Show-Warn "Ada yang gagal (baris merah di atas). File itu tetap di folder hasil; coba lagi lewat menu 3." }
  elseif ($cSent -gt 0) { Show-Ok "Semua file yang diproses sudah masuk ke Jejak. Buka web Jejak untuk melihatnya." }
  Write-Host "Catatan lengkap: $logFile" -ForegroundColor DarkGray

}

# =============================================================== menu

function Read-AssetNumber {
  if ($AssetNumber) { return $AssetNumber }
  Write-Host "Nomor aset di Jejak (contoh: ACM-IT8024-NBK002)."
  Show-Info "Tekan Enter saja kalau belum tahu. Jejak mencocokkan lewat serial BIOS atau nama komputer."
  return (Read-Host "Nomor aset").Trim()
}

function Start-Check {
  Show-Title "CEK LAPTOP (tanpa upload)"
  $num = Read-AssetNumber
  Show-Step 1 1 "Memeriksa laptop ini"
  Push-Location -LiteralPath $hasil
  try { Invoke-PmCheck -AssetNumber $num } finally { Pop-Location }
  Write-Host ""
  Show-Ok "Selesai. File hasil ada di folder: $hasil"
  Show-Info "Bawa folder ini ke laptop yang ada internet, lalu pilih menu 3 (Upload)."
}

function Start-Upload([switch]$Embedded) {
  if (-not $Embedded) { Show-Title "UPLOAD HASIL KE JEJAK" }
  Write-Host "Masuk dengan akun Jejak kamu."
  $user = (Read-Host "Username atau email Jejak").Trim()
  if (-not $user) { Show-Warn "Username kosong, upload dibatalkan."; return }
  $p = @{ Folder = $hasil; ApiUrl = $ApiUrl; User = $user; StartPm = $true; Ask = $true }
  if ($Unit) { $p["CreateAssets"] = $true; $p["Unit"] = $Unit }
  Invoke-PmUpload @p
}

function Start-Full {
  # Cek laptop lalu langsung upload, satu alur di satu jendela.
  Show-Title "CEK LAPTOP LALU UPLOAD KE JEJAK"
  Show-Step 1 3 "Nomor aset laptop ini"
  $num = Read-AssetNumber
  Show-Step 2 3 "Memeriksa laptop ini (tunggu sebentar)"
  Push-Location -LiteralPath $hasil
  try { Invoke-PmCheck -AssetNumber $num } finally { Pop-Location }
  Write-Host ""
  Show-Step 3 3 "Mengirim hasil ke Jejak"
  try { Start-Upload -Embedded }
  catch {
    Show-Error $_
    Show-Info "File hasil tetap aman di folder hasil. Upload nanti lewat menu 3."
  }
}

try { $host.UI.RawUI.WindowTitle = "Jejak PM" } catch {}

# Hapus tanda "diunduh dari internet" supaya peringatan Windows tidak muncul lagi.
try { Get-ChildItem -LiteralPath $root -Recurse -File | Unblock-File -ErrorAction SilentlyContinue } catch {}

# Satu jendela: kalau belum administrator, buka ulang skrip ini sebagai administrator lalu tutup jendela ini.
if (-not (Test-Admin)) {
  Write-Host ""
  Write-Host "Windows akan menanyakan izin administrator. Pilih Yes." -ForegroundColor Yellow
  Show-Info "Izin ini perlu supaya BitLocker dan data baterai bisa dibaca."
  $argList = "-NoProfile -ExecutionPolicy Bypass -NoExit -File `"$PSCommandPath`" -ApiUrl `"$ApiUrl`""
  if ($Unit) { $argList += " -Unit `"$Unit`"" }
  if ($AssetNumber) { $argList += " -AssetNumber `"$AssetNumber`"" }
  $diizinkan = $true
  try { Start-Process -FilePath "powershell.exe" -Verb RunAs -ArgumentList $argList }
  catch { $diizinkan = $false }
  if ($diizinkan) { exit 0 }
  Show-Warn "Izin administrator ditolak, jadi BitLocker dan data baterai tidak akan terbaca."
  $lanjut = (Read-Host "Tetap lanjut tanpa administrator? (Y/N)").Trim()
  if ($lanjut -notmatch "^[Yy]") { Write-Host "Dibatalkan."; exit 1 }
}
# Semua yang tampil di layar juga dicatat ke hasil\log-<waktu>.txt (password tidak ikut tercatat).
$logTxt = Join-Path $hasil ("log-" + [DateTime]::UtcNow.AddHours(7).ToString("yyyyMMdd-HHmmss") + ".txt")
$transcript = $false
try { [void](Start-Transcript -Path $logTxt -ErrorAction Stop); $transcript = $true } catch {}

# Jendela tidak boleh langsung tertutup: error apa pun ditampilkan. Menu berulang sampai pilih 3.
function Show-Error($e) {
  Write-Host ""
  Show-Bad "Ada yang tidak berjalan."
  Show-Info ("Penyebab: " + $e.Exception.Message)
  if ($e.InvocationInfo) { Write-Host ("       (baris " + $e.InvocationInfo.ScriptLineNumber + ": " + $e.InvocationInfo.Line.Trim() + ")") -ForegroundColor DarkGray }
  Show-Info "Foto layar ini dan kirim file log di folder hasil ke admin Jejak."
}
if ($true) {
  $keluar = $false
  $firstRun = $true
  while (-not $keluar) {
    if ($firstRun) { Show-Banner; $firstRun = $false } else { Show-Title "MENU JEJAK PM" }
    Write-Host "  Pilih dengan mengetik angka, lalu Enter."
    Write-Host ""
    Write-Host "  1  Cek laptop ini, lalu langsung upload ke Jejak" -ForegroundColor White
    Show-Info "Disarankan. Cukup sekali jalan; butuh internet."
    Write-Host "  2  Cek laptop saja" -ForegroundColor White
    Show-Info "Hasil disimpan di folder hasil. Cocok untuk laptop tanpa internet."
    Write-Host "  3  Upload folder hasil ke Jejak" -ForegroundColor White
    Show-Info "Untuk hasil yang sudah ada (mis. dari flashdisk)."
    Write-Host "  4  Keluar" -ForegroundColor White
    Write-Host ""
    $pilih = (Read-Host "Pilihan kamu (Enter = 1)").Trim()
    if (-not $pilih) { $pilih = "1" }
    try {
      switch ($pilih) {
        "1" { Start-Full }
        "2" { Start-Check }
        "3" { Start-Upload }
        "4" { $keluar = $true }
        default { Show-Warn "Pilihan tidak dikenal. Ketik 1, 2, 3, atau 4." }
      }
    } catch { Show-Error $_ }
  }
}
if ($transcript) { try { [void](Stop-Transcript) } catch {}; Write-Host ""; Write-Host "Catatan layar tersimpan: $logTxt" -ForegroundColor DarkGray }
Write-Host ""
Write-Host "Selesai. Terima kasih." -ForegroundColor Green
Read-Host "Tekan Enter untuk menutup jendela" | Out-Null
exit 0
