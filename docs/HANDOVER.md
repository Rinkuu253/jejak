# Jejak — Handover & Transfer Knowledge

> Untuk developer (atau coding agent) yang melanjutkan proyek ini.  
> Status per **8 November 2026**. Untuk perintah dasar (deploy, layout folder), lihat juga `README.md`.
> Untuk pengetahuan produk (alur kerja, istilah, demo, batasan), baca `docs/PRODUCT.md`.

---

## 1. Ringkasan

**Jejak** ("Riwayat aset IT") adalah aplikasi internal untuk mencatat aset IT per unit (PT): siapa yang memakai
perangkat, di mana, dan apa saja yang pernah terjadi padanya. Fitur utamanya **preventive maintenance (PM)**.

| | |
|---|---|
| Frontend | Next.js 15 (App Router, SSR, server actions), React 19, Tailwind v4 |
| Backend | Bun + ElysiaJS 1.3, Drizzle ORM 0.44, postgres.js |
| Database | PostgreSQL 16+ (eksternal), extension `citext`, **Row Level Security** |
| File & Dokumen | AWS S3 (atau S3-compatible), unduh lewat signed URL, PDF generator murni (`pdf-lib` + `qrcode`) |
| Deploy | Coolify, Docker Compose build pack, `docker-compose.yml` |
| Repo | `https://git.matnest.my.id/Freelancing/Asset-Management.git`, branch `main` |
| Domain | `https://asset-mgmt.satuinti.my.id` (hanya service `web` yang publik) |
| Desain | Artefak Claude `cd5d4f04-814e-4b65-a010-f03dd69cbbef` ("Jejak — App Design"): 22 layar + Brand |
| Skema | ERD "Jejak — ERD database" (diberikan pemilik proyek). File `aset-it-schema.sql` asli **tidak pernah diterima**; SQL di repo diturunkan dari ERD. |

---

## 2. Arsitektur

```
Browser ──HTTPS──▶ web (Next.js, :3000, publik)
                     │  server components + server actions
                     │  cookie httpOnly "asetit_session" (JWT)
                     ▼  Authorization: Bearer <JWT>
                   api (Elysia, :3001, hanya jaringan internal Docker)
                     │  setiap request = 1 transaksi dengan SET LOCAL app.unit_id/app.all_units/app.user_id
                     ▼
                   PostgreSQL (login aset_app, tanpa BYPASSRLS)      S3 (file & cache PDF)
```

- **Browser tidak pernah memanggil API langsung.** Semua lewat server Next (server component / server action /
  route handler `app/api/*`). Karena itu API tidak butuh CORS dan tidak punya port publik.
- **Unduhan file & scan** lewat `web /api/files/[id]`: Next minta signed URL ke API (`/attachments/:id/url`, dicek RLS +
  permission), lalu redirect ke S3.
- **Cetak Dokumen & Laporan PDF** lewat `web /api/documents/[id]/pdf` dan `/api/maintenance/[id]/pdf`: di-stream langsung
  oleh API (lengkap dengan QR code dan logo ubin Jejak), sekaligus di-cache ke S3 dan dicatat di `documents.generated_key`.
- **Excel export/template** lewat `web /api/assets/export|template` yang mem-proxy stream dari API.

### 2.1 Layer API (clean architecture) — `apps/api/src`

| Folder | Isi | Aturan |
|---|---|---|
| `domain/` | Nilai CHECK (`values.ts`), transisi state aset (`asset.ts`: `applyEvent`, `diffSnapshots`, `describeEvent`), permission & menu default, dokumen default, kolom impor Excel, checklist PM default + parser `report.json` | Murni, tanpa I/O |
| `application/` | Use case (`auth`, `record-event`, `master-data`, `asset-import`, `documents`, `maintenance`) + `ports.ts` (interface repo, tipe data) | Hanya bicara ke port; transaksi lewat `UnitOfWork` |
| `infrastructure/` | `db/` (schema Drizzle, client, bootstrap, demo data, error mapping), `repositories/` (implementasi port), `excel/`, `pdf/` (generator Berita Acara & PM Report via `pdf-lib` + `qrcode`), `storage/s3.ts`, `security/` | Satu-satunya tempat SQL & rendering biner |
| `interface/http/` | Route Elysia (`routes.ts`, `master-routes.ts`, `document-routes.ts`, `pm-routes.ts`), `auth-plugin`, `error-plugin` | Tipis: validasi bentuk body, panggil use case |

**Unit of Work:** `infrastructure/repositories/index.ts` → `unitOfWork(session, r => …)` membuka transaksi,
menjalankan `set_config(..., true)` (setara `SET LOCAL`, aman untuk connection pool), lalu memberi semua repo yang
terikat ke transaksi itu. **Semua query aplikasi harus lewat sini**, kecuali login/session (lihat §4).

### 2.2 Layer Web — `apps/web/src`

| Folder | Isi |
|---|---|
| `components/elements/` | Atom: `Button`, `Input`/`Select`/`Textarea`/`Checkbox`, `Chip`, `Card`, `Avatar`, `Icon` (termasuk icon navigasi, cetak, pengaturan, edit, hapus, reorder), `Logo` (4 ubin bata) |
| `components/blocks/` | Molekul: `FormField`, `KpiCard`, `Pagination`, `SubmitButton` (ripple saat pending), `EmptyState`, `ErrorState`, `Skeleton`, `Splash`, `BrandLockup`, … |
| `components/sections/` | Organisme per area: tabel, form, checklist PM, hero login (puzzle ubin), tabel template PM (`TemplateItemsTable`), form template & item drawer |
| `components/layouts/` | `AppShell` (sidebar tetap, topbar, footer kredit). `Drawer` sudah dihapus |
| `screens/` | Satu file per halaman; mengambil data (server) dan menyusun sections (`PmTemplatesScreen`, `DocumentsScreen`, `MaintenanceScreen`, dll.) |
| `app/` | Route Next yang tipis → screen |
| `actions/` | Server actions (memanggil API: `auth`, `record-event`, `master`, `documents`, `maintenance`) |
| `lib/` | `api.ts` (fetch + tipe respons), `labels.ts`, `format.ts`, `cookies.ts`, `use-form-action.ts`, `download.ts` |

Token desain ada di `styles/tokens.css` (disalin dari design system) dan dipetakan ke utility Tailwind di
`app/globals.css` (`bg-card`, `text-ink-muted`, `border-line-control`, …).

---

## 3. Database

### 3.1 Migrasi

- `drizzle/0000_jejak_tables.sql`: tabel, CHECK, FK, index. Digenerate dari `infrastructure/db/schema.ts` lalu
  ditambah `CREATE EXTENSION citext` di baris pertama.
- `drizzle/0001_rls_functions.sql`: **ditulis tangan**. Berisi RLS, fungsi, trigger dan view.
- Migrasi jalan otomatis saat API start (`bootstrap()`), memakai login `DATABASE_URL`.
- **Tambah tabel/kolom:** edit `schema.ts` → `cd apps/api && bunx drizzle-kit generate`.
  **Fungsi/trigger/policy:** `bunx drizzle-kit generate --custom --name <nama>` lalu tulis SQL-nya.
  Pisahkan setiap statement dengan `--> statement-breakpoint`.
- **Tabel baru yang punya `unit_id` wajib** diberi `ENABLE ROW LEVEL SECURITY` + policy `unit_isolation` (lihat 0001).

### 3.2 Dua login database

| Login | Dari | Dipakai untuk |
|---|---|---|
| Owner | `DATABASE_URL` | Migrasi, seed, membuat/mengubah role `aset_app`. Butuh hak `CREATEROLE` (superuser bawaan Coolify cukup). |
| `aset_app` | Dibuat oleh bootstrap | **Semua request API.** `NOBYPASSRLS`. Password = `APP_DB_PASSWORD` atau, kalau kosong, HMAC-SHA256 dari `DATABASE_URL` (`config/env.ts`). Di-`ALTER` ulang setiap start. |

Koneksi ke database (`infrastructure/db/ssl.ts`): Supabase selalu lewat TLS dan sertifikatnya dicek terhadap CA Supabase yang disimpan di kode
(berlaku sampai 26 April 2031, ganti sebelum itu). Server lain di luar mesin juga lewat TLS, kecuali `DATABASE_URL` punya `?sslmode=...` sendiri.
Kalau pengecekan gagal, build API berhenti dan versi lama tetap jalan.

Bootstrap juga mencabut `UPDATE/DELETE/TRUNCATE` pada `asset_events` dan `kb_versions` dari `aset_app`, kecuali
`UPDATE (doc_status)` pada `asset_events`.

### 3.3 Row Level Security

Policy `unit_isolation` di 15 tabel ber-`unit_id`:
`USING / WITH CHECK (app_all_units() OR unit_id = app_unit_id())`.

- Tanpa setting = 0 baris (aman by default).
- Role "Semua unit" → `app.all_units = true`; filter per unit di topbar dilakukan query aplikasi.
- Tabel tanpa `unit_id` (units, roles, menus, document_types/rules, pm_checklist_*, kb_articles/versions/media/links,
  kb_chunks) **tidak** di-RLS. Pembatasannya di aplikasi (`mustAllUnits` untuk perubahan konfigurasi global).
- View `kb_corpus` memakai `security_invoker = true` agar RLS `pm_findings` tetap berlaku.

### 3.4 Fungsi SQL (di `0001`)

| Fungsi | Catatan |
|---|---|
| `find_login(login)`, `login_begin(account, ip)`, `login_succeeded(user, ip)`, `find_session(user, versi, jti)`, `revoke_token(jti, exp)` | `SECURITY DEFINER`, dipakai sebelum unit diketahui. Batas login dan sesi, lihat bagian 4. |
| `next_doc_number(unit, prefix, date)` | `BAST/ACM/2026/11/0001`, urut per unit + prefix + bulan (`document_sequences`). |
| `asset_assign(asset, employee, by, note, unit, changes, occurred_at, ticket, doc_status)` | Jalur utama ganti PIC (handover/return). Penerimanya `employees.id` (kosong = kembali ke stok). Unit aset tetap kecuali `unit` diisi. |
| `import_asset_master(by)` | Pindahkan `asset_master_import` → `assets` (insert/update/skip), lalu kosongkan staging. |
| `pm_generate(campaign, per_day)` | Sebar jadwal ke Senin–Jumat, skip `holidays`. **Mendukung pemilihan template checklist otomatis**: memprioritaskan template dengan `asset_group = r.asset_group`, lalu fallback ke template dengan `asset_group IS NULL`. |
| `pm_reschedule(schedule, new_at, requested_by, reason, by)` | Cek window, akhir pekan/libur, batas revisi (`'it'` tidak dihitung). Zona waktu **Asia/Jakarta** (hard-coded). |
| `kb_publish(article, payload, change_note, by)` | Versi baru panduan, append-only. |
| Trigger `asset_events_append_only`, `kb_versions_append_only` | Riwayat tidak bisa diubah/dihapus (kecuali `doc_status`). |
| Trigger `complete_document_on_scan` | Insert `attachments` kind `signed_scan` + `document_id` → dokumen & event jadi `complete`. |

Fungsi baru wajib diberi `SET search_path = public, pg_temp` (migrasi `0012` memasangnya di fungsi lama). Kecuali `app_unit_id`, `app_all_units`,
`app_user_id`: ketiganya dipanggil RLS untuk setiap baris dan tidak membaca tabel.

---

## 4. Auth & hak akses

- Login: server action `loginAction` → `POST /auth/login` → JWT (`sub` = userId, `sv` = versi sesi, `jti` = ID sesi) disimpan di cookie httpOnly
  `asetit_session` (domain dari `COOKIE_DOMAIN`). "Ingat saya" = 30 hari, selain itu session cookie.
- Setiap request API: `auth-plugin` → `find_session(userId, sv, jti)` membaca ulang user, role, permission, status aktif, dan
  apakah sesinya masih berlaku. **Nonaktifkan user / ubah role berlaku seketika**; tidak ada cache.
- Batas login (migrasi `0010`, tabel `login_throttle`, fungsi `login_begin`): per 15 menit 5x salah per akun + alamat IP, 50x per akun,
  50x per IP. Dihitung sebelum password dicek. Sesi yang sudah masuk tidak ikut terputus. IP pengguna web diteruskan server web lewat
  header yang dibuktikan dengan `WEB_PROXY_SECRET` (isi sama di project web dan API). Tanpa rahasia itu IP tidak dipakai dan batasnya per akun saja.
- Ganti / atur ulang password menaikkan `users.session_version`, jadi semua token lama mati. Keluar mencatat `jti` di `revoked_tokens`.
- Password baru (`domain/password.ts`): minimal 10 karakter, bukan kata umum + angka, tidak memuat username, email, atau nama pemilik. Password lama tetap berlaku.
- File unggahan dikenali dari isinya (`domain/upload.ts`), bukan dari nama atau tipe yang dikirim browser. Tipe dan ekstensi hasil pengecekan itulah yang disimpan.
- File Excel impor diperiksa dulu (`infrastructure/excel/zip-guard.ts`): isi setelah dibuka maksimal 40 MB, 50.000 baris, 1,6 juta tag. File 5.000 baris penuh masih muat.
- Header web di `apps/web/next.config.ts` (CSP, larangan bingkai, izin kamera). Kalau nanti memuat skrip, font, atau koneksi dari alamat lain, tambahkan di CSP-nya.
- Error tak terduga: pengguna mendapat pesan umum + kode, rinciannya di log API (`[api] <kode> ...`) tanpa nilai parameter query.
- **Permission** = string `menu.action`. Menu (`domain/permissions.ts → MENUS`, disimpan di tabel `menus`):
  `home, assets, record, pm, bitlocker, network, email, licenses, docs, report, employees, users, roles, units, models, kb`. Aksi: `view, create, update, delete, export`.
  Disimpan sebagai satu baris `role_permissions` per menu (kolom `can_*`).
- Role bawaan (`is_system`, tidak bisa dihapus): **Admin IT** (semua, semua unit), **Teknisi**, **Viewer**.
- Pengaman di `application/master-data.ts`: tidak bisa menonaktifkan/menghapus/mengganti role atau unit akun
  sendiri; role sendiri harus tetap punya `roles.view/update` dan semua unit; tidak bisa mengubah akun atau memberi
  role yang aksesnya melebihi role sendiri (`withinRights`); kode unit terkunci setelah dipakai aset; unit sendiri tidak bisa dinonaktifkan.

---

## 5. Fitur yang sudah jadi

| Area | Route web | Catatan |
|---|---|---|
| Login | `/login` | Hero puzzle ubin (`LoginHero`), ripple saat sukses, guncang saat gagal, easter egg |
| Beranda | `/` | KPI, aktivitas, status, "perlu ditindaklanjuti", per departemen |
| Data aset | `/assets` | Filter status/jenis/departemen/lokasi, pagination, unduh Excel |
| Tambah aset | `/assets/new` | Satu aset lewat form. `POST /assets` (`createAsset` di `application/asset-import.ts`) memakai jalur staging + `import_asset_master` yang sama dengan Excel, tapi menolak nomor yang sudah ada. Pemakai/lokasi/kondisi awal dicatat seperti impor. Pilihan form dari `GET /assets/options` |
| Ubah data aset | `/assets/[number]/edit` | Data master saja (`PATCH /assets/:number`, `updateAsset`), lewat staging yang sama; kolom kosong mengosongkan nilainya. Nomor dan unit tetap. Pemakai/lokasi/kondisi tetap lewat Catat perubahan. Impor Excel berikutnya menimpa |
| Impor Excel | `/assets/import` | Template, **Periksa file** (dry-run = transaksi di-rollback), lalu impor. Kolom ungu (pemakai/lokasi/kondisi) hanya untuk aset baru |
| Detail aset | `/assets/[number]` | Tab Riwayat, Spesifikasi, Audit, Maintenance, Dokumen, Info sistem. Tombol Cetak PDF langsung dari tab Dokumen |
| Catat perubahan | `/record?asset=…` | Serah terima, pengembalian, pindah, perbaikan (+ pinjaman pengganti), upgrade, hilang, dihapuskan, koreksi. Nomor dokumen berikutnya ditampilkan |
| Dokumen | `/documents` | Menunggu tanda tangan, semua dokumen (versi scan), upload arsip lama (`NOMORASET_JENIS_YYYY-MM-DD.pdf`), aturan wajib. Tombol **Cetak** aktif untuk download PDF resmi |
| Maintenance | `/maintenance` | Kampanye (`/maintenance/campaigns/new`), KPI, filter, **Atur jadwal** (`/maintenance/[id]/jadwal`), tombol akses ke **Template checklist** |
| Pengerjaan PM | `/maintenance/[id]` | Mulai, checklist, `report.json`, panduan + feedback, temuan, foto, konfirmasi, selesai. Tombol **Lihat laporan PDF** aktif setelah selesai |
| Template Checklist PM | `/maintenance/templates` | **(Baru)** CRUD template per kelompok aset (`asset_group`), salin/kloning checklist antar template, CRUD item pemeriksaan, pemetaan `autoKey` toolkit, dan reorder urutan pemeriksaan |
| Generasi PDF Dokumen | `/api/documents/[id]/pdf`, `/api/maintenance/[id]/pdf` | **(Baru)** Render PDF biner murni (`pdf-lib` + `qrcode`): Berita Acara (BAST/BAP/BAK/BAH/DOC) & Laporan PM, logo ubin Jejak, verifikasi QR code, klausul legal, dan 3 kolom tanda tangan |
| Akun saya | `/account` | Profil + ganti password |
| Master data | `/users`, `/roles`, `/units` | CRUD; tambah/ubah user dan unit di halaman sendiri (`/users/new`, `/users/[id]`, `/units/new`, `/units/[id]`) |

---

## 6. Apa yang Baru Saja Dikerjakan (7 November 2026)

### 6.1 Backlog #1: Generasi PDF Berita Acara & Laporan PM (Selesai)
1. **Engine Generator PDF Tanpa Headless Browser:**
   - Menambahkan dependensi `pdf-lib` dan `qrcode` di `apps/api`. Berjalan sangat cepat di Bun dan aman di dalam container Docker tanpa memerlukan Chromium/Puppeteer.
   - Modul [`apps/api/src/infrastructure/pdf/`](file:///D:/Projects/Self%20Project/Asset%20Manager/apps/api/src/infrastructure/pdf/):
     - `layout.ts`: alat gambar bersama. Ukuran mengikuti papan desain (794×1123 px = A4, 1 px = 0,75 pt). Isinya: kelas `Sheet` (kursor halaman, pindah halaman otomatis), `table` (border, baris grup, header berulang, kolom mono tidak di-wrap), `kvGrid`, `signBox`, `checkBox`, `drawHeader` (kop unit + judul tengah + QR), `drawRunningHeader` (kop halaman lanjutan), `drawFooter`, serta `sanitize`/`winAnsi` dan format tanggal Asia/Jakarta.
     - `berita-acara.ts`: mengikuti papan `PdfBAST`. Satu template untuk BAST, BAP, BAK dan BAH; judul, kalimat pembuka, ketentuan dan peran pihak diatur per jenis di `VARIANTS`. NIK dan jabatan dibiarkan garis kosong untuk diisi tangan, karena datanya tidak ada di aplikasi.
     - `pm-report.ts`: mengikuti papan `PdfPM1` (A. data aset dan jadwal, B. checklist) dan `PdfPM2` (C. temuan, D. foto, E. ringkasan, F. konfirmasi). Data dirakit oleh `pmReportData()` di `application/maintenance.ts`, termasuk foto yang dibaca dari S3 lewat `FileStorage.get` (maksimal 6 foto; JPG/PNG).
2. **Integrasi Storage & API:**
   - Hasil render PDF di-cache ke storage S3 dan key-nya disimpan ke `documents.generated_key`.
   - Endpoint API: `GET /documents/:id/pdf` dan `GET /pm/schedules/:id/pdf`.
3. **Integrasi Frontend Next.js:**
   - Route handler proxy streaming di `apps/web/src/app/api/documents/[id]/pdf/route.ts` dan `apps/web/src/app/api/maintenance/[id]/pdf/route.ts`.
   - Mengaktifkan tombol **Cetak** pada tabel dokumen (`DocumentTables.tsx`) dan tab detail aset (`AssetTabs.tsx`).
   - Mengaktifkan tombol **Lihat laporan PDF** pada halaman selesai PM (`MaintenanceDetailScreen.tsx`).

### 6.2 Backlog #2: Editor Template Checklist PM (Selesai)
1. **Database & Query Repository:**
   - Memanfaatkan tabel `pm_checklist_templates` dan `pm_checklist_items` yang sudah ada di skema Drizzle.
   - Implementasi method di `pm.repository.ts`:
     - `templates()`: Mendapatkan seluruh template dan agregasi jumlah item aktif.
     - `template(id)`: Mengambil satu template beserta daftar item terurut (`sortOrder`).
     - `createTemplate()`: Membuat template baru untuk `asset_group` tertentu atau umum, dengan opsi duplikasi otomatis item dari template sumber (`copyFromId`).
     - `updateTemplate()` & `deleteTemplate()`: Pembaruan metadata template dan proteksi penghapusan (template yang sudah terikat pada jadwal maintenance diubah statusnya menjadi nonaktif/diarsipkan, tidak di-hard delete).
     - `addItem()`, `updateItem()`, `deleteItem()`, `reorderItems()`: CRUD item pemeriksaan, pengaturan tipe cek (Manual vs Otomatis toolkit), mapping `autoKey`, dan pembaruan urutan.
     - `assetGroups()`: Mengambil daftar kelompok aset unik dari inventaris aset aktif (`assets.asset_group`).
2. **Use Case & Endpoint Elysia:**
   - Ditambahkan ke `application/maintenance.ts` dengan pengaman `mustAllUnits(session)`.
   - Route HTTP di `interface/http/pm-routes.ts`: `GET/POST/PATCH/DELETE /templates`, `POST/PATCH/DELETE /templates/:id/items`, `POST /templates/:id/reorder`.
3. **Halaman & Komponen Frontend (`apps/web`):**
   - Halaman baru `/maintenance/templates` (`PmTemplatesScreen.tsx`).
   - Sidebar pemilih template (template bawaan umum vs template per kelompok aset).
   - Panel detail template dengan tabel item checklist terkelompok (`TemplateItemsTable.tsx`) dilengkapi tombol geser urutan (*Move Up/Down*), edit item, dan hapus item.
   - Drawer `TemplateForm.tsx` untuk buat/ubah template dan opsi kloning.
   - Drawer `TemplateItemForm.tsx` untuk tambah/ubah item pemeriksaan, kategori, tipe pemeriksaan, dan auto key.
   - Tautan **"Template checklist"** di header halaman `/maintenance`.

### 6.3 Verifikasi #1 dan #2 (7 November 2026)

PDF dan halaman diperiksa dengan render nyata lewat Edge headless (pdf.js untuk PDF, `puppeteer-core` untuk halaman
dengan cookie login). Yang diperbaiki:

- **Cetak PDF error 500** kalau teks berisi karakter di luar WinAnsi (mis. "→", "✓", emoji). Font standar Helvetica
  hanya mengenal WinAnsi; sekarang semua input PDF disaring `sanitize()`/`winAnsi()` di `infrastructure/pdf/layout.ts`.
- **Nilai karangan di dokumen resmi:** kondisi kosong tercetak "Baik", kelengkapan kosong "Charger, Tas, Aksesoris
  standar", teknisi kosong "Teknisi IT". Sekarang tercetak "—".
- **Kode mentah:** kondisi (`good`, `fair`) dan kunci spesifikasi (`machine_device_name: …`) diganti label Indonesia;
  tanggal ditulis "7 November 2026".
- **Laporan PM tanpa dokumen bernomor** sebelumnya mencetak nomor buatan `PM-ACM-ACM-…`. Sekarang "—", QR berisi nomor
  aset, dan footer tidak lagi mengaku "Dokumen sah". Laporan PM yang belum selesai diberi judul "(draf)".
- **Arsip lama tidak bisa "dicetak ulang"** (API menolak, tombol disembunyikan): scan kertasnya adalah dokumen asli.
- **Halaman `/maintenance/templates` crash** ("Data gagal dimuat"): fungsi `editItemHref` dikirim dari server component
  ke client component. Sekarang berupa pola string `__ITEM__`.
- Class `btn-secondary`/`btn-ghost` tidak ada di proyek, jadi tombolnya tampil polos. Diganti `buttonClass()`.
  Catatan: `cn()` hanya menyambung string (bukan tailwind-merge); untuk menimpa warna varian pakai penanda `!`.
- "Lihat laporan PDF" aktif juga saat PM dikerjakan (sesuai desain PMDetail), dengan PDF berlabel draf.

**PDF vs desain (diperbarui 7 November 2026):** papan `PdfBAST`, `PdfPM1` dan `PdfPM2` sudah dibaca dan generator PDF
ditulis ulang mengikutinya. Hasil render dicek per halaman (pdf.js + @napi-rs/canvas, karena Edge headless di mesin ini
sedang tidak bisa dijalankan puppeteer). Perbedaan yang disengaja dari desain:
- Font memakai Helvetica/Courier bawaan PDF, bukan IBM Plex (tidak perlu embed font).
- Tanda tangan tidak digambar: aplikasi hanya menyimpan nama dan waktu konfirmasi, jadi kotaknya dibiarkan untuk TTD basah.
- Pilihan "Hasil akhir" memakai tiga kondisi yang ada di aplikasi (Baik / Cukup, ada catatan / Buruk, perlu tindakan),
  dan baris "Catatan teknisi" tidak ada karena belum ada field-nya.
- Laporan PM tanpa dokumen bernomor mencetak "Tanpa nomor dokumen", dan PM yang belum selesai diberi tanda draf.

Editor template checklist memang tidak punya papan desain; tampilannya hanya disamakan dengan design system dan layar lain.

---

### 6.4 Loader Aksi, Penyimpanan S3 (Garage), dan Kartu "Perlu ditindaklanjuti"

1. **Loader setelah aksi (bukan saat memuat halaman):**
   - GIF loader ada di `apps/web/public/loader/` (`jejak-loader.gif` untuk tema terang, `jejak-loader-dark.gif` untuk gelap).
   - Komponen [`ActionLoader.tsx`](apps/web/src/components/blocks/ActionLoader.tsx): `LoaderMark`, `LoaderPreload` (gambar 1px tersembunyi supaya GIF sudah ada di memori), dan `ActionLoader` (overlay tengah, muncul setelah 250 ms).
   - Dipasang di `SubmitButton` (teks tombol menjadi label pemrosesan), `DeleteButton`, `AuditMarkButtons`, `TemplateItemsTable`, `DocumentRulesTable`, dan `PmCards` (upload foto). Splash memakai `LoaderMark`.
   - Skeleton untuk pemuatan halaman tidak diubah.
2. **Penyimpanan file (S3 / Garage):**
   - Upload gagal sekarang dicatat di log API sebagai `[storage] <aksi> <key> failed:` dan pengguna mendapat pesan "Penyimpanan file sedang tidak bisa dipakai. Coba lagi, atau hubungi admin." (HTTP 503). Kelas `StorageError` ada di `application/errors.ts`, dibungkus di `infrastructure/storage/s3.ts`.
   - Produksi memakai Garage di belakang Cloudflare/Traefik. Pengaturan yang terbukti bekerja:
     - `S3_ENDPOINT=https://s3.satuinti.my.id` (HTTP lewat redirect gagal karena SDK tidak mengikuti 302 pada upload).
     - `S3_REGION=garage`, `S3_FORCE_PATH_STYLE=true`.
     - Kunci API harus diberi izin baca/tulis pada bucket: `garage bucket allow --read --write --owner <bucket> --key <kunci>`. Tanpa ini Garage membalas `AccessDenied: No such key`.
   - Kunci yang sempat tampil di chat sudah dicabut dan diganti. Jangan menyalin kunci ke chat atau dokumen.
3. **Laporan PM:** tabel "Aset tertua" di `ReportsScreen.tsx` tidak lagi memecah nomor aset dan umur menjadi dua baris.
4. **Kartu "Perlu ditindaklanjuti" (beranda):** ditambah dua baris dari data PM:
   - "PM terlambat" (jadwal berstatus `overdue`), menuju `/maintenance?tab=overdue`.
   - "PM jatuh tempo 30 hari ke depan" (jadwal `planned`/`agreed` dengan tanggal jatuh tempo dalam 30 hari), menuju `/maintenance?tab=planned`.
   - Field baru di `DashboardSummary` (`pmOverdue`, `pmDueIn30Days`), dihitung di `dashboard.repository.ts`.
   - Baris "Garansi habis" belum ada: skema aset belum punya kolom tanggal garansi. Perlu migrasi, template impor, dan form aset.
5. **Build artifact:** `apps/web/tsconfig.tsbuildinfo` tidak lagi dilacak git; pola `*.tsbuildinfo` ada di `.gitignore`.

### 6.5 Scan QR Beranda dan tampilan HP

1. **Scan QR di beranda:** tombol "Scan QR" sekarang aktif, memakai `QrScanner` yang sama dengan topbar.
2. **Ikon aplikasi:** `app/manifest.ts` dan `public/icons/` (192, 512, maskable), plus `app/apple-icon.png`. Aplikasi bisa ditambahkan ke layar utama HP. Lihat §6.7e untuk pemasangan dan versi baru.
3. **Tata letak HP (di bawah 768 px):** menu samping menjadi baris menu yang bisa digeser di atas, padding halaman 16 px, nama di topbar disembunyikan, kolom cari di beranda melebar penuh.
4. **Belum ada:** tanda tangan di layar sentuh (perlu kolom dan penyimpanan baru), layar HP khusus (`Mobile*` dari desain tidak ada di folder proyek), dan tabel yang berubah menjadi kartu di HP.
5. **Belum diuji:** halaman yang butuh login di HP. Periksa setelah deploy.

### 6.6 Form pindah dari drawer ke halaman (commit 247c901)

- Semua form tambah/ubah sekarang halaman sendiri: `/users/new|[id]`, `/units/new|[id]`, `/knowledge/new|[id]`,
  `/maintenance/campaigns/new`, `/maintenance/[id]/jadwal`, `/documents/[id]/scan`,
  `/maintenance/templates/new|[id]/edit|[id]/items/new|[id]/items/[itemId]`.
- Pola: `app/(app)/.../page.tsx` tipis → `screens/*Screen.tsx` (ambil data) → `components/sections/*Form.tsx`.
  Field dikelompokkan dengan `components/blocks/FormSection.tsx`, satu kolom.
- Komponen `Drawer` dihapus. Bagian lama di dokumen ini yang menyebut "drawer" (mis. §7 Prioritas 1) adalah riwayat.
- Ditambah `GET /documents/:id` untuk halaman unggah scan.
- Sidebar dibuat tetap (tidak ikut scroll) di commit 3f28d37.

### 6.7 Alat PM (`tools/pm-check/jejak-pm.ps1`)

- Skrip PowerShell baca-saja untuk laptop Windows; menulis `report-<COMPUTERNAME>-<yyyyMMdd-HHmmss WIB>.json` (default; `-OutFile` untuk nama lain) yang diterima `parseDeviceReport`
  (`domain/maintenance.ts`). Item terisi: 3, 6, 7, 8, 11, 12 (hanya dengan `-RequiredApps`), 13, 16, 17, 18, 19, 22.
  Yang gagal dibaca ditandai `check`, bukan `ok`.
- `device` di laporan (teks datar, maks 200 karakter per nilai) juga memuat isi referensi sysinfo Mat: domain/Entra ID, TPM,
  BitLocker per drive (status, ID, dan recovery key di `bitlocker_N_recovery_key`; keputusan Mat 21 Des 2026. File laporannya berisi rahasia sampai diunggah; setelah itu key di file `terkirim` ditimpa `XXXXXX`, lihat §6.7a), lisensi Windows/Office
  (5 karakter terakhir, dicocokkan ke `licenses.csv` opsional yang di-.gitignore), Office C2R, NIC fisik (MAC asli, mode, IP),
  baterai dari `powercfg /batteryreport` (health, cycle). Kueri lisensi dan baterai jalan paralel (runspace).
- Kartu "Pengecekan otomatis" di `MaintenanceDetailScreen.tsx` memakai hasil ini.
- **Belum diuji:** laptop dengan Kaspersky, tanpa hak admin, dan skrip tanpa tanda tangan digital di lingkungan antivirus ketat.
  Belum ada code-signing; `Jejak-PM.bat` menjalankan `Unblock-File` di foldernya supaya peringatan "Unknown Publisher"
  hanya muncul sekali, dan elevasi admin memanggil `powershell.exe` (bukan .bat) supaya tidak muncul dua kali.
- Laptop tanpa nomor aset: upload membuat aset bernomor sementara `<UNIT>-TMP-<serial BIOS>` (`isTemporaryAssetNumber`).
  Hanya nomor `-TMP-` yang boleh diganti, sekali, lewat **Ubah data** (`PATCH /assets/:number` dengan `fields.asset_number`,
  `renumber`). Aset tanpa PM berjalan menerima data perangkat lewat `POST /assets/:number/device-report`
  (`uploadAssetReport`: `device_reports` tanpa `schedule_id`, `device_info`/hostname/serial BIOS diperbarui, checklist tidak).
- Data perangkat di tab Spesifikasi dikelompokkan dan diberi label di `apps/web/src/lib/device-info.ts`; field baru dari skrip
  muncul di "Lainnya" sampai ditambahkan di sana.
- Aturan Mat (21 Des 2026): semua relasi antar-record memakai UUID; nomor aset/dokumen hanya label unik. Migrasi `0004`
  mengganti `assets.parent_asset_number` (FK ke nomor) menjadi `parent_asset_id` (FK ke `assets.id`); nomor induk untuk
  tampilan diambil lewat subquery, dan impor Excel tetap menerima nomor induk lalu menyimpannya sebagai id.
- Paket = `Jejak-PM.bat` + `jejak-pm.ps1` (fungsi `Invoke-PmCheck` dan `Invoke-PmUpload`, menu `-Mode Menu|Check|Upload`).
- Skrip memuat tulisan "Created with SatuInti" dan `generated_by` di `report.json`.

- `jejak-pm.ps1` (upload): unggah massal hasil alat lewat API (`POST /auth/login`, `GET /assets?q=`, `GET /pm/schedules?tab=all`
  per kampanye, `POST /pm/schedules/:id/start` dengan `-StartPm`, `POST /pm/schedules/:id/report`). `-CreateAssets` memanggil
  `GET /assets/:number` lalu `POST /assets` (field `asset_number`, `asset_description`, `serial_number`, `machine_device_name`). Hanya pakai
  `System.Net.Http`, jalan di Windows PowerShell 5.1. Diuji dengan API tiruan, belum dengan API asli.

### 6.7a BitLocker database (`/bitlocker`, migrasi `0005`)

- Saat laporan diunggah, `splitRecoveryKeys` (`domain/bitlocker.ts`) memindahkan recovery key ke tabel `bitlocker_keys`
  (FK `asset_id`). `assets.device_info` dan `device_reports.payload` disimpan tanpa key, jadi API aset dan PM tidak pernah
  memuatnya. Migrasi `0005` memindahkan data lama dengan cara yang sama.
- `GET /bitlocker` mengembalikan daftar tanpa key; `GET /bitlocker/:id/key` mengembalikan satu key. Dua-duanya butuh
  `bitlocker.view`. Migrasi menyalakannya untuk role yang boleh mengubah role (Admin IT); role lain diatur di menu Role.
- RLS mengikuti aset (`asset_visible`), bukan `unit_id`. Key lama tetap disimpan dan ditandai **Key lama** kalau laporan
  terbaru memuat key lain untuk drive yang sama.
- **Enkripsi** (migrasi `0011`, `infrastructure/security/recovery-key.ts`): kolom `recovery_key` berisi AES-256-GCM yang terikat ke `asset_id`,
  dengan kunci turunan `BITLOCKER_SECRET` di env API. `recovery_key_hash` (HMAC) dipakai untuk mengenali key yang sama. Constraint
  `bitlocker_keys_sealed_check` menolak key yang masih terbaca. Bootstrap mengenkripsi key lama sekali jalan.
- **`BITLOCKER_SECRET` wajib disimpan juga di luar server** (password manager). Kalau hilang, semua key di Jejak tidak bisa dibaca;
  satu-satunya jalan adalah menjalankan alat PM lagi di laptop yang masih bisa dibuka. Nilai yang berbeda dari yang dipakai mengenkripsi
  membuat deploy berhenti di bootstrap, jadi versi lama tetap jalan. Belum ada fitur ganti kunci.
- **Catatan pembukaan**: setiap `GET /bitlocker/:id/key` menulis `bitlocker_key_views` di transaksi yang sama (append-only untuk `aset_app`).
  Tampil di tab **Riwayat dibuka** (`GET /bitlocker/views`).
- `POST /bitlocker/known` (izin `pm.update`) menjawab key mana saja yang sudah tersimpan. Alat PM memakainya sebelum menghapus key dari file.

### 6.7b Daftar MAC (`/network`) dan Merek & tipe laptop (`/laptop-models`), migrasi `0006`

- `network_macs`: satu baris per MAC. Baris milik aset memakai `asset_id` (hostname dan unit dibaca dari aset); perangkat yang
  belum jadi aset memakai `unit_id` + `hostname` teks. Selalu salah satu (`network_macs_owner_check`), RLS mengikuti pemiliknya.
- Upload alat PM mengisi baris `source = 'pm'` dari `net_N` (`networkCards` di `domain/network.ts`) dan menyambungkan baris manual
  yang hostname atau MAC-nya cocok di unit yang sama. Baris `pm` hanya bisa diubah catatannya. Kartu yang tidak ada lagi di laporan
  baru tetap disimpan, kecuali MAC acak. MAC yang sama boleh ada di dua aset (dongle USB); tanggal cek terbaru yang berlaku.
- `laptop_models` dipakai bersama semua unit (tanpa RLS); hanya role semua-unit yang bisa mengubahnya. `assets.laptop_model_id`
  diisi trigger `assets_set_laptop_model`: model dari Windows (`device_info.model`) dulu, lalu Merek + Model di data master.
  Model master yang sama dengan hostname diabaikan, karena alat PM mengisi field itu dengan hostname saat membuat aset.
- Yang dianggap laptop: Jenis perangkat berisi laptop/notebook, lalu ada data baterai, lalu grup aset. Kalau salah, isi Jenis perangkat.
- `laptop_model_aliases` menyimpan semua ejaan sebuah tipe, jadi ganti nama dan gabung tidak batal saat laporan berikutnya masuk.
  Gabung tidak bisa dibatalkan.

### 6.7c Karyawan (`/employees`) dan Database email (`/emails`), migrasi `0008`

- `employees` = data induk orang, terpisah dari `users` (akun login). Semua relasi lewat UUID: `assets.employee_id` dan
  `email_accounts.employee_id`. NIK dan nama hanya label. `employees.user_id` terisi kalau orangnya juga punya akun.
- Form aset, serah terima, dan email memakai `EmployeeField` di web dan `resolveEmployee` di API (`application/employees.ts`): orang
  yang dipilih dikirim sebagai `employeeId`; nama yang diketik dicocokkan di unit yang sama. Satu cocok = orang itu, lebih dari
  satu = ditolak dan diminta memilih, tidak ada = didaftarkan. Jadi siapa pun yang boleh mencatat aset atau email bisa mendaftarkan nama baru.
- Dua orang bernama sama di satu unit harus beda departemen atau NIK. Data dobel digabung lewat `POST /employees/:id/merge` (tidak bisa dibatalkan).
- RLS `unit_isolation`, plus policy baca `holds_something_here`: unit tetap melihat nama orang dari unit lain yang memegang asetnya.
- Riwayat (`asset_events`) menyimpan `employee_id` + `pic_name`; catatan sebelum `0008` memakai `pic_user_id`. Nama di Berita Acara
  diambil dari catatan itu, bukan nama terbaru.
- `assets.pic_user_id` dan `pic_name` sudah tidak dibaca atau ditulis. Isinya masih ada untuk jaga-jaga; hapus di migrasi berikutnya.
- `email_accounts`: alamat unik lintas unit (`lower(address)`). Email `personal` wajib punya karyawan, `shared` tidak. Tidak ada kolom password, dan jangan ditambah.
- Izin `email.*` dan `employees.*`: migrasi menyalin hak menu Data aset ke tiap role yang sudah ada.
- Impor Excel: kolom Pemakai menerima nama, username, atau email akun Jejak.

### 6.7d Lisensi (`/licenses`), migrasi `0009`

- `licenses` = satu pembelian (nama, vendor, jumlah, masa berlaku); `license_assignments` = satu kursi yang terpasang, menunjuk tepat satu
  dari aset, karyawan, atau akun email lewat UUID. Tujuannya ditentukan `licenses.target`; `category` turunannya (`email` hanya untuk akun email).
- Pemakai tidak disimpan di kursi aset dan email: diambil dari pemegang aset atau pemilik email saat ini, jadi ikut berubah saat serah terima.
- Terpakai, sisa, dan "perlu ditarik" dihitung dari kursi, tidak disimpan. Memasang melebihi jumlah yang dibeli boleh dan ditampilkan sebagai kelebihan.
- Perlu ditarik: karyawan atau akun email nonaktif, email milik karyawan nonaktif, aset hilang atau dihapuskan. Laptop yang pemegangnya nonaktif
  tidak dihitung, karena softwarenya tetap di laptop itu.
- Unit dan tujuan terkunci, dan lisensi tidak bisa dihapus, selama masih ada kursi terpasang.
- Product key tidak disimpan. Jangan ditambah tanpa enkripsi.
- Izin `licenses.*`: migrasi menyalin hak menu Data aset. RLS kursi mengikuti lisensinya; policy baca `uses_license_here` di `employees`.

### 6.7e Aplikasi terpasang (PWA) dan versi baru

- Jejak bisa dipasang di laptop dan HP dari `app/manifest.ts`. Tombolnya ada di kartu "Aplikasi" di `/account` (`AppCard`, `lib/app-install.ts`).
- **Sengaja tanpa service worker.** Chrome dan Edge tidak lagi mensyaratkannya untuk memasang aplikasi. Tanpa itu tidak ada halaman atau data
  (recovery key, karyawan) yang tersimpan di perangkat, dan tidak ada versi lama yang tersangkut. Kalau nanti ditambah, jangan simpan halaman atau `/api`.
- **Cek versi harian** (`lib/app-update.ts`): 24 jam setelah halaman dibuka, lalu tiap 24 jam, halaman menanyakan `/api/version` dan membandingkannya
  dengan `NEXT_PUBLIC_APP_VERSION` (commit di Vercel, waktu build di tempat lain; diisi `next.config.ts`). Kalau beda, `AppUpdate` menampilkan
  pemberitahuan dengan tombol Perbarui dan Nanti. Perbarui menampilkan loader minimal 15 detik (permintaan Mat), lalu konfirmasi di halaman yang baru. Halaman tidak pernah dimuat ulang sendiri oleh pengecekan ini.
- Pindah halaman setelah deploy tetap memuat versi baru seperti biasa (bawaan Next.js). Form dari versi lama yang ditolak server baru
  menampilkan "Jejak baru saja diperbarui" (`app/(app)/error.tsx`).

### 6.8 Watermark "Created with SatuInti"

Tampil di: halaman login (`LoginStage.tsx`), footer semua halaman setelah login (`AppShell.tsx`), footer PDF
Berita Acara dan Laporan PM (`drawFooter` di `infrastructure/pdf/layout.ts`, baris kecil di tengah bawah), dan alat PM.
**Posisi baris di PDF belum diperiksa lewat render**; cek satu PDF setelah deploy agar tidak menabrak catatan footer.

### 6.9 Celah yang diketahui (per 8 November 2026)

- Tanda tangan di layar sentuh, mode offline, layar HP khusus, tabel jadi kartu di HP, kolom garansi aset.
- Catatan teknisi pada PM, `.ics`, rate limit login per IP, skrip reset admin darurat.
- Halaman yang butuh login belum diuji di HP sungguhan; Docker tidak tersedia di mesin dev, jadi uji dilakukan di produksi.
- Daftar roadmap §7 di bawah sebagian sudah usang; pakai §6.9 dan `docs/PRODUCT.md` §7 sebagai daftar terkini.

### 6.10 Aturan PM & flow aset (21 Desember 2026)

- **Checklist dikunci per jadwal:** tabel baru `pm_schedule_items` (migrasi `0002`, RLS di `0003`). `pm_generate` menyalin
  item aktif template ke tiap jadwal; halaman PM, `report.json` dan PDF membaca salinan ini. Mengubah template hanya
  berlaku untuk kampanye berikutnya. Item yang sudah dipakai jadwal tidak dihapus, tapi dinonaktifkan. Jadwal lama
  di-backfill dari item aktif + item yang sudah punya hasil/temuan (label hari migrasi).
- **PM berikutnya** = due date + interval kampanye (`nextDueDate(dueDate, months)`), bukan tanggal selesai.
- **Ganti jadwal (`pm_reschedule`):** `user`/`no_show` dihitung; `it` tidak dihitung tapi wajib alasan; setelah batas
  tercapai, tanggal final lewat `escalation` (sekali, wajib alasan + "Disepakati dengan" = yang menyetujui). Setelah
  eskalasi hanya `it` yang bisa memindahkan.
- **PM terlambat** bisa dijadwal ulang ke hari kerja mulai hari ini (wajib alasan). `window_end` tidak diubah, jadi tetap
  terhitung terlambat di laporan; `markOverdue` tidak menandai ulang selama tanggal barunya belum lewat.
- **Flow aset:** aset `lost` hanya bisa `return` (ditemukan), `dispose`, atau `correction` (`applyEvent` + `asset_assign`).
  Aset `disposed` tetap hanya bisa dikoreksi.

## 7. Apa yang Perlu Dikerjakan Selanjutnya (Backlog Roadmap)

Berikut adalah daftar pekerjaan yang tersisa, diurutkan berdasarkan prioritas dan kesiapan skema database:

```
[SELESAI] #1 Generasi PDF Berita Acara & Laporan PM
[SELESAI] #2 Editor Template Checklist PM
   ▼
[SELESAI] #3 Panduan & Knowledge Base (/knowledge)
   ▼
[SELESAI] #4 Label aset & scanner QR
   ▼
[SEBAGIAN] #5 Audit fisik (selesai) & mobile/PWA (belum)
   ▼
[SELESAI] #6 Laporan & ekspor jadwal PM
   ▼
          #4 QR Code Label Aset & Scanner
   ▼
          #5 Layar Mobile / PWA & Audit Lapangan
   ▼
          #6 Modul Laporan (/report) & Ekspor Excel Jadwal PM
   ▼
          #7 Fitur Minor & Hardening Sistem
```

### Prioritas 1: Panduan & Knowledge Base (`/knowledge`) — *Selesai (7 November 2026), kecuali yang dicatat di bawah*
- **Yang sudah ada:** daftar panduan dengan filter jenis, status dan pencarian (judul, item checklist, tag); KPI (terbit,
  item tanpa panduan, perlu ditinjau, dinilai membantu); drawer editor dengan judul, jenis, item checklist, kelompok aset,
  tag, ringkasan, langkah (tambah/hapus), kriteria lolos/gagal, tindakan jika gagal, tindak lanjut bawaan, perkiraan waktu,
  jadwal tinjau, "boleh dipakai AI", dan riwayat versi.
- **Aturan:** setiap perubahan konten diterbitkan sebagai versi baru lewat `kb_publish()` (append-only). Satu item checklist
  hanya boleh punya satu panduan terbit; penyimpanan yang bertabrakan ditolak dengan pesan yang menyebut panduan lainnya.
  Panduan baru sebelum terbit (status draf) hanya ada sampai versi pertama diterbitkan.
- **File:** `application/knowledge.ts`, `infrastructure/repositories/knowledge.repository.ts`,
  `interface/http/knowledge-routes.ts` (`/knowledge/*`, izin `kb.view` / `kb.create` / `kb.update`),
  `apps/web/src/screens/KnowledgeScreen.tsx`, `components/sections/{KnowledgeTable,ArticleEditor}.tsx`,
  `actions/knowledge.ts`, menu sidebar sudah aktif.
- **Belum dikerjakan:**
  - Upload gambar/video pendukung langkah (`kb_media`, S3 `kind = 'kb_media'`). Tabelnya sudah ada, UI-nya belum.
  - Tombol "Ekspor untuk AI" dan pengisian `kb_chunks` (menunggu pgvector).
  - Penyimpanan draf terpisah dari versi terbit (desain menunjukkan "Draf versi 3" di samping "Terbit versi 2").
- **Verifikasi:** API diuji langsung (buat, terbitkan versi, validasi, aturan satu item, statistik). Halaman web dicek dari
  HTML hasil render server (ada daftar, drawer, riwayat versi, dan item yang sudah punya panduan dinonaktifkan).
  Interaksi di browser (tambah langkah, kirim form) belum diuji karena Edge headless tidak bisa dijalankan dari puppeteer di mesin ini.

#### Lama (sebelum dikerjakan)
- **Konteks:** Tabel database (`kb_articles`, `kb_versions`, `kb_media`, `kb_links`, `kb_chunks`, view `kb_corpus`) dan fungsi SQL `kb_publish(article, payload, change_note, by)` **sudah tersedia lengkap** di migrasi `0001_rls_functions.sql`. Panel panduan di halaman pengerjaan PM (`MaintenanceDetailScreen`) bahkan sudah membaca `kb_articles.checklist_item_id`. Yang belum ada hanyalah UI manajemen artikel.
- **Rincian Pekerjaan:**
  1. Halaman `/kb` (`apps/web/src/screens/KnowledgeScreen.tsx` & route `app/(app)/kb/page.tsx`).
  2. Daftar artikel SOP/panduan: filter berdasarkan kata kunci, kategori, atau item checklist terkait.
  3. Form Editor Artikel (Drawer atau Halaman):
     - Judul panduan, ringkasan, kriteria lolos (*pass criteria*), kriteria gagal (*fail criteria*), dan tindakan jika gagal (*fail action*).
     - Langkah-langkah instruksi langkah demi langkah (*steps*).
     - Tautan ke item checklist PM (`checklist_item_id`).
  4. Repository & Endpoint:
     - Implementasi pemanggilan fungsi SQL `kb_publish` untuk membuat versi artikel baru secara *append-only*.
     - Upload gambar/media pendukung langkah panduan ke S3 (`kind = 'kb_media'`).
  5. Aktifkan menu navigasi "Panduan & knowledge" di `Sidebar.tsx`.

---

### Prioritas 2: Label Aset & Scanner QR Code — *Selesai (7 November 2026)*
- **Isi QR:** nomor aset saja (bukan URL), karena API tidak tahu URL publik web. Scan membuka `/assets/<nomor>`.
  Ini juga bekerja tanpa internet untuk membaca stiker, dan sama dengan nomor yang dipakai PM Toolkit.
- **Label:** `GET /assets/labels?numbers=a,b,…` (maks. 60) menghasilkan A4 dengan 3×8 stiker 63,5×33,9 mm (Avery L7160).
  Isinya: QR, nama unit, nomor aset (besar), model/deskripsi, S/N. Nomor yang tidak ada di lingkup pengguna ditolak.
- **Tombol cetak:** "Cetak label QR" di halaman aset, "Cetak label halaman ini" di daftar aset, lewat proxy `/api/assets/label`.
- **Scanner:** tombol ikon di topbar (membuka aset) dan "Scan QR" di form Catat perubahan (mengisi nomor lalu mengirim form).
  Memakai `html5-qrcode` (kamera belakang). Kolom ketik nomor aset juga ada sebagai cadangan kalau kamera ditolak.
  Kamera hanya jalan di HTTPS atau localhost; domain produksi sudah HTTPS.
- **Belum dikerjakan:** cetak label dari modal pilih banyak baris (sekarang per halaman), dan pengecekan scanner di kamera nyata.
- **Konteks:** Tombol "Scan QR" di topbar dan "Cetak label" aset di header detail aset saat ini masih nonaktif.
- **Rincian Pekerjaan:**
  1. **Cetak Label QR Aset:**
     - Generator PDF mini untuk stiker label aset IT (mis. ukuran standar 50x30 mm atau lembar A4 berisi grid stiker).
     - Berisi: Logo Jejak, Nama Unit, Nomor Aset besar, Model, Serial Number, dan QR Code URL verifikasi/detail aset.
     - Tombol "Cetak label" di `AssetHeader.tsx` dan opsi cetak massal dari `AssetTable.tsx`.
  2. **Scanner Kamera QR di Web:**
     - Modal/drawer scanner kamera menggunakan pustaka ringan (mis. `html5-qrcode` atau `@zxing/library`).
     - Pengenalan nomor aset dari QR code kamera ponsel/webcam laptop.
     - Auto-redirect ke `/assets/[number]` atau `/maintenance/[id]` setelah QR berhasil dibaca.

---

### Prioritas 3: Layar Mobile / PWA & Modul Audit Lapangan — *Audit selesai (7 November 2026); mobile/PWA belum*
- **Audit fisik (selesai):**
  - API `/audits`: buat sesi (snapshot aset unit yang tidak `disposed`, semua `pending`; `assetIds` di body membatasi ke
    aset yang dipilih, kosong = semua; daftar pilihan dari `GET /audits/candidates`), tandai hasil lewat nomor aset
    (`found` / `wrong_location` / `missing`), selesaikan atau buka lagi. Aset yang di-scan tapi tidak ada di snapshot ditambahkan dan dilaporkan.
  - Audit yang sudah selesai tidak bisa diubah sampai dibuka lagi.
  - Izin memakai menu `assets` (`assets.view` untuk melihat, `assets.update` untuk mencatat).
  - Halaman `/audits` (daftar + buat) dan `/audits/[id]` (KPI, scan label, filter, tombol hasil per aset). Menu "Audit fisik" ada di sidebar.
  - Scan QR di halaman audit mencatat aset sebagai "ditemukan" dan mengirim form otomatis.
  - Belum ada: rekonsiliasi terhadap lokasi aset (saat ini auditor memilih "beda lokasi" sendiri), foto kondisi saat audit,
    dan laporan hasil audit (PDF/Excel).
- **Mobile/PWA (belum):**
  - Layar `MobileScan`, `MobileDetail`, `MobilePM`, `MobileDocUpload` dari desain belum dibuat. Halaman audit sudah tersusun untuk layar kecil, tapi belum diuji di HP sungguhan.
  - Bisa dipasang sebagai aplikasi (§6.7e), tapi tidak ada mode offline. Layar audit butuh jaringan.
  - Tanda tangan basah di layar sentuh (BAST, konfirmasi PM) belum ada. Aplikasi hanya menyimpan nama dan waktu konfirmasi.
- **Verifikasi:** alur audit diuji langsung lewat API (buat, tandai, nilai tidak valid, aset tidak dikenal, selesai, buka lagi).
  Halaman web dicek dari HTML hasil render server. Scanner kamera dan tampilan di HP belum diuji.

#### Lama (sebelum dikerjakan)
- **Konteks:** Tabel `audits` dan `audit_items` sudah ada di skema database, namun UI alur audit fisik belum dibuat.
- **Rincian Pekerjaan:**
  1. **Layar Mobile-Friendly (PWA):**
     - Layout ringkas untuk teknisi lapangan di HP (`MobileScan`, `MobileAudit`, `MobileDetail`, `MobilePM`).
     - Komponen canvas tanda tangan basah langsung pada layar sentuh ponsel (untuk serah terima BAST & konfirmasi PM).
  2. **Modul Audit Fisik (Stock Opname):**
     - Fitur pembuatan sesi audit (mis. "Audit Semester 1 · Unit ACM").
     - Checklist verifikasi fisik aset: status ditemukan/hilang/pindah lokasi, foto kondisi terkini.
     - Rekonsiliasi otomatis perbedaan data sistem vs lapangan.

---

### Prioritas 4: Modul Laporan (`/reports`) & Ekspor Jadwal PM ke Excel — *Selesai (7 November 2026)*
- **Halaman `/reports`** (menu "Laporan", izin `report.view`):
  - **Perawatan berkala:** persentase selesai tepat waktu (dihitung dari jadwal yang batasnya sudah lewat), jumlah terlambat, terlewat, dan belum waktunya, dengan diagram batang.
  - **Umur aset:** kurang dari 3 tahun, 3–5 tahun, lebih dari 5 tahun, dan yang tahun pembuatannya belum tercatat. Daftar kelompok aset yang sudah lebih dari 5 tahun sebagai bahan peremajaan, serta 10 aset tertua.
  - **Aset yang sering bermasalah:** diurutkan dari jumlah temuan, ditandai "berulang" kalau lebih dari satu temuan. Juga daftar item checklist yang paling sering bermasalah.
  - Bisa difilter per kampanye, atau semua kampanye sekaligus.
- **Ekspor Excel** (izin `report.export`): satu sheet "Jadwal PM" per kampanye, berisi tanggal, jam, batas awal dan akhir, nomor aset, unit, pemakai, teknisi, status, kondisi akhir, tanggal selesai, dan nomor laporan. Tombol hanya muncul saat satu kampanye dipilih.
- **Kode:** `application/reports.ts`, `infrastructure/repositories/report.repository.ts` (SQL agregat), `interface/http/report-routes.ts`, `screens/ReportsScreen.tsx`, `app/api/reports/pm-schedule/route.ts`.
- **Belum dikerjakan:**
  - Desain halaman laporan belum ada di artefak, jadi tampilannya disusun dari komponen yang sudah ada. Perlu dicek ulang kalau ada desainnya.
  - Ekspor laporan lain (aset bermasalah, umur aset) ke Excel/PDF, dan filter rentang tanggal.
  - "Usia" memakai tahun pembuatan dari data aset. Kalau tahun itu tidak diisi, aset masuk ke kelompok "belum diisi". Demo data belum punya tahun pembuatan.
- **Verifikasi:** overview dan ekspor diuji lewat API dengan data PM contoh dan tahun pembuatan uji (hitungan usia sudah dicek manual), lalu isi file Excel dibaca ulang. Halaman web dicek dari HTML.

#### Lama (sebelum dikerjakan)
- **Konteks:** Menu Laporan di sidebar masih nonaktif.
- **Rincian Pekerjaan:**
  1. Halaman `/report`:
     - Rekap kepatuhan preventive maintenance (persentase selesai tepat waktu, terlambat, terlewat).
     - Distribusi usia aset & kebutuhan peremajaan (*refreshment plan*).
     - Laporan aset bermasalah (ringkasan temuan kerusakan / *findings* berulang).
  2. Ekspor Jadwal PM ke Excel:
     - Menggunakan `exceljs` di backend untuk mengunduh seluruh jadwal kampanye PM (tanggal, aset, teknisi, PIC, status, link laporan).

---

### Prioritas 5: Penyempurnaan Minor & Hardening
1. **Undangan Kalender (.ics):**
   - Mengirim atau mengunduh file `.ics` saat jadwal PM disepakati dengan PIC.
2. **Catatan Tambahan Teknisi pada PM:**
   - Menambahkan kolom teks bebas untuk catatan teknisi di luar checklist (memerlukan penambahan kolom di skema `pm_schedules`).
3. **Keamanan & Utilitas:**
   - Rate limit login per IP untuk mencegah brute-force.
   - Script CLI reset password admin darurat (`apps/api/src/scripts/reset-admin.ts`).
   - Form pencocokan manual aset pada upload arsip scan lama yang format nama filenya tidak sesuai pola regex.

---

## 8. Menjalankan & Menguji

### Pengecekan Rutin Sebelum Commit / Push
```bash
# Typecheck backend
cd apps/api && bun run typecheck

# Typecheck frontend & verifikasi build produksi Next.js
cd apps/web && npm run typecheck && npm run build
```

### Menjalankan Lokal (Docker)
```bash
cp .env.example .env    # isi DATABASE_URL ke Postgres lokal
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build
```

### Menjalankan Lokal Tanpa Docker
```bash
# Terminal 1: Backend API
cd apps/api && bun install && bun --env-file=../../.env src/main.ts          # port 3001

# Terminal 2: Frontend Web
cd apps/web && npm install && API_URL=http://localhost:3001 COOKIE_SECURE=false COOKIE_DOMAIN= npm run dev
```

---

### Pola form di web
- **Dropdown**: pakai `Select` dari `components/elements/Input` (anaknya tetap `<option>` / `<optgroup>`), jangan `<select>` langsung.
  Nilainya tetap dipegang `<select>` tersembunyi, jadi `FormData`, `required`, dan `onChange` jalan seperti biasa.
- **Cari atau ketik**: kalau isian baru boleh (lokasi, departemen, vendor), pakai `SuggestInput`, bukan `<datalist>`. Ada ikon cari, daftarnya
  muncul saat diklik, dan teks yang belum ada tetap diterima. Placeholder-nya diawali "Cari atau ketik". Kalau hanya data yang sudah ada yang
  boleh (aset, akun email), pakai `Select`; kotak carinya muncul sendiri kalau pilihannya banyak. Aset di Catat perubahan memakai
  `AssetSearchInput`, yang mencari di server.
- **Nama orang**: pakai `EmployeeField`, kotak cari yang tetap menerima teks biasa. Daftarnya muncul saat diklik (juga saat belum
  ada karyawan), menampilkan departemen dan aset yang dipegang, dan baris terakhirnya mendaftarkan nama yang belum ada.
- **Field wajib**: cukup beri `required` di kontrolnya, di dalam `FormField`. Tanda `*` dan pesan error di bawah field muncul sendiri.
  Jangan menulis "(wajib)" atau "(opsional)" di label.
- **Kembali ke halaman asal**: tautan ke form memakai `withFrom(href, from)`, dan form memakai `safeBack(from, fallback)` (`lib/back.ts`).
- **Tahap pekerjaan**: `WorkSteps` (`components/blocks/Steps.tsx`), dipakai di PM (`PmSteps`) dan audit.
- **Jangan menambah `loading.tsx`** di `(app)`: di build produksi Next 15.5, pindah filter/tab kadang macet di halaman lama.
  Tanda memuat ada di `NavProgress`.
- **Tautan**: pakai `Link` dari `components/elements/Link`, bukan `next/link`. Tanpa `loading.tsx`, prefetch bawaan Next selalu
  dijawab kosong, jadi hanya menambah 15-35 permintaan ke server tiap buka halaman.
- **Halaman daftar**: ambil izin dan data bersamaan dengan `requireWith(izin, () => api(...))` (`lib/api.ts`). Daftar yang bisa berisi
  ribuan baris harus dibagi halaman di server (contoh: detail audit).

### Menjaga API tetap cepat
- Library besar (`exceljs`, `pdf-lib`, `@aws-sdk/*`) dimuat dengan `await import(...)` saat dipakai, jangan di atas file. Kalau di atas
  file, setiap cold start di Vercel ikut memuatnya.
- Untuk daftar yang urutannya dihitung (aset, MAC, aktivitas terbaru): urutkan dan potong `id`-nya dulu di subquery, baru ambil kolom
  lengkapnya. Kolom "model" dan `device_info` mahal kalau dihitung untuk semua baris.
- Indeks untuk `order by kolom desc` harus `.desc().nullsFirst()` di Drizzle. `.desc()` saja menjadi `NULLS LAST`, dan Postgres tidak
  memakainya untuk mengurutkan.

---

## 9. Peta File Penting

```
apps/api/src/
  config/env.ts                          Konfigurasi env var & derivasi password aset_app
  domain/asset.ts                        applyEvent / diffSnapshots / describeEvent
  domain/maintenance.ts                  DEFAULT_CHECKLIST, parser report.json toolkit
  domain/permissions.ts                  Daftar menu & aksi role
  application/ports.ts                   Definisi antarmuka repositori & tipe use-case
  application/documents.ts               Alur upload scan, arsip lama, & getDocumentPdf
  application/maintenance.ts             Alur jadwal PM, getSchedulePdf, & manajemen template checklist
  infrastructure/pdf/                    Engine render PDF murni (layout, berita-acara, pm-report)
  infrastructure/db/schema.ts            Skema tabel Drizzle ORM
  infrastructure/repositories/pm.repository.ts         Query PM & Template checklist
  infrastructure/repositories/document.repository.ts   Query Dokumen & Berita Acara
  interface/http/document-routes.ts      Endpoint dokumen & stream PDF
  interface/http/pm-routes.ts            Endpoint maintenance & template checklist
apps/web/src/
  screens/PmTemplatesScreen.tsx          Halaman editor template checklist PM
  screens/MaintenanceDetailScreen.tsx    Halaman pelaksanaan PM & tombol Lihat PDF
  screens/DocumentsScreen.tsx            Halaman dokumen & tombol Cetak PDF
  components/sections/TemplateForm.tsx   Drawer form buat & ubah template PM
  components/sections/TemplateItemForm.tsx Drawer form tambah & ubah item checklist
  components/sections/TemplateItemsTable.tsx Tabel daftar item checklist PM terkelompok
  app/api/documents/[id]/pdf/route.ts    Proxy download PDF Berita Acara
  app/api/maintenance/[id]/pdf/route.ts  Proxy download PDF Laporan PM
```
