"use client";

import { useState } from "react";
import { Button } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="ghost"
      icon
      aria-label={done ? "Tersalin" : label}
      title={done ? "Tersalin" : label}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      <Icon name="copy" />
    </Button>
  );
}
