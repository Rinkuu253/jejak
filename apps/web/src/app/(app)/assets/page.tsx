import { AssetListScreen, type AssetListParams } from "@/screens/AssetListScreen";

export const metadata = { title: "Data aset" };

export default async function Page({ searchParams }: { searchParams: Promise<AssetListParams> }) {
  return <AssetListScreen params={await searchParams} />;
}
