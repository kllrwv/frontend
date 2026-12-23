import { notFound } from "next/navigation";
import { Timeline } from "../../../feed/timeline";
import { isGroupSlug } from "../../../lib/paths";
export const metadata = { robots: { index: false, follow: false } };
export default async function GroupPage({params}:{params:Promise<{slug:string}>}) {
  const slug=(await params).slug.toLowerCase();
  if(!isGroupSlug(slug)) notFound();
  return <Timeline screen={{view:"chats",peer:"groups/address/"+slug}}/>;
}
