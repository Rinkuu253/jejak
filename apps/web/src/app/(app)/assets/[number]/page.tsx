import { AssetDetailScreen } from "@/screens/AssetDetailScreen";

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }) {
  return { title: decodeURIComponent((await params).number) };
}

export default async function Page({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ tab?: string; saved?: string }> }) {
  const [{ number }, { tab, saved }] = await Promise.all([params, searchParams]);
  return <AssetDetailScreen assetNumber={decodeURIComponent(number)} tab={tab} saved={saved} />;
}
