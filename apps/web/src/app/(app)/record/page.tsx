import { RecordEventScreen } from "@/screens/RecordEventScreen";

export const metadata = { title: "Catat perubahan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ asset?: string }> }) {
  return <RecordEventScreen query={(await searchParams).asset?.trim() || undefined} />;
}
