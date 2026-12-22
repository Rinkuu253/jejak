import Link from "@/components/elements/Link";
import type { ReactNode } from "react";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { TD, TH } from "@/components/sections/AssetTable";
import { cn } from "@/lib/cn";
import type { KbArticleRow } from "@/lib/api";
import { KB_KIND_LABEL, KB_STATUS_LABEL } from "@/lib/labels";
import { formatDate } from "@/lib/format";

interface Props {
  rows: KbArticleRow[];
  rowHref: (id: string) => string;
  footer?: ReactNode;
}

export function KnowledgeTable({ rows, rowHref, footer }: Props) {
  return (
    <Card flush>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-[14px] leading-5 text-ink">
          <thead>
            <tr>
              {["Judul", "Jenis", "Versi", "Status"].map((h) => (
                <th key={h} scope="col" className={TH}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const kind = KB_KIND_LABEL[r.kind] ?? { label: r.kind, tone: "neutral" as const };
              const status = KB_STATUS_LABEL[r.status];
              return (
                <tr key={r.id} className="group">
                  <td className={TD}>
                    <Link href={rowHref(r.id)} scroll={false} className="focus-ring block no-underline">
                      <span className="font-semibold text-primary">{r.title}</span>
                      <span className="block text-[12px] leading-4 text-ink-muted">
                        {r.checklistLabel ? `Item: ${r.checklistLabel}` : "Panduan umum"}
                        {r.tags.length > 0 && ` · ${r.tags.join(", ")}`}
                      </span>
                    </Link>
                  </td>
                  <td className={TD}>
                    <Chip tone={kind.tone}>{kind.label}</Chip>
                  </td>
                  <td className={TD}>
                    {r.version ? `v${r.version}` : "—"}
                    <span className="block text-[12px] leading-4 text-ink-muted">
                      {r.publishedAt ? formatDate(r.publishedAt) : "Belum terbit"}
                    </span>
                  </td>
                  <td className={TD}>
                    {status && <Chip tone={status.tone}>{status.label}</Chip>}
                    {r.feedbackCount > 0 && r.helpfulRate !== null && (
                      <span className="block text-[12px] leading-4 text-ink-muted">Membantu {r.helpfulRate}%</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {footer && <div className="border-t border-line-subtle px-4 py-3">{footer}</div>}
    </Card>
  );
}
