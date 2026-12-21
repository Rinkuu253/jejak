"use client";

import { Button } from "@/components/elements/Button";
import { ErrorState } from "@/components/blocks/ErrorState";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <ErrorState
      title="Data gagal dimuat"
      message="Koneksi ke server terputus atau server sedang sibuk."
      action={<Button onClick={reset} className="h-9">Coba lagi</Button>}
    />
  );
}
