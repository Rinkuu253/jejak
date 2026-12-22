# Jejak — Product Knowledge

> Untuk orang yang akan memakai, mendemokan, mendukung, atau menjual Jejak. Tidak perlu bisa coding.
> Untuk detail teknis (arsitektur, database, deploy) baca `docs/HANDOVER.md`.

---

## 1. Apa itu Jejak

Jejak ("riwayat aset IT") adalah aplikasi web internal untuk mencatat aset IT (laptop, PC, printer, dan sejenisnya)
per unit/PT. Jejak menjawab empat pertanyaan yang biasanya hanya terjawab lewat Excel dan ingatan orang:

1. **Perangkat ini milik siapa sekarang, dan di mana?**
2. **Apa saja yang pernah terjadi padanya?** (serah terima, pindah, perbaikan, upgrade, hilang)
3. **Apakah sudah dirawat tepat waktu?** (preventive maintenance / PM)
4. **Mana bukti kertasnya?** (Berita Acara bertanda tangan, laporan PM)

Prinsipnya: **riwayat tidak boleh diubah diam-diam.** Setiap perubahan dicatat sebagai kejadian baru. Kejadian lama
tidak bisa diedit atau dihapus, jadi riwayat bisa dipercaya saat audit.

Nama perusahaan di data contoh (ACM / PT Contoh Maju) adalah fiktif.

## 2. Siapa yang memakai

| Peran | Kebutuhan | Yang paling sering dipakai |
|---|---|---|
| **Admin IT** | Mengatur semuanya, melihat semua unit | Data aset, Users/Roles/Units, Template PM, Laporan |
| **Teknisi** | Mencatat kejadian dan mengerjakan PM di lapangan | Catat perubahan, Maintenance, Audit fisik, Scan QR |
| **Viewer** | Hanya melihat | Beranda, Data aset, Dokumen |
| **Manajemen** | Ingin tahu kondisi aset | Beranda, Laporan |

Hak akses diatur per menu dan per aksi (lihat, buat, ubah, hapus, ekspor), bukan hanya tiga peran bawaan.
Admin bisa membuat role baru di menu **Role akses**. Akses juga dibatasi per unit: admin satu unit tidak melihat unit lain.

## 3. Istilah

| Istilah | Arti |
|---|---|
| **Unit** | Perusahaan/PT/lokasi pemilik aset. Data tiap unit terpisah. |
| **Aset** | Satu perangkat, dengan nomor aset unik, mis. `ACM-IT8024-NBK002`. |
| **PIC / pemakai** | Orang yang memegang perangkat saat ini, diambil dari daftar Karyawan. |
| **Karyawan** | Data induk orang. Tidak perlu akun Jejak. Nama baru yang diketik di form aset atau email otomatis didaftarkan. |
| **Kejadian (event)** | Satu catatan perubahan: serah terima, pengembalian, pindah, perbaikan, upgrade, hilang, dihapuskan, koreksi. |
| **Berita Acara** | Dokumen resmi serah terima. Jenis: BAST (serah terima), BAP (pengembalian), BAK (kerusakan/perbaikan), BAH (kehilangan), DOC. |
| **PM** | Preventive maintenance: pemeriksaan berkala sebelum perangkat rusak. |
| **Kampanye PM** | Satu periode PM, mis. "PM Semester 1", berisi jadwal per aset. |
| **Template checklist** | Daftar pemeriksaan PM, bisa umum atau per kelompok aset (laptop, PC, dst.). |
| **Panduan (KB)** | Petunjuk langkah demi langkah per item checklist, tampil di samping saat teknisi mengerjakan PM. |
| **Audit fisik** | Stock opname: mencocokkan data sistem dengan perangkat yang benar-benar ada. |
| **Alat PM** | Skrip `jejak-pm.ps1` yang memeriksa laptop Windows dan menghasilkan `report-<komputer>-<waktu>.json`, sekaligus mengunggahnya (lewat `Jejak-PM.bat`). |

## 4. Alur kerja utama

### 4.1 Memasukkan aset
- **Satu per satu**: Data aset → **Tambah aset** (`/assets/new`). Nomor aset yang sudah ada ditolak; ubah datanya lewat
  impor Excel atau Catat perubahan. Pemakai awal dipilih atau diketik (nama baru otomatis terdaftar di Karyawan) dan tercatat sebagai serah terima di riwayat. Atau
- **Massal dari Excel**: unduh template di `/assets/import`, isi, lalu **Periksa file** (simulasi tanpa menyimpan),
  baru **Impor**. Kolom pemakai, lokasi, dan kondisi hanya berlaku untuk aset baru.
- **Ubah data master** (deskripsi, grup, merek, akuntansi, dst.): halaman aset → **Ubah data**. Nomor aset dan unit
  tidak bisa diganti. Pemakai, lokasi, dan kondisi tetap lewat Catat perubahan.

### 4.2 Serah terima dan perubahan
1. Buka **Catat perubahan** (atau tombol di halaman aset). Scan QR di label aset untuk mengisi nomor otomatis.
2. Pilih jenis kejadian, isi pemakai/lokasi/catatan. Penerima dipilih dari daftar Karyawan atau diketik; nama baru otomatis terdaftar dan tidak harus punya akun Jejak. Unit aset tetap,
   kecuali diganti lewat **Unit aset** (muncul kalau kamu bisa melihat lebih dari satu unit).
3. Sistem membuat nomor dokumen otomatis, urut per unit dan bulan (mis. `BAST/ACM/2026/11/0001`).
4. Setelah disimpan, halaman aset menampilkan dokumen yang belum selesai dengan tombol **Cetak** dan **Upload scan**.
   Menu **Dokumen** punya daftar yang sama. PDF-nya berisi QR verifikasi dan tiga kolom tanda tangan.
5. Tanda tangan basah di kertas, lalu **unggah scan**. Dokumen otomatis berstatus *lengkap*.

Dokumen yang belum ada scan tampil di daftar **Menunggu tanda tangan**. Aturan dokumen wajib per jenis kejadian bisa diatur.

### 4.3 Preventive maintenance
Halaman PM menampilkan tahapnya (sepakati jadwal, checklist, konfirmasi pemakai, selesai, laporan ditandatangani) dan satu
tombol untuk langkah berikutnya. Konfirmasi pemakai boleh dilewati. PM baru bisa diselesaikan setelah semua item dicek.

1. **Maintenance → Kampanye baru.** Pilih unit dan rentang tanggal. Jadwal disebar otomatis Senin–Jumat, melewati hari libur.
2. Jadwal bisa digeser (**Atur jadwal**), dengan batas jumlah revisi.
3. Teknisi membuka PM aset, menekan **Mulai**, lalu mengisi checklist.
   - Item bisa diisi manual, atau otomatis dari hasil **alat PM** (§6).
   - Panduan item tampil di samping. Teknisi bisa memberi umpan balik apakah panduan membantu.
   - Temuan dicatat dengan foto (maksimal 6 foto masuk ke laporan).
4. Pemakai/PIC mengonfirmasi, lalu PM **Selesai**.
5. **Lihat laporan PDF** (ada tanda draf kalau belum selesai).

Template checklist diatur di **Maintenance → Template checklist** (hanya admin semua-unit).

### 4.4 Audit fisik
Menu **Audit fisik** → buat sesi untuk unit yang dipilih di topbar. Pilih **Pilih aset** (saring per grup, departemen pemakai, lokasi, atau cari, lalu
centang) supaya unit besar bisa dipecah ke beberapa audit, atau **Semua aset di unit**. Aset terpilih jadi *pending* →
scan label QR tiap perangkat → hasilnya
*ditemukan*, *beda lokasi*, atau *hilang* → **Selesaikan**. Audit selesai terkunci kecuali dibuka lagi.
Aset yang di-scan tapi tidak ada di daftar ditambahkan dan dilaporkan.
Aset *beda lokasi* atau *hilang* punya tautan **Catat pindah lokasi** / **Catat hilang**: formnya terbuka dengan jenis yang sudah
terpilih, lalu kembali ke audit. Setelah dicatat, barisnya bertanda "Perubahannya sudah dicatat".

### 4.5 Label QR
Cetak lembar stiker A4 (3×8, 63,5×33,9 mm, Avery L7160) dari halaman aset atau daftar aset (maks. 60 label).
QR berisi **nomor aset saja**, jadi bisa dibaca meski offline, dan cocok dengan nomor yang dipakai alat PM.
Scanner kamera ada di topbar, beranda, form Catat perubahan, dan audit. Kamera hanya jalan di HTTPS.

### 4.6 Laporan
Menu **Laporan**: kepatuhan PM (tepat waktu, terlambat, terlewat), umur aset dan kebutuhan peremajaan, aset yang
sering bermasalah. Jadwal PM per kampanye bisa diekspor ke Excel.

### 4.7 Panduan (knowledge base)
Menu **Panduan**: tulis petunjuk per item checklist. Setiap perubahan menjadi versi baru dengan riwayat. Satu item
checklist hanya boleh punya satu panduan terbit.

## 5. Peta menu

| Menu | Untuk apa | Izin |
|---|---|---|
| Beranda | Ringkasan, "perlu ditindaklanjuti" (termasuk PM terlambat dan PM jatuh tempo 30 hari), Scan QR | `home` |
| Data aset | Daftar, filter, detail, impor/ekspor Excel, cetak label | `assets` |
| Catat perubahan | Serah terima dan kejadian lain | `record` |
| Maintenance | Kampanye, jadwal, pengerjaan PM, template checklist | `pm` |
| BitLocker database | Recovery key laptop per drive, dicari lewat nomor aset, nama komputer, pemakai, atau ID key. Key disimpan terenkripsi dan baru tampil setelah klik **Lihat key**; siapa yang membuka dan kapan ada di tab **Riwayat dibuka** | `bitlocker` (bawaan hanya Admin IT) |
| Daftar MAC | MAC address, kartu jaringan, dan IP terakhir per hostname. Terisi dari alat PM; perangkat lain bisa ditambah sendiri, juga yang belum jadi aset | `network` |
| Database email | Akun email kantor: alamat, pemakai (dari daftar Karyawan), unit, dan status aktif. Email bersama boleh punya penanggung jawab. Password email tidak disimpan | `email` |
| Lisensi | Software dan email berbayar: jumlah dibeli, terpakai, sisa, dan tanggal habis. Dipasang ke laptop, karyawan, atau akun email. Filter **Perlu ditarik** menampilkan lisensi yang pemakainya sudah keluar. Product key tidak disimpan | `licenses` |
| Dokumen | Berita Acara, unggah scan, arsip lama, aturan wajib | `docs` |
| Audit fisik | Stock opname | `assets` |
| Laporan | Statistik PM dan umur aset | `report` |
| Panduan | Knowledge base | `kb` |
| Merek & tipe laptop | Master merek dan tipe, dengan jumlah laptop per tipe (tanpa yang hilang atau dihapuskan). Bisa tambah, ganti nama, dan gabungkan tipe yang dobel | `models` |
| Karyawan | Orang yang memegang aset dan email, terpisah dari akun login. Buka satu nama untuk melihat semua yang dipegang; filter **Nonaktif, perlu ditarik** menampilkan yang sudah keluar tapi masih memegang sesuatu. Data dobel bisa digabung | `employees` |
| Users / Role akses / Unit | Master data dan hak akses | `users` / `roles` / `units` |

Form tambah/ubah (user, unit, panduan, kampanye, jadwal, template, unggah scan) dibuka di **halaman sendiri**, bukan
panel samping. Tombol di tabel mengarah ke halaman tersebut, dan setelah disimpan kembali ke halaman asalnya.

Field wajib bertanda `*` merah; kalau kosong, pesannya muncul di bawah field itu. Dropdown dengan lebih dari 8 pilihan bisa dicari.

## 6. Alat PM (`tools/pm-check/jejak-pm.ps1`)

Skrip PowerShell yang **hanya membaca** informasi laptop Windows dan menulis satu file `report-<NAMAKOMPUTER>-<yyyyMMdd-HHmmss>.json`
(waktu WIB/UTC+7, mis. `report-LAPTOP-IT01-20261221-151230.json`). Tidak mengubah
pengaturan, tidak memasang apa pun, tidak memakai jaringan.

**Cara pakai**
1. Di laptop yang dicek: `Jejak-PM.bat` → menu 2 (atau `powershell -ExecutionPolicy Bypass -File .\jejak-pm.ps1 -Mode Check -AssetNumber ACM-IT8024-NBK002`)
2. Opsional: `-RequiredApps "Google Chrome","Microsoft Office"` untuk mengecek aplikasi standar.
3. Jalankan **sebagai administrator** supaya BitLocker dan sebagian data baterai terbaca.
4. Di Jejak: **Maintenance → buka PM aset → kartu "Pengecekan otomatis" → unggah file `report-….json` tadi.**

**Item yang terisi otomatis** (nomor = kolom "Nomor item di hasil alat" pada template checklist):
3 akses admin, 6 kesehatan disk, 7 RAM dan disk, 8 baterai, 11 update Windows, 12 aplikasi standar (kalau daftar
diberikan), 13 antivirus, 16 firewall (termasuk firewall antivirus pihak ketiga seperti Kaspersky),
17 BitLocker, 18 daftar akun admin lokal, 19 kunci layar otomatis, 22 domain dan Group Policy.

Yang tidak bisa dibaca skrip ditandai **cek manual**, tidak pernah diisi "baik" secara asal. Item fisik (kebersihan,
kondisi casing, kabel, dsb.) tetap diperiksa teknisi.

**Paket 1 folder (`tools/pm-check/`)**: salin foldernya ke flashdisk. Isinya hanya `Jejak-PM.bat` (menu: 1 cek laptop lalu langsung upload, 2 cek saja, minta admin sendiri;
3 upload dengan rencana + Y/N, buat aset baru, mulai PM) dan `jejak-pm.ps1`. Unit aset baru diatur di baris atas file .bat. Petunjuk singkat ada di `BACA-SAYA.txt`.

**Unggah banyak hasil sekaligus (`tools/pm-check/jejak-pm.ps1` (menu 3))**
Kumpulkan file hasil dari banyak laptop di satu folder, lalu dari laptop yang ada internetnya:
`Jejak-PM.bat` → menu 3 (rencana ditampilkan dulu, lalu konfirmasi Y/N). Skrip mencocokkan tiap file ke aset (nomor aset, lalu hostname, lalu serial BIOS) dan ke
jadwal PM aset itu yang belum selesai, lalu mengunggahnya. PM yang belum dimulai dilewati, kecuali pakai `-StartPm`.
Kalau satu aset punya beberapa file, hanya yang terbaru yang diunggah. File yang berhasil dipindah ke subfolder
`terkirim`, dan semua hasil dicatat di `upload-log-<waktu>.csv`. Akun butuh akses ubah PM.
Tambah `-CreateAssets -Unit <kode unit>` untuk membuat aset yang belum ada di Jejak dari file yang punya nomor aset
(pm-check dengan `-AssetNumber`): deskripsi = model, nomor seri = serial BIOS, nama perangkat = hostname.

**Batasan jujur**
- Hanya Windows. Belum ada versi macOS/Linux.
- Belum diuji pada laptop dengan Kaspersky atau tanpa hak admin.
- Skrip belum ditandatangani digital. Antivirus ketat bisa menandainya. Untuk dipakai luas, tanda tangani dengan
  sertifikat code-signing atau jalankan lewat kebijakan yang diizinkan IT.
- Kalau `-AssetNumber` dikosongkan, Jejak mencocokkan lewat serial BIOS atau hostname.

## 7. Yang dijamin dan yang tidak

**Dijamin**
- Riwayat kejadian tidak bisa diubah atau dihapus (dijaga database, bukan hanya aplikasi).
- Data antar unit terpisah di level database (Row Level Security).
- Menonaktifkan user atau mengubah role berlaku seketika.
- Lima kali salah password dari satu alamat internet menahan login akun itu dari alamat tersebut 15 menit. Sesi yang sudah masuk tidak terputus.
- Mengganti atau mengatur ulang password mengeluarkan semua perangkat lain. Tombol keluar hanya mengakhiri sesi di perangkat itu.
- Password baru minimal 10 karakter dan tidak boleh kata yang mudah ditebak atau memuat nama pemiliknya. Password yang sudah dipakai tetap berlaku.
- Pengelola pengguna tidak bisa mengubah akun atau memberi role yang aksesnya lebih tinggi dari role-nya sendiri.
- File disimpan di S3 dan diunduh lewat tautan sementara.

**Belum ada**
- Tanda tangan di layar sentuh (sekarang tanda tangan basah di kertas lalu unggah scan).
- Mode offline. Aplikasi butuh jaringan.
- Layar khusus HP. Tampilan HP berupa tata letak responsif; tabel belum berubah menjadi kartu.
- Tanggal garansi aset (dan pengingat garansi habis).
- Catatan teknisi bebas pada laporan PM.
- Undangan kalender `.ics`, batas percobaan login per IP, skrip reset admin darurat.
- Upload gambar/video pada panduan, ekspor panduan untuk AI.

## 8. Pertanyaan yang sering muncul

**Kenapa nomor dokumen tidak berurutan global?** Urutannya per unit, per jenis, per bulan.

**Bisa menghapus kejadian yang salah catat?** Tidak. Buat kejadian **Koreksi**; riwayat lama tetap ada.

**Arsip BAST lama dari sebelum Jejak?** Unggah di Dokumen → upload arsip dengan nama file
`NOMORASET_JENIS_YYYY-MM-DD.pdf`. Arsip tidak bisa "dicetak ulang"; scan kertasnya adalah dokumen asli.

**Aset punya tahun pembuatan kosong?** Masuk kelompok "belum diisi" di Laporan umur aset.

**Siapa yang bisa mengubah template checklist?** Hanya akun dengan akses semua unit.

**Tulisan "Created with SatuInti"?** Tertera di halaman login, footer setiap halaman, footer PDF, dan alat PM.

**Lupa password?** Admin membuka Users → pilih user → **Atur ulang password** (ini juga membuka akun yang terkunci). Kalau satu-satunya admin yang lupa, belum ada skrip reset darurat.

## 9. Demo singkat (10 menit)

1. Login → Beranda: tunjukkan KPI dan "perlu ditindaklanjuti".
2. Data aset → buka satu aset → tab Riwayat dan Dokumen → **Cetak label QR**.
3. Catat perubahan → serah terima → lihat nomor dokumen otomatis → Dokumen → **Cetak** PDF.
4. Maintenance → buka satu PM → isi checklist, tunjukkan panduan di samping → unggah `report.json` dari alat PM.
5. Selesaikan PM → **Lihat laporan PDF**.
6. Audit fisik → scan satu label.
7. Laporan → kepatuhan PM dan umur aset → ekspor Excel.
