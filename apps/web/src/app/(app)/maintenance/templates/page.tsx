import { PmTemplatesScreen, type PmTemplatesParams } from "@/screens/PmTemplatesScreen";

export default async function Page({ searchParams }: { searchParams: Promise<PmTemplatesParams> }) {
  return <PmTemplatesScreen params={await searchParams} />;
}
