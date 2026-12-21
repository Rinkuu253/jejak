"use client";

import { useState, useTransition } from "react";
import { setUnitAction } from "@/actions/preferences";
import { Select } from "@/components/elements/Input";
import { Splash } from "@/components/blocks/Splash";

export function UnitSelect({ units, value, canSeeAll }: { units: { id: string; name: string }[]; value: string; canSeeAll: boolean }) {
  const [pending, start] = useTransition();
  const [target, setTarget] = useState("");
  return (
    <label className="flex items-center gap-2">
      <span className="t-label text-ink-muted">Unit</span>
      <Select
        className="w-auto min-w-[220px] font-medium"
        value={value}
        disabled={pending || (units.length < 2 && !canSeeAll)}
        onChange={(e) => {
          const id = e.target.value;
          setTarget(units.find((u) => u.id === id)?.name ?? "semua unit");
          start(() => setUnitAction(id));
        }}
      >
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
        {canSeeAll && <option value="all">Semua unit</option>}
      </Select>
      {pending && <Splash message={`Memuat data ${target}…`} />}
    </label>
  );
}
