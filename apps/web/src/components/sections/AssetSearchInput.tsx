"use client";

import { useEffect, useRef, useState } from "react";
import { SuggestInput } from "@/components/elements/SuggestInput";
import type { AssetSuggestion } from "@/lib/api";

const DELAY = 250;

/** Finds an existing asset while typing; picking one submits the form. A typed or scanned number still works on its own. */
export function AssetSearchInput({ id, name, defaultValue = "" }: { id: string; name: string; defaultValue?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [text, setText] = useState(defaultValue);
  const [items, setItems] = useState<AssetSuggestion[]>([]);
  const [state, setState] = useState<"loading" | "done" | "failed">("loading");

  useEffect(() => {
    const abort = new AbortController();
    setState("loading");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/assets/search?q=${encodeURIComponent(text.trim())}`, { signal: abort.signal });
        if (!res.ok) throw new Error(String(res.status));
        setItems(await res.json());
        setState("done");
      } catch {
        if (abort.signal.aborted) return;
        setItems([]);
        setState("failed");
      }
    }, DELAY);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [text]);

  return (
    <span ref={box} className="block">
      <SuggestInput
        id={id}
        name={name}
        defaultValue={defaultValue}
        onChange={(e) => setText(e.target.value)}
        onPick={() => box.current?.querySelector("input")?.form?.requestSubmit()}
        options={items.map((a) => ({ value: a.assetNumber, label: a.assetNumber, hint: a.about }))}
        filtered
        extra={null}
        empty={state === "loading" ? "Mencari…" : state === "failed" ? "Daftar aset gagal dimuat. Nomor yang diketik tetap bisa dicari." : "Tidak ada aset yang cocok."}
        placeholder="Cari aset, mis. ACM-IT8024-NBK002"
        required
      />
    </span>
  );
}
