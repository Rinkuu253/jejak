<#
.SYNOPSIS
  Upload banyak file hasil pm-check.ps1 sekaligus ke Jejak.
  Created with SatuInti.

.DESCRIPTION
  Kumpulkan file hasil pm-check (mis. report-LAPTOP-IT01-20261221-151230.json) di satu folder,
  lalu jalankan skrip ini dari laptop yang punya internet. Untuk tiap file, skrip:

    1. Membaca file. File JSON yang bukan hasil pm-check dilewati.
    2. Mencari asetnya di Jejak: lewat asset_number di file, kalau kosong lewat hostname,
       lalu serial BIOS.
    3. Mencari jadwal PM aset itu yang belum selesai (dari semua kampanye yang bisa kamu lihat).
       Kalau PM-nya belum dimulai, file dilewati, kecuali pakai -StartPm.
    4. Mengunggah file ke jadwal itu, sama seperti tombol unggah di kartu "Pengecekan otomatis".
    5. Memindahkan file yang berhasil (dan file lama aset yang sama) ke subfolder "terkirim",
       lalu menulis log upload-log-<waktu WIB>.csv di folder itu.

  Kalau satu aset punya beberapa file, hanya yang paling baru yang diunggah.
  Hasil centang manual teknisi tidak ditimpa (aturan Jejak).

  Dengan -CreateAssets, laptop yang belum ada di Jejak dibuatkan asetnya, asal filenya punya
  nomor aset (pm-check dijalankan dengan -AssetNumber). Isinya: nomor aset, deskripsi = model,
  nomor seri = serial BIOS, nama perangkat = hostname. Aset baru belum punya jadwal PM, jadi
  filenya tetap di folder dan bisa diunggah lagi setelah jadwal PM dibuat.

  Akun yang dipakai harus punya akses "PM: ubah" (pm.update) dan "Aset: lihat"
  (plus "Aset: tambah" untuk -CreateAssets).

.EXAMPLE
  powershell -ExecutionPolicy RemoteSigned -File .\pm-upload.ps1 -Folder D:\hasil-pm -User admin -DryRun

  Simulasi: cocokkan semua file ke aset dan jadwal PM, tanpa mengubah apa pun di Jejak.

.EXAMPLE
  .\pm-upload.ps1 -Folder D:\hasil-pm -User admin -StartPm

  Unggah semuanya. PM yang belum dimulai otomatis ditandai "sedang dikerjakan" dulu.
.EXAMPLE
  .\pm-upload.ps1 -Folder D:\hasil-pm -User admin -CreateAssets -Unit ACM -DryRun

  Cek laptop mana yang akan dibuatkan aset baru di unit ACM.
#>
param(
  # Folder berisi file hasil pm-check (*.json). Default: folder saat ini.
  [string]$Folder = ".",
  # Alamat API Jejak.
  [string]$ApiUrl = "https://jejak-api-satuinti.vercel.app",
  # Username atau email Jejak. Password ditanya saat jalan (atau dari env JEJAK_PASSWORD).
  [Parameter(Mandatory = $true)][string]$User,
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
Write-Host "Jejak PM Upload  |  $credit" -ForegroundColor Cyan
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
  Write-Host "Gagal masuk: $_" -ForegroundColor Red
  exit 1
}
$script:token = $login.token
$password = $null
Write-Host ("Masuk sebagai " + $login.user.fullName) -ForegroundColor Green

# ---------------------------------------------------------------- baca file

# Ambil field dengan nama yang longgar (asset_number / assetNumber / AssetNumber), sama seperti Jejak.
function Get-Field($obj, [string[]]$Names) {
  foreach ($p in $obj.PSObject.Properties) {
    $k = ($p.Name -replace "[^A-Za-z]", "").ToLower()
    if ($Names -contains $k -and $null -ne $p.Value -and ([string]$p.Value).Trim()) { return ([string]$p.Value).Trim() }
  }
  return $null
}

$files = Get-ChildItem -LiteralPath $Folder -Filter *.json -File | Sort-Object Name
if (-not $files) { Write-Host "Tidak ada file .json di $Folder" -ForegroundColor Yellow; exit 0 }

$log = New-Object System.Collections.ArrayList
function Add-Log($File, [string]$Status, [string]$Asset, [string]$Message) {
  [void]$log.Add([pscustomobject]@{ File = $File; Status = $Status; AssetNumber = $Asset; Message = $Message })
  $color = switch ($Status) { "terkirim" { "Green" } "aset baru" { "Green" } "simulasi" { "Cyan" } "dilewati" { "Yellow" } default { "Red" } }
  Write-Host ("  [{0,-9}] {1}  {2}  {3}" -f $Status, $File, $Asset, $Message) -ForegroundColor $color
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
  if (-not $u) { Write-Host "Unit $Unit tidak ditemukan atau tidak bisa kamu akses." -ForegroundColor Red; exit 1 }
  $unitId = @($u)[0].id
}

function New-Asset($r) {
  $fields = @{ asset_number = $r.AssetNumber }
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
  foreach ($r in $reports) {
    try { $num = Find-AssetNumber $r } catch { Add-Log $r.File.Name "gagal" "" "$_"; continue }
    if (-not $num -and $CreateAssets -and $r.AssetNumber) {
      if ($DryRun) { Add-Log $r.File.Name "simulasi" $r.AssetNumber "Aset belum ada, akan dibuat"; continue }
      try { New-Asset $r } catch { Add-Log $r.File.Name "gagal" $r.AssetNumber "Gagal membuat aset: $_"; continue }
      Add-Log $r.File.Name "aset baru" $r.AssetNumber ("Aset dibuat" + $(if ($r.Model) { " (" + $r.Model + ")" } else { "" }) + ". Buat jadwal PM-nya, lalu jalankan skrip ini lagi untuk mengunggah")
      continue
    }
    if (-not $num) {
      $who = (@($r.Hostname, $r.BiosSerial) | Where-Object { $_ }) -join " / "
      Add-Log $r.File.Name "dilewati" "" "Aset tidak ditemukan ($who). Isi -AssetNumber saat pm-check (dan pakai -CreateAssets kalau asetnya belum ada di Jejak)"
      continue
    }
    $r | Add-Member -NotePropertyName Asset -NotePropertyValue $num -Force
    [void]$resolved.Add($r)
  }

  $sentDir = Join-Path $Folder "terkirim"
  foreach ($group in ($resolved | Group-Object { $_.Asset.ToUpper() })) {
    $sorted = @($group.Group | Sort-Object When -Descending)
    $r = $sorted[0]
    foreach ($old in ($sorted | Select-Object -Skip 1)) { Add-Log $old.File.Name "dilewati" $old.Asset ("Ada file lebih baru: " + $r.File.Name) }

    $sch = Pick-Schedule $r.Asset
    if (-not $sch) { Add-Log $r.File.Name "dilewati" $r.Asset "Tidak ada jadwal PM yang belum selesai untuk aset ini"; continue }
    $label = "jatuh tempo " + $sch.dueDate

    if ($sch.status -ne "in_progress" -and -not $StartPm) {
      Add-Log $r.File.Name "dilewati" $r.Asset "PM belum dimulai ($label). Mulai di Jejak, atau jalankan lagi dengan -StartPm"
      continue
    }
    if ($DryRun) {
      $what = if ($sch.status -eq "in_progress") { "akan diunggah" } else { "akan dimulai lalu diunggah" }
      Add-Log $r.File.Name "simulasi" $r.Asset "Cocok dengan PM $label, $what"
      continue
    }
    try {
      if ($sch.status -ne "in_progress") { [void](Invoke-Api "POST" ("/pm/schedules/" + $sch.id + "/start")) }
      $form = New-Object System.Net.Http.MultipartFormDataContent
      $bytes = New-Object System.Net.Http.ByteArrayContent (, [IO.File]::ReadAllBytes($r.File.FullName))
      $bytes.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse("application/json")
      $form.Add($bytes, "file", $r.File.Name)
      $out = Invoke-Api "POST" ("/pm/schedules/" + $sch.id + "/report") -Content $form
      Add-Log $r.File.Name "terkirim" $r.Asset ("PM $label, $($out.mapped)/$($out.total) item terisi, dicocokkan lewat $($out.matchedBy)")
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
    if ($ans -notmatch "^[Yy]") { Write-Host "Dibatalkan, tidak ada yang diubah." -ForegroundColor Yellow; exit 0 }
    Write-Host ""
    Invoke-Run
  }
} else {
  Invoke-Run
}

# ---------------------------------------------------------------- ringkasan

$stamp = [DateTime]::UtcNow.AddHours(7).ToString("yyyyMMdd-HHmmss")
$logFile = Join-Path $Folder "upload-log-$stamp.csv"
$log | Export-Csv -LiteralPath $logFile -NoTypeInformation -Encoding UTF8
Write-Host ""
foreach ($g in ($log | Group-Object Status)) { Write-Host ("  {0}: {1}" -f $g.Name, $g.Count) }
Write-Host "Log: $logFile" -ForegroundColor Green
Write-Host $credit -ForegroundColor DarkGray
