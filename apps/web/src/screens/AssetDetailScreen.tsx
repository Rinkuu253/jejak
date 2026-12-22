import Link from "@/components/elements/Link";
import { notFound } from "next/navigation";
import { AssetNextSteps } from "@/components/sections/AssetNextSteps";
import { AssetHeader } from "@/components/sections/AssetHeader";
import { CurrentStateCard, MasterDataCard } from "@/components/sections/AssetStateCards";
import { AssetTabs, TAB_KEYS, type TabKey } from "@/components/sections/AssetTabs";
import {
  api,
  ApiError,
  requireWith,
  type Asset,
  type AssetDocument,
  type AssetEvent,
  type AssetLicense,
  type AuditEntry,
  type FileRecord,
  type PmEntry,
  type Unit,
} from "@/lib/api";
import type { EventType } from "@/lib/labels";

interface DetailResponse {
  asset: Asset;
  events: AssetEvent[];
  documents: AssetDocument[];
  files: FileRecord[];
  audits: AuditEntry[];
  maintenance: PmEntry[];
  unit: Unit | null;
  /** null without licenses.view. */
  licenses: AssetLicense[] | null;
}

/** Events that change the asset's status, so the newest one says "since when". */
const STATUS_EVENTS: EventType[] = ["register", "handover", "return", "repair", "lost", "dispose"];

export async function AssetDetailScreen({ assetNumber, tab, saved }: { assetNumber: string; tab?: string; saved?: string }) {
  const [session, data] = await requireWith(null, () =>
    api<DetailResponse>(`/assets/${encodeURIComponent(assetNumber)}`).catch((e) => {
      if (e instanceof ApiError && e.status === 404) notFound();
      throw e;
    }),
  );
  const canDocs = session.permissions.includes("docs.view");
  const active: TabKey = TAB_KEYS.includes(tab as TabKey) && (tab !== "docs" || canDocs) ? (tab as TabKey) : "history";
  const since = data.events.find((e) => STATUS_EVENTS.includes(e.type))?.occurredAt ?? null;

  return (
    <>
      <nav aria-label="Breadcrumb" className="t-label text-ink-muted">
        <Link href="/assets">Data aset</Link> / {data.asset.assetNumber}
      </nav>
      <AssetHeader asset={data.asset} canRecord={session.permissions.includes("record.create")} canEdit={session.permissions.includes("assets.update")} />
      <AssetNextSteps asset={data.asset} saved={saved} documents={data.documents} canUpload={session.permissions.includes("docs.create")} />
      <div className="flex flex-wrap gap-5">
        <CurrentStateCard asset={data.asset} licenses={data.licenses} since={since} linkHolder={session.permissions.includes("employees.view")} lastAudit={data.audits.find((a) => a.at) ?? null} />
        <MasterDataCard asset={data.asset} />
      </div>
      <AssetTabs {...data} tab={active} canDocs={canDocs} canBitlocker={session.permissions.includes("bitlocker.view")} />
    </>
  );
}
