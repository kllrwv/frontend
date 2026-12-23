import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, CheckCheck, Flag, Clock3, Ellipsis, Pencil, Quote, Reply, Trash2 } from "lucide-react";
import Link from "next/link";
import { profilePath } from "../lib/paths";
import { LinkedText } from "../ui/mentions";
import { Dialog } from "../ui/dialog";
import { useSession } from "../(social)/session";
import { copy } from "../lib/locale";
import type { Message } from "./chats";
function Stamp({ item }: { item: Message }) {
  const { lang } = useSession();
  const t = copy[lang].chat;
  return <small>{item.body.edited && <span>{t.edited}</span>}{new Date(item.sent * 1000).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", hour12: false })}
    {item.mine && (item.seen ? <CheckCheck size={16} aria-label={t.read} /> : <Check size={15} aria-label={t.sent} />)}</small>;
}
export type Target = { item: Message; quote?: string; editing?: boolean };
const reactions = ["❤️","👍","🔥","😂","🥰","😮","😢","👏","👎","🤝","💯","🤔"];
export function Bubble({ item, name, allowed, select, change, jump, children, report }: {
  report: () => void;
  jump: (id:number) => void; item: Message; name: string; allowed: boolean; select: (target: Target) => void; change: (data: object) => void; children: ReactNode;
}) {
  const { lang } = useSession();
  const t = copy[lang].chat;
  const [menu, open] = useState<"actions" | "delete" | null>(null);
  const text = useRef<HTMLSpanElement>(null);
  const [quote, mark] = useState("");
  const votes = item.body.reactions ?? [];
  const own = votes[0];
  const parent = item.parent;
  useEffect(() => {
    function selected() {
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && text.current?.contains(selection.anchorNode) && text.current.contains(selection.focusNode)) mark(selection.toString().trim());
      else mark("");
    }
    document.addEventListener("selectionchange", selected);
    return () => document.removeEventListener("selectionchange", selected);
  },[]);
  function choose(action: Target) {
    open(null);
    window.getSelection()?.removeAllRanges();
    select(action);
  }
  function react(emoji: string) {
    open(null);
    change({action:"react",emoji:own === emoji ? "" : emoji});
  }
  return <article id={"dm-"+item.id} className={item.mine ? "mine" : ""} onContextMenu={e => {
    if (!item.id || (e.target as Element).closest("a,video,audio,input")) return;
    if ((e.target as Element).closest(".dm-text") && matchMedia("(pointer:coarse)").matches) return;
    e.preventDefault();
    if (!quote) open("actions");
  }}>
    {!item.mine && item.author && item.username && <Link className="group-author" href={profilePath(item.username)}>{item.author}</Link>}
    {!!item.body.reply && <button className="dm-reference" disabled={!parent} onClick={() => jump(item.body.reply!)}>{parent ? <><b>{parent.mine ? t.you : parent.name ?? name}</b><span>{parent.text || (parent.post ? t.post : parent.round ? t.round : t.media)}</span></> : t.unavailable}</button>}
    {children}
    {item.body.text && <span className="dm-text" ref={text}><LinkedText value={item.body.text} groupsOnly /></span>}
    {item.id ? <Stamp item={item} /> : <small role="status" aria-label={t.sending}><Clock3 size={15}/></small>}
    {item.id > 0 && <button type="button" className="dm-dots" aria-label={t.actions} onClick={() => open("actions")}><Ellipsis /></button>}
    {allowed && item.id > 0 && quote && <button className="dm-quote" onPointerDown={e => e.preventDefault()} onClick={() => choose({item,quote})}><Quote />{t.quote}</button>}
    {votes.some(Boolean) && <div className="dm-emotes">{[...new Set(votes)].map(emoji => emoji && <button disabled={!allowed} key={emoji} aria-pressed={emoji===own} onClick={() => react(emoji)}>{emoji}{votes.filter(v=>v===emoji).length>1 && " "+votes.filter(v=>v===emoji).length}</button>)}</div>}
    {menu && <Dialog title={menu==="delete" ? t.confirm : t.item} closeLabel={copy[lang].social.close} close={() => open(null)} className="dm-menu">
      {menu==="delete" ? <>
        <button onClick={() => { open(null); change({action:"hide"}); }}>{t.hide}</button>
        {(!item.author || item.mine || item.moderator) && <button className="dm-danger" onClick={() => { open(null); change({action:"delete"}); }}><Trash2 />{item.author ? copy[lang].groups.all : t.both}</button>}
      </> : <>
        {allowed && <><div className="dm-palette">{reactions.map(emoji => <button key={emoji} aria-pressed={emoji===own} onClick={() => react(emoji)}>{emoji}</button>)}</div>
          <button onClick={() => choose({item})}><Reply />{t.reply}</button>
          {item.mine && <button onClick={() => choose({item,editing:true})}><Pencil />{t.edit}</button>}</>}
        {!item.mine && <button className="dm-danger" onClick={()=>{open(null);report();}}><Flag/>{copy[lang].admin.fileReport}</button>}
        <button className="dm-danger" onClick={() => open("delete")}><Trash2 />{t.delete}</button>
      </>}
    </Dialog>}
  </article>;
}
