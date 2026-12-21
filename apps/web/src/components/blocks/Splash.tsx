import { LoaderMark } from "@/components/blocks/ActionLoader";

/** Full-screen opener while the data of another unit loads (an action: the person picked a unit). */
export function Splash({ message }: { message: string }) {
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-nav">
      <LoaderMark size={120} dark />
      <div className="flex flex-col items-center gap-1">
        <span className="text-[22px] leading-7 font-semibold text-on-nav">Jejak</span>
        <span className="t-label text-nav-ink-muted">{message}</span>
      </div>
    </div>
  );
}
