import { EmailsScreen, type EmailsParams } from "@/screens/EmailsScreen";

export const metadata = { title: "Database email" };

export default async function Page({ searchParams }: { searchParams: Promise<EmailsParams> }) {
  return <EmailsScreen params={await searchParams} />;
}
