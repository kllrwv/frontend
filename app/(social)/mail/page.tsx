import { MailSettings } from "./settings";
export default async function MailPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  return <MailSettings state={typeof state === "string" && /^[a-f0-9]{64}$/.test(state) ? state : undefined} />;
}
