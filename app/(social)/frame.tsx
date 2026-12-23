"use client";
import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Bell, LayoutList, LogOut, MessagesSquare, Search, UserRound } from "lucide-react";
import { useSession } from "./session";
import { useNotificationBadge } from "./notifications/inbox";
import { GlassNavigation } from "../ui/glass";
import { copy } from "../lib/locale";
import { isUuid, profilePath } from "../lib/paths";
const BadgeContext = createContext<ReturnType<typeof useNotificationBadge> | null>(null);
export function useSocialBadge() {
  const badge = useContext(BadgeContext);
  if (!badge) throw new Error("social frame required");
  return badge;
}
export function SocialFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/mail") return children;
  return <NavigationFrame>{children}</NavigationFrame>;
}
function NavigationFrame({ children }: { children: ReactNode }) {
  const session = useSession();
  const site = copy[session.lang];
  const t = site.social;
  const p = site.profiles;
  const badge = useNotificationBadge();
  const pathname = usePathname();
  const query = useSearchParams();
  const groupLink = pathname.startsWith("/group/");
  const chatting = pathname === "/chats" || groupLink;
  const peer = query.get("group") || query.get("with");
  const profile = profilePath(session.profile.username);
  const legacy = pathname === "/" ? query.get("profile")?.replace(/^@/, "") : null;
  const handle = pathname.split("/")[1];
  const ownProfile = pathname.split("/").length === 2 && (handle === profile.slice(1) || handle === profile.slice(2) || handle === `@${session.profile.username}` || handle === session.profile.username);
  const active = groupLink ? "/chats" : ownProfile || legacy === "me" || legacy === session.profile.username ? profile : pathname === "/" && !legacy ? "/" : ["/chats","/search","/notifications"].includes(pathname) ? pathname : null;
  const items = [
    { href:"/", icon:LayoutList, text:site.feed },
    { href:"/chats", icon:MessagesSquare, text:site.chat.title, count:badge.chats },
    { href:"/search", icon:Search, text:t.search },
    { href:"/notifications", icon:Bell, text:p.notifications, short:site.chat.short, count:badge.count },
    { href:profile, icon:UserRound, text:p.profile },
  ];
  return <BadgeContext.Provider value={badge}>
    <main className={chatting ? "social-shell with-chats" + (groupLink || (peer && isUuid(peer)) ? " in-thread" : "") : "social-shell"} data-theme={session.theme}>
      <aside className="social-side">
        <Link href="/" className="social-wordmark"><img src="/logo.svg" alt="" width={29} height={29} /><span>{site.feedBrand}</span></Link>
        <GlassNavigation label={t.navigation} value={active}>
          {items.map(({href,icon:Icon,text,short,count}) => <Link key={href} href={href} data-glass-option="" aria-current={active === href ? "page" : undefined}>
            {active === href && <span className="kw-segment-highlight" data-glass-highlight="" aria-hidden="true" />}
            <Icon size={20} aria-hidden="true" />
            {short ? <><span className="nav-full">{text}</span><span className="nav-short">{short}</span></> : <span>{text}</span>}
            {!!count && <small className="notice-count">{count > 99 ? "99+" : count}</small>}
          </Link>)}
        </GlassNavigation>
        <div className="social-side-footer">
          {session.languagePicker}
          <button type="button" className="sign-out" onClick={session.signOut} disabled={session.signingOut}>
            <LogOut size={18} /><span>{site.logout}</span>
          </button>
          {session.signOutError && <p className="social-error" role="alert">{session.signOutError}</p>}
        </div>
      </aside>
      {children}
    </main>
  </BadgeContext.Provider>;
}
