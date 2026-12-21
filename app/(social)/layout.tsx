import { Suspense, type ReactNode } from "react";
import { SocialFrame } from "./frame";
import { SessionGate } from "./session";
export default function SocialLayout({ children }: { children: ReactNode }) {
  return <SessionGate><Suspense><SocialFrame>{children}</SocialFrame></Suspense></SessionGate>;
}
