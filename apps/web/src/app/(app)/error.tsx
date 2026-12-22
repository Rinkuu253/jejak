"use client";

import { unstable_isUnrecognizedActionError } from "next/navigation";
import { Button } from "@/components/elements/Button";
import { ErrorState } from "@/components/blocks/ErrorState";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  // The page is from an older build than the server; trying again from the same page can't work.
  if (unstable_isUnrecognizedActionError(error)) {
    return (
      <ErrorState
        title="Jejak baru saja diperbarui"
        message="Perubahan terakhir belum tersimpan. Muat ulang halaman, lalu isi lagi."
        action={<Button onClick={() => window.location.reload()} className="h-9">Muat ulang</Button>}
      />
    );
  }
  return (
    <ErrorState
      title="Data gagal dimuat"
      message="Koneksi ke server terputus atau server sedang sibuk."
      action={<Button onClick={reset} className="h-9">Coba lagi</Button>}
    />
  );
}
