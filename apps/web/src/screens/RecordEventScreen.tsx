import { redirect } from "next/navigation";
import { PageHeader } from "@/components/blocks/PageHeader";
import { AssetPicker } from "@/components/sections/AssetPicker";
import { RecordEventForm } from "@/components/sections/RecordEventForm";
import { safeBack } from "@/lib/back";
import { api, ApiError, requireSession, selectedUnit, type Asset, type AssetEvent, type RecordOptions } from "@/lib/api";

export async function RecordEventScreen({ query, type, from }: { query?: string; type?: string; from?: string }) {
  const [session, unitId] = await Promise.all([requireSession(), selectedUnit()]);
  if (!session.permissions.includes("record.create")) redirect("/");

  const found = query
    ? await api<{ asset: Asset; events: AssetEvent[] }>("/assets/lookup", { q: query, unitId }).catch((e) => {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      })
    : null;
  const options = found ? await api<RecordOptions>("/record/options", { unitId: found.asset.unitId }) : null;

  return (
    <>
      <PageHeader
        title="Catat perubahan"
        subtitle="Setiap perubahan masuk ke riwayat aset dan tidak bisa diubah. Kalau salah catat, buat catatan koreksi."
      />
      <div className="flex max-w-[1100px] flex-col gap-5">
        <AssetPicker asset={found?.asset ?? null} query={query} notFound={!!query && !found} type={type} from={from} />
        {found && options && (
          // key resets the form when a different asset is picked
          <RecordEventForm key={`${found.asset.id}:${type ?? ""}`} asset={found.asset} events={found.events} options={options} userName={session.name} now={new Date().toISOString()} initialKind={type} from={from ? safeBack(from, "/") : undefined} />
        )}
      </div>
    </>
  );
}
