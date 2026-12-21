import { AssetEditScreen } from "@/screens/AssetEditScreen";

export const metadata = { title: "Ubah data aset" };

export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return <AssetEditScreen assetNumber={decodeURIComponent(number)} />;
}
