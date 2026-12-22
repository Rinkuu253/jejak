import { notFound } from "next/navigation";
import { PageHeader } from "@/components/blocks/PageHeader";
import { ButtonLink } from "@/components/elements/Button";
import { MacForm } from "@/components/sections/MacForm";
import { api, ApiError, getUnits, requireCan, selectedUnit, type MacRow, type NetworkHost } from "@/lib/api";

/** One page for both "Ubah MAC" (id given) and "Tambah MAC" (no id). */
export async function NetworkDetailScreen({ id }: { id?: string }) {
  const session = await requireCan(id ? "network.view" : "network.create");
  const can = (p: string) => session.permissions.includes(p);
  const [row, hosts, units, picked] = await Promise.all([
    id
      ? api<MacRow>(`/network/${encodeURIComponent(id)}`).catch((e) => {
          if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return notFound();
          throw e;
        })
      : undefined,
    api<NetworkHost[]>("/network/hosts"),
    getUnits(),
    selectedUnit(),
  ]);
  const choices = session.unitId ? units.filter((u) => u.id === session.unitId) : units;

  return (
    <>
      <PageHeader
        title={row ? "Ubah MAC" : "Tambah MAC"}
        subtitle={row ? `${row.mac} · ${row.hostname ?? row.assetNumber}` : "Untuk perangkat yang belum dicek alat PM, atau belum jadi aset."}
        actions={<ButtonLink href="/network">Kembali ke daftar</ButtonLink>}
      />
      <MacForm
        row={row}
        hosts={hosts}
        units={choices}
        defaultUnitId={row?.unitId ?? session.unitId ?? (choices.some((u) => u.id === picked) ? picked! : session.homeUnitId)}
        canEdit={row ? can("network.update") : true}
        canDelete={can("network.delete")}
      />
    </>
  );
}
