"use client";

import Link from "@/components/elements/Link";
import { ActionLoader } from "@/components/blocks/ActionLoader";
import { useTransition } from "react";
import { deleteTemplateItemAction, moveItemOrderAction } from "@/actions/maintenance";
import { Button, buttonClass, ButtonLink } from "@/components/elements/Button";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { EmptyState } from "@/components/blocks/EmptyState";
import type { ChecklistTemplateItem, TemplateDetail } from "@/lib/api";

interface Props {
  template: TemplateDetail;
  canEdit: boolean;
  addHref: string;
  /** Link with "__ITEM__" where the item id goes (functions can't cross the server/client boundary). */
  editItemHref: string;
}

export function TemplateItemsTable({ template, canEdit, addHref, editItemHref }: Props) {
  const [pending, startTransition] = useTransition();

  const items = template.items;
  if (items.length === 0) {
    return (
      <EmptyState
        title="Checklist masih kosong"
        action={
          canEdit && (
            <ButtonLink variant="primary" href={addHref} scroll={false}>
              <Icon name="plus" /> Tambah item pertama
            </ButtonLink>
          )
        }
      >
        Belum ada item pemeriksaan dalam template ini. Tambahkan item untuk panduan teknisi saat melakukan PM.
      </EmptyState>
    );
  }

  // Group items by itemGroup
  const groups: Record<string, ChecklistTemplateItem[]> = {};
  for (const it of items) {
    const grp = it.itemGroup || "Pemeriksaan Umum";
    if (!groups[grp]) groups[grp] = [];
    groups[grp].push(it);
  }

  const move = (index: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= items.length) return;

    const copy = [...items];
    const temp = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = temp;

    const ids = copy.map((x) => x.id).join(",");
    const fd = new FormData();
    fd.set("templateId", template.id);
    fd.set("itemIds", ids);

    startTransition(async () => {
      await moveItemOrderAction({}, fd);
    });
  };

  const remove = (itemId: string, label: string) => {
    if (!confirm(`Hapus item "${label}" dari template ini?`)) return;
    const fd = new FormData();
    fd.set("templateId", template.id);
    fd.set("itemId", itemId);
    startTransition(async () => {
      await deleteTemplateItemAction({}, fd);
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <ActionLoader show={pending} message="Menyimpan…" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-ink-muted">
          Total <strong>{items.length}</strong> item pemeriksaan dikelompokkan ke{" "}
          <strong>{Object.keys(groups).length}</strong> kategori.
        </span>
        {canEdit && (
          <ButtonLink variant="primary" href={addHref} scroll={false}>
            <Icon name="plus" /> Tambah item pemeriksaan
          </ButtonLink>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {Object.entries(groups).map(([groupName, groupItems]) => (
          <div key={groupName} className="overflow-hidden rounded-lg border border-line bg-card">
            <div className="flex items-center justify-between border-b border-line bg-page px-4 py-2.5">
              <span className="t-label text-[12px] font-semibold text-ink">
                {groupName.toUpperCase()}
              </span>
              <span className="text-[12px] text-ink-muted">{groupItems.length} item</span>
            </div>

            <div className="divide-y divide-line">
              {groupItems.map((item) => {
                const globalIndex = items.findIndex((x) => x.id === item.id);
                const isFirst = globalIndex === 0;
                const isLast = globalIndex === items.length - 1;

                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-page/50"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-page text-[11px] font-semibold text-ink-muted">
                        {globalIndex + 1}
                      </span>

                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className={`text-[14px] leading-snug ${item.isActive ? "text-ink" : "text-ink-muted line-through"}`}>
                          {item.label}
                        </span>

                        <div className="flex flex-wrap items-center gap-2">
                          <Chip tone={item.checkType === "auto" ? "accent" : "neutral"}>
                            {item.checkType === "auto" ? "Otomatis (dari alat PM)" : "Manual"}
                          </Chip>
                          {item.checkType === "auto" && item.autoKey && (
                            <span className="text-[11px] font-mono text-accent-fg">
                              Nomor alat #{item.autoKey}
                            </span>
                          )}
                          {!item.isActive && <Chip tone="warning">Nonaktif</Chip>}
                        </div>
                      </div>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          disabled={pending || isFirst}
                          onClick={() => move(globalIndex, "up")}
                          title="Pindahkan ke atas"
                          className="h-8 w-8 p-0"
                        >
                          <Icon name="arrowUp" size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={pending || isLast}
                          onClick={() => move(globalIndex, "down")}
                          title="Pindahkan ke bawah"
                          className="h-8 w-8 p-0"
                        >
                          <Icon name="arrowDown" size={14} />
                        </Button>
                        <Link
                          href={editItemHref.replace("__ITEM__", item.id)}
                          scroll={false}
                          className={buttonClass({ variant: "ghost", className: "inline-flex h-8 w-8 items-center justify-center p-0 text-ink-muted! hover:text-ink!" })}
                          title="Edit item"
                        >
                          <Icon name="edit" size={14} />
                        </Link>
                        <Button
                          variant="ghost"
                          disabled={pending}
                          onClick={() => remove(item.id, item.label)}
                          title="Hapus item"
                          className="h-8 w-8 p-0 text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
                        >
                          <Icon name="trash" size={14} />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
