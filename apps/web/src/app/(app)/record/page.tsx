import { RecordEventScreen } from "@/screens/RecordEventScreen";

export const metadata = { title: "Catat perubahan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ asset?: string; type?: string; from?: string }> }) {
  const { asset, type, from } = await searchParams;
  return <RecordEventScreen query={asset?.trim() || undefined} type={type} from={from} />;
}
