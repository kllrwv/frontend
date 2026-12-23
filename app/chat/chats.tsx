"use client";
import { useEffect, useLayoutEffect, useRef, useState, Fragment } from "react";
import { useRouter } from "next/navigation";
import { GroupIcon, GroupEditor, GroupInfo, JoinGroup, type Group } from "./groups";
import { isUuid } from "../lib/paths";
import { ContentDialog, type Target as ReportTarget } from "../ui/moderation";
import { BellOff, Users, Flag } from "lucide-react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, Check, CheckCheck, CircleDot, MessagesSquare, Search, SquarePen, X } from "lucide-react";
import { useSession } from "../(social)/session";
import { api, ApiError } from "../lib/api";
import { copy } from "../lib/locale";
import { postPath, profilePath } from "../lib/paths";
import { readableError, useResource } from "../profile/profile-data";
import { Verified } from "../ui/verified";
import type { Post } from "../feed/post-data";
import { Bubble, type Target } from "./actions";
import { ChatMedia, type MediaDetails } from "./media";
import { voiceNote } from "./voice-player";
import { Composer } from "./composer";
import "./chats.css";
type Person = { can_report?:boolean; id: string; name: string; verified: boolean; avatar: boolean; username: string; mine?: boolean; deleted?: boolean; allowed: boolean; last?: number };
export type Message = { author?:string; username?:string; sender?:string; moderator?:boolean; id: number; mine: boolean; seen: boolean; request: string; sent: number; localFile?:File; parent?: {name?:string; mine:boolean; text:string; post?:string; round:boolean}; body: MediaDetails & { reply?: number; reactions?: string[]; edited?:boolean; text: string; post?: string } };
type Entry = { peer: Person; last: Message; unread: number };
type GroupEntry = {peer:Group;last:Message|null;created:number;unread:number};
type Page = { peer: Person | Group; messages: Message[]; more: boolean };
function Avatar({ user }: { user: Person }) {
  return <span className="social-avatar" aria-hidden>{user.avatar ? <img src={`/api/avatars/${user.id}`} alt="" /> : Array.from(user.name)[0]}</span>;
}
function Label({ user }: { user: Pick<Person,"name"|"verified"> }) {
  const { lang } = useSession();
  return <strong><span>{user.name}</span>{user.verified && <Verified lang={lang} size={16} />}</strong>;
}
export function Shared({ id }: { id: string }) {
  const { lang } = useSession();
  const t = copy[lang].chat;
  const { data, error } = useResource<Post>("posts/" + id);
  if (!data || data.deleted) return <small>{error || data?.deleted ? t.gone : copy[lang].loading}</small>;
  return <Link className="dm-share" href={postPath(data.author.username, id)}><b>{data.author.name} · @{data.author.username}</b>
    <span>{data.body || t.post}</span></Link>;
}
function Media({ item }: { item: Message }) {
  return <ChatMedia source={item.id>0?"/api/chats/"+(item.sender?"groups/":"")+"media/"+item.id:undefined} file={item.localFile} details={item.body}/>;
}
export default function Chats({ peer, post, refresh }: { peer?: string; post?: string; refresh: () => void }) {
  const { lang } = useSession();
  const t = copy[lang].chat;
  const inbox = useResource<Entry[]>("chats");
  const [removed, setRemoved] = useState<string>();
  if (post === removed) post = undefined;
  const [revision, update] = useState(0);
  const [offline, disconnected] = useState(false);
  const [term, setTerm] = useState("");
  const [query, search] = useState("");
  const router=useRouter();
  const g=copy[lang].groups;
  const [creating,create]=useState(false);
  const groups=useResource<GroupEntry[]>(query ? null : "chats/groups");
  const [writing, compose] = useState(false);
  const [unread, filter] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const people = useResource<{ people: Person[] }>(writing || query || (!inbox.data?.length && inbox.data) ? "discover?q=" + encodeURIComponent(query) : null);
  useEffect(() => {
    const timer = setTimeout(() => search(term.trim()), 200);
    return () => clearTimeout(timer);
  }, [term]);
  useEffect(() => { setTerm(""); compose(false); filter(false); }, [peer]);
  function reload() {
    inbox.reload();
    groups.reload();
    refresh();
    update(n => n + 1);
  }
  useEffect(() => {
    function online() { disconnected(false); inbox.reload(); groups.reload(); update(n => n+1); }
    function offline() { disconnected(true); }
    window.addEventListener("kw-chats",online);
    window.addEventListener("kw-disconnected",offline);
    window.addEventListener("focus",online);
    return () => {
      window.removeEventListener("kw-chats",online);
      window.removeEventListener("kw-disconnected",offline);
      window.removeEventListener("focus",online);
    };
  }, [inbox.reload, groups.reload, refresh]);
  const entries = (inbox.error ? [] : inbox.data ?? []).filter(e => (!unread || e.unread) && !writing && (!query || [e.peer.name, "@"+e.peer.username, e.last.body.text].some(v => v.toLowerCase().includes(query.toLowerCase()))));
  const results = unread ? [] : people.data?.people.filter(p => !p.mine && !p.deleted && !entries.some(e => e.peer.id === p.id)) ?? [];
  function row(p: Person, e?: Entry) {
    const body = e?.last.body;
    const desc = body?.text || (body?.post ? t.post : body?.round ? t.round : body && voiceNote(body) ? t.voice : body?.mime?.startsWith("image") ? t.photo : body?.mime?.startsWith("video") ? t.video : t.audio);
    return <Link key={p.id} href={`/chats?with=${p.id}${post ? "&post="+post : ""}`} className="dm-contact" aria-current={p.id === peer ? "page" : undefined}>
      <Avatar user={p} /><div><Label user={p} /><span>{e ? (e.last.mine ? t.you + " · " : "") + desc : "@"+p.username}</span></div>
      {e && <aside><time>{new Date(e.last.sent * 1000).toLocaleDateString(lang,{day:"numeric",month:"short"})}</time>{e.unread > 0 ? <b>{e.unread}</b> : e.last.mine && (e.last.seen ? <CheckCheck size={16} /> : <Check size={16} />)}</aside>}
    </Link>;
  }
  function groupRow(e:GroupEntry) {
    const p=e.peer, body=e.last?.body;
    const description=body?.text || (body?.post?t.post:body?.round?t.round:body&&voiceNote(body)?t.voice:body?.mime?t.media:"");
    return <Link key={p.id} href={`/chats?group=${p.id}${post?"&post="+post:""}`} className="dm-contact" aria-current={peer==="groups/"+p.id?"page":undefined}>
      <GroupIcon room={p} name={p.name} open={p.public}/><div><strong><span>{p.name}</span>{p.verified&&<Verified lang={lang} size={16}/>}{p.muted&&<BellOff size={14}/>}</strong>
      <span>{p.requests?g.requests+" · "+p.requests:e.last?(e.last.mine?t.you:e.last.author)+" · "+description:g.members+" · "+p.count}</span></div>
      {p.allowed&&<aside><time>{new Date((e.last?.sent??e.created)*1000).toLocaleDateString(lang,{day:"numeric",month:"short"})}</time>{e.unread>0&&<b data-muted={p.muted}>{e.unread}</b>}</aside>}
    </Link>;
  }
  const rooms=groups.error?[]:groups.data??[];
  const conversations=[
    ...entries.map(e=>({time:e.last.sent,node:row(e.peer,e)})),
    ...rooms.filter(e=>e.peer.allowed&&!writing&&(!unread||e.unread)).map(e=>({time:e.last?.sent??e.created,node:groupRow(e)}))
  ].sort((a,b)=>b.time-a.time);
  const [report,setReport]=useState<ReportTarget>();
  return <>
    {report&&<ContentDialog lang={lang} targets={[report]} mode="report" close={()=>setReport(undefined)}/>}
    <section className="dm">
    {creating&&<GroupEditor close={()=>create(false)} saved={id=>{reload();router.push("/chats?group="+id+(post?"&post="+post:""));}}/>}
    <aside className="dm-list">
      <header><h1>{writing ? t.new : t.title}</h1>
        <button aria-label={g.new} title={g.new} onClick={()=>create(true)}><Users/></button>
        <button aria-pressed={unread} title={unread ? t.all : t.unread} aria-label={unread ? t.all : t.unread} onClick={() => { filter(!unread); compose(false); setTerm(""); }}><CircleDot /></button>
        <button aria-label={writing ? copy[lang].social.close : t.new} onClick={() => { compose(!writing); filter(false); setTerm(""); input.current?.focus(); }}>{writing ? <X /> : <SquarePen />}</button>
      </header>
      <label><Search size={17} /><input type="search" maxLength={100} ref={input} value={term} onChange={e => setTerm(e.target.value)} placeholder={t.find} /></label>
      {post && <p>{t.shareTo}</p>}
      {offline && <p role="status">{t.offline}</p>}
      {unread && <p>{t.unread}</p>}
      <div className="dm-scroll">
        {writing&&<button className="group-new" onClick={()=>create(true)}><Users/>{g.new}</button>}
        {conversations.map(c=>c.node)}
        {results.map(p => row(p))}
        {(inbox.error || people.error || groups.error) ? <p role="alert">{readableError(lang,inbox.error || people.error || groups.error)}</p> : !conversations.length && !results.length && !writing && <p>{!inbox.data ? copy[lang].loading : t.none}</p>}
      </div>
    </aside>
    {peer ? <Thread key={peer} peer={peer} post={post} discard={() => setRemoved(post)} revision={revision} reload={reload} report={setReport} /> :
      <div className="dm-idle"><MessagesSquare size={34} /><b>{post ? t.shareTo : t.choose}</b>{post ? <Shared id={post} /> : <button className="group-new" onClick={()=>create(true)}><Users/>{g.new}</button>}</div>}
  </section></>;
}
function Thread({ peer, post, revision, reload, discard, report }: { report:(target:ReportTarget)=>void; discard: () => void; peer: string; post?: string; revision: number; reload: () => void }) {
  const { lang } = useSession();
  const t = copy[lang].chat;
  const [info, show] = useState(false);
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      if (info) show(false);
      else search(null);
    }
    window.addEventListener("keydown",close);
    return () => window.removeEventListener("keydown",close);
  },[info]);
  const [query, search] = useState<string | null>(null);
  const [page, setPage] = useState<Page>();
  const [error, fail] = useState("");
  const [pending, setPending] = useState<Message[]>([]);
  const [bottom, setBottom] = useState(true);
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const path = "chats/" + peer;
  const router=useRouter();
  const group=peer.startsWith("groups/");
  const g=copy[lang].groups;
  const invite=group && !peer.startsWith("groups/address/") && typeof window!=="undefined" && isUuid(location.hash.slice(1)) ? location.hash.slice(1) : undefined;
  const [target,select] = useState<Target>();
  const [count,expand] = useState(50);
  const [destination,jump] = useState<number>();
  useLayoutEffect(() => {
    if (!destination || !page) return;
    if (query !== null) { search(null); return; }
    const original = document.getElementById("dm-"+destination);
    if (!original && page.more && page.messages[0]?.id > destination && !busy && !error) {
      setBusy(true);
      expand(n => n + 100);
      return;
    }
    if (busy) return;
    if (original) {
      pinned.current = false;
      original.scrollIntoView({block:"center"});
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) original.animate([{outline:"2px solid currentColor"},{outline:"2px solid transparent"}],900);
    }
    jump(undefined);
  },[destination,page,busy,query,error]);
  async function change(id:number,data:object) {
    try {
      await api(path+"/messages/"+id,data);
      reload();
    } catch (reason) { fail(readableError(lang,reason)); }
  }
  useEffect(() => {
    const request = new AbortController();
    async function load() {
      const result = await api<Page>(path+"?count="+count,undefined,request.signal,invite);
      while (result.more && result.messages.length < count) {
        const earlier = await api<Page>(path+"?before="+result.messages[0].id+"&count="+(count-result.messages.length),undefined,request.signal,invite);
        result.messages.unshift(...earlier.messages);
        result.more = earlier.more;
      }
      return result;
    }
    load().then(result => {
      if (request.signal.aborted) return;
      fail("");
      if(peer.startsWith("groups/address/") && result.peer.allowed) {
        router.replace("/chats?group="+result.peer.id);
        return;
      }
      if (invite && result.peer.allowed) history.replaceState(history.state,"",location.pathname+location.search);
      setPage(result);
      setBusy(false);
      select(current => current && result.messages.some(m => m.id === current.item.id) ? current : undefined);
    }).catch(reason => {
      if (!request.signal.aborted) {
        setBusy(false);
        fail(readableError(lang,reason));
        if (reason instanceof ApiError && reason.message !== "unavailable") setPage(undefined);
      }
    });
    return () => request.abort();
  }, [path,revision,lang,count,invite,peer,router]);
  async function earlier() {
    if (!page || busy) return;
    setBusy(true);
    expand(n => n + 50);
  }
  const last = page?.messages.findLast(m => !m.mine && !m.seen)?.id;
  useEffect(() => {
    if (!last || !bottom || query !== null) return;
    function read() {
      if (!document.hidden && document.hasFocus()) void api(path+"/read",{ through:last }).catch(() => undefined);
    }
    read();
    window.addEventListener("focus",read);
    return () => window.removeEventListener("focus",read);
  },[last,bottom,path,query,revision]);
  function scroll() {
    const el = scroller.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }
  useLayoutEffect(() => {
    scroll();
    if (!scroller.current) return;
    const observer = new ResizeObserver(scroll);
    observer.observe(scroller.current.firstElementChild!);
    return () => observer.disconnect();
  },[page,pending,info]);
  const user = page?.peer;
  const back = <Link className="dm-back" href="/chats" aria-label={t.back}><ArrowLeft /></Link>;
  if (!page || !user) return <div className="dm-idle dm-loading">{back}{error || copy[lang].loading}</div>;
  if ("count" in user && !user.allowed) return <div className="dm-idle dm-loading">{back}<JoinGroup room={user} invite={invite} refresh={reload}/></div>;
  const status = "count" in user ? user.requests ? g.requests+" · "+user.requests : (user.public?g.public:g.private)+" · "+g.members+" · "+user.count : user.last && Date.now()/1000-user.last < 120 ? t.online : "@"+user.username;
  const messages = [...page.messages, ...pending.filter(p => !page.messages.some(m => m.mine && m.request === p.request))].filter(m => !query || m.body.text.toLowerCase().includes(query.toLowerCase()));
  function date(m: Message) { return new Date(m.sent*1000).toLocaleDateString(lang,{month:"long",day:"numeric",year:"numeric"}); }
  const files = page.messages.filter(m => m.body.mime).reverse();
  return <>
    <div className="dm-thread">
      <header>{back}<button className="dm-name" onClick={() => show(!info)} aria-expanded={info}>{"count" in user?<GroupIcon room={user} name={user.name} open={user.public}/>:<Avatar user={user} />}<div><Label user={user} /><span>{status}</span></div></button>
        <button aria-label={t.search} onClick={() => search(query === null ? "" : null)}>{query === null ? <Search /> : <X />}</button></header>
      {query !== null && <label><Search size={17}/><input autoFocus type="search" placeholder={t.search} value={query} onChange={e => search(e.target.value)} /></label>}
      <div className="dm-scroll" ref={scroller} onScroll={e => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        setBottom(pinned.current);
      }}>
        <div className="dm-log">
          {page.more && <button className="dm-day" disabled={busy} onClick={earlier}>{t.earlier}</button>}
          {!messages.length && <span className="dm-day">{query ? t.none : group ? g.start : t.start}</span>}
          {messages.map((m,i) => <Fragment key={m.id || m.request}>
            {(!i || date(messages[i-1]) !== date(m)) && <time className="dm-day">{date(m)}</time>}
            <Bubble report={()=>report({kind:group?"group_message":"direct_message",id:String(m.id)})} jump={jump} item={"role" in user?{...m,moderator:user.role==="owner"||user.role==="admin"}:m} name={user.name} allowed={user.allowed} select={select} change={data => void change(m.id,data)}>
              {m.body.post && <Shared id={m.body.post} />}
              {m.body.mime && <Media item={m} />}
            </Bubble>
          </Fragment>)}
        </div>
      </div>
      {!bottom && !query && <button className="dm-bottom" aria-label={t.bottom} onClick={() => { pinned.current=true; scroll(); }}><ArrowDown /></button>}
      {error && <p role="alert">{error}</p>}
      {user.allowed ? <Composer target={target} reset={() => select(undefined)} peer={peer} post={post} discard={discard} queue={m => { search(null); pinned.current=true; setPending([m]); }} finish={m => {
        if (m) {
          setPage(old => !old || old.messages.some(item => item.id===m.id) ? old : {...old,messages:[...old.messages,m]});
        }
        reload();
        setPending([]);
      }} /> : <p>{t.restricted}</p>}
    </div>
    {info && <aside className="dm-info"><header><b>{group?g.info:t.info}</b><button aria-label={copy[lang].social.close} onClick={() => show(false)}><X /></button></header>
      {"count" in user?<GroupInfo report={()=>report({kind:"group",id:user.id})} room={user} refresh={reload} revision={revision}/>:<Link href={profilePath(user.username)} title={t.profile}><Avatar user={user} /><Label user={user} />@{user.username}</Link>}
      {!("count" in user)&&(user.can_report??page.messages.some(m=>!m.mine))&&<div className="group-tools"><button className="group-danger" onClick={()=>report({kind:"direct_chat",id:user.id})}><Flag/>{copy[lang].admin.reportDirect}</button></div>}
      <h2>{t.media}</h2>
      {!files.length && <p>{t.empty}</p>}
      <div className="dm-gallery">{files.map(m => <Media key={m.id} item={m} />)}</div>
      {page.more && <button disabled={busy} onClick={earlier}>{t.earlier}</button>}
    </aside>}
  </>;
}
