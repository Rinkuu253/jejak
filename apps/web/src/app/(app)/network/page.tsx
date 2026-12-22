import { NetworkScreen, type NetworkParams } from "@/screens/NetworkScreen";

export const metadata = { title: "Daftar MAC" };

export default async function Page({ searchParams }: { searchParams: Promise<NetworkParams> }) {
  return <NetworkScreen params={await searchParams} />;
}
