import { TableSkeleton } from "@/components/blocks/Skeleton";

export default function Loading() {
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="jj-skel w-48" style={{ height: 28 }} />
        <span className="jj-skel w-80" />
      </div>
      <TableSkeleton label="Memuat data…" />
    </>
  );
}
