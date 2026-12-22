import { BitlockerScreen, type BitlockerParams } from "@/screens/BitlockerScreen";

export const metadata = { title: "BitLocker database" };

export default async function Page({ searchParams }: { searchParams: Promise<BitlockerParams> }) {
  return <BitlockerScreen params={await searchParams} />;
}
