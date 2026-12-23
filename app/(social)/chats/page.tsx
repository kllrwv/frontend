import { Timeline } from "../../feed/timeline";
import { isUuid } from "../../lib/paths";
export default async function Chats({ searchParams }: { searchParams: Promise<{ group?: string; with?: string; post?: string }> }) {
  const params = await searchParams;
  const valid = (value?: string) => typeof value === "string" && isUuid(value) ? value : undefined;
  return <Timeline screen={{ view: "chats", peer: valid(params.group) ? "groups/"+params.group : valid(params.with), post: valid(params.post) }} />;
}
