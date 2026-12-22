import Link from "@/components/elements/Link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="t-page-title m-0">Tidak ditemukan</h1>
      <p className="m-0 text-ink-muted">Halaman atau aset yang kamu cari tidak ada, atau bukan milik unit kamu.</p>
      <Link href="/assets">Kembali ke data aset</Link>
    </div>
  );
}
