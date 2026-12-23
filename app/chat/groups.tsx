import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Flag, Camera, X, Bell, BellOff, Check, Copy, Ellipsis, Globe2, Link2Off, LockKeyhole, LogOut, Pencil, Plus, Search, Trash2, UserPlus, Users } from "lucide-react";
import { useSession } from "../(social)/session";
import { api } from "../lib/api";
import { copy } from "../lib/locale";
import { isGroupSlug, profilePath } from "../lib/paths";
import { readableError, useResource } from "../profile/profile-data";
import { Verified } from "../ui/verified";
import { Dialog } from "../ui/dialog";
type Role = "pending" | "owner" | "admin" | "member" | "banned";
type Member = { id:string; name:string; username:string; avatar:boolean; mine:boolean; role:Role };
export type Group = { verified:boolean; aliases:string[]; id:string; avatar:string|null; slug:string|null; name:string; public:boolean; description:string; count:number; requests:number; pending:boolean; approval:boolean; role:Role|null; muted:boolean; allowed:boolean };
export function GroupIcon({name,open,room,invite,preview,editing}:{name:string;open:boolean;room?:Group;invite?:string;preview?:string;editing?:boolean}) {
  const url=room?.avatar?`/api/chats/groups/${room.id}/avatar?v=${room.avatar}${!room.allowed&&room.slug?"&slug="+room.slug:""}`:"";
  const [protectedPhoto,setProtected]=useState("");
  useEffect(()=>{
    if(!invite||!url) return;
    const controller=new AbortController();
    let src="";
    fetch(url,{headers:{"x-group-invite":invite},signal:controller.signal}).then(async response=>{
      if(!response.ok) return;
      const data=await response.blob();
      if(controller.signal.aborted)return;
      src=URL.createObjectURL(data);
      setProtected(src);
    }).catch(()=>{});
    return ()=>{controller.abort();if(src) URL.revokeObjectURL(src);setProtected("");};
  },[url,invite]);
  const source=preview??(invite?protectedPhoto:url);
  const hue = Array.from(name).reduce((h,c) => (h*31+c.codePointAt(0)!)%360,198);
  return <span className="group-icon" aria-hidden style={{background:`linear-gradient(145deg,hsl(${hue} 65% 62%),hsl(${hue+32} 61% 36%))`}}>
    {source?<img src={source} alt=""/>:Array.from(name.trim())[0] || <Users/>}<i>{editing?<Camera/>:open ? <Globe2/> : <LockKeyhole/>}</i>
  </span>;
}
export function GroupEditor({room,close,saved}:{room?:Group;close:()=>void;saved:(id:string)=>void}) {
  const {lang}=useSession();
  const site=copy[lang], t=site.groups;
  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState<string>();
  const [remove,setRemove]=useState(false);
  const [slug,setSlug]=useState(room?.slug??"");
  useEffect(()=>{
    if(!file){setPreview(undefined);return;}
    const url=URL.createObjectURL(file);
    setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  const [name,setName]=useState(room?.name ?? "");
  const [approval,setApproval]=useState(room?.approval??false);
  const [open,visibility]=useState(room?.public ?? false);
  const [busy,working]=useState(false);
  const [error,fail]=useState("");
  const changedLink=room&&(room.public!==open||(open&&room.slug!==slug));
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !name.trim() || (open&&!isGroupSlug(slug))) return;
    working(true);
    const data={action:room?"update":undefined,slug:open?slug:null,name:name.trim(),public:open,approval,description:new FormData(e.currentTarget).get("description")};
    try {
      const form=new FormData();
      form.set("data",JSON.stringify(data));
      if(file) form.set("avatar",file);
      else if(remove) form.set("remove_avatar","true");
      const body=file||remove?form:data;
      if(room) await api("chats/groups/"+room.id+"/manage",body);
      const id=room?.id ?? (await api<{id:string}>("chats/groups",body)).id;
      saved(id);
      close();
    } catch(reason) { fail(readableError(lang,reason)); working(false); }
  }
  return <Dialog title={room?t.edit:t.new} className="group-modal" close={close} closeLabel={site.social.close}>
    <form onSubmit={save}>
      <div className="group-title">
        <label className="group-upload" title={t.photo}>
          <GroupIcon editing name={name} open={open} room={remove?undefined:room} preview={preview}/>
          <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={t.photo} disabled={busy} onChange={e=>{
            const selected=e.target.files?.[0];
            e.target.value="";
            if(!selected)return;
            if(selected.size>5*1024*1024 || !["image/jpeg","image/png","image/webp"].includes(selected.type)) {fail(site.errors.avatar_invalid);return;}
            fail("");setFile(selected);setRemove(false);
          }}/>
        </label>
        <label><input autoFocus required maxLength={64} value={name} onChange={e=>setName(e.target.value)} aria-label={t.name} placeholder={t.name}/></label></div>
      {(file||room?.avatar&&!remove)&&<button type="button" className="group-clear-photo" onClick={()=>{setFile(null);setRemove(true);fail("");}}>{site.profiles.removeAvatar}</button>}
      <label><textarea name="description" rows={2} maxLength={240} defaultValue={room?.description} placeholder={t.about} aria-label={t.about}/></label>
      <div className="group-visibility">{([false,true]).map(value=><button type="button" key={String(value)} aria-pressed={open===value} onClick={()=>visibility(value)}>
        {value?<Globe2/>:<LockKeyhole/>}{value?t.public:t.private}
      </button>)}</div>
      {open&&<div className="group-link-field">
        <label><span>killerwave.xyz/group/</span><input required aria-label={t.address} autoCapitalize="none" autoComplete="off" maxLength={32} spellCheck={false}
          value={slug} placeholder={t.address} onChange={e=>{fail("");setSlug(e.target.value.trim().toLowerCase());}}/></label>
        {(!isGroupSlug(slug))&&<p>{site.errors.group_address}</p>}
      </div>}
      <p>{open?(approval?t.approvalHint:t.publicHint):t.privateHint} {t.historyHint}</p>
      <button type="button" className="group-approval" role="switch" aria-checked={approval} onClick={()=>setApproval(!approval)}>{t.approval}<span/></button>
      {!!room?.requests&&(!approval||changedLink)&&<p>{t.resetRequests}</p>}
      {changedLink && <p>{t.changing}</p>}
      {error && <p role="alert">{error}</p>}
      <button className="group-primary" disabled={!name.trim()||busy||(open&&!isGroupSlug(slug))}>{room?site.chat.save:t.create}</button>
    </form>
  </Dialog>;
}
export function JoinGroup({room,invite,refresh}:{room:Group;invite?:string;refresh:()=>void}) {
  const {lang}=useSession(), t=copy[lang].groups;
  const [error,fail]=useState("");
  const [busy,working]=useState(false);
  return <div className="group-join">
    <GroupIcon room={room} invite={invite} name={room.name} open={room.public}/><h2>{room.name}{room.verified && <Verified lang={lang} size={19}/>}</h2>
    <span>{room.public?t.public:t.private} · {t.members} · {room.count}</span>
    {room.description && <p>{room.description}</p>}
    {room.pending&&<p role="status">{t.waiting}</p>}
    <button className="group-primary" disabled={busy} onClick={async()=>{
      working(true);fail("");
      try {
        await api("chats/groups/"+room.id+"/manage",{action:room.pending?"cancel":"join",invite,slug:room.slug});
        refresh();
      } catch(reason){fail(readableError(lang,reason));}
      finally{working(false);}
    }}><Users/>{room.pending?t.cancelRequest:room.approval?t.request:t.join}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
type Command="leave"|"delete"|"ban"|"transfer"|"rotate";
export function GroupInfo({room,refresh,revision,report}:{report:()=>void;room:Group;refresh:()=>void;revision:number}) {
  const {lang}=useSession();
  const site=copy[lang], t=site.groups;
  const router=useRouter();
  const path="chats/groups/"+room.id;
  const members=useResource<{people:Member[];invite?:string}>(path+"/members");
  const [edit,editing]=useState(false);
  const [adding,add]=useState(false);
  const [selected,pick]=useState<Member>();
  const [confirm,ask]=useState<Command>();
  const [term,input]=useState("");
  const [query,search]=useState("");
  const [busy,working]=useState(false);
  const [error,fail]=useState("");
  const [copied,mark]=useState(false);
  const [fallback,setFallback]=useState("");
  const owner=room.role==="owner", admin=owner||room.role==="admin";
  const people=members.data?.people ?? [];
  const results=useResource<{people:Member[]}>(adding&&query?"discover?q="+encodeURIComponent(query):null);
  const matches=results.data?.people.filter(p=>!p.mine&&!people.some(m=>m.id===p.id)) ?? [];
  const link=location.origin+(room.public?"/group/"+room.slug:"/chats?group="+room.id+"#"+members.data?.invite);
  useEffect(()=>{const timer=setTimeout(()=>search(term.trim()),220);return ()=>clearTimeout(timer);},[term]);
  useEffect(()=>{if(revision)members.reload();},[revision,members.reload]);
  useEffect(()=>{mark(false);setFallback("");},[link]);
  async function manage(action:string,data:object={}) {
    if (busy) return;
    working(true);fail("");
    try {
      await api(path+"/manage",{action,...data});
      pick(undefined);ask(undefined);add(false);input("");
      if(action==="leave"||action==="delete") router.replace("/chats");
      refresh();
    }catch(reason){fail(readableError(lang,reason));}
    finally{working(false);}
  }
  function person(p:Member,adding=false) {
    return <div key={p.id} className="group-member">
      <Link href={profilePath(p.username)}><span className="social-avatar">{p.avatar?<img src={"/api/avatars/"+p.id} alt=""/>:Array.from(p.name)[0]}</span>
        <div><b>{p.name}</b><span>@{p.username}{(p.role==="admin"||p.role==="owner") && " · "+t[p.role]}</span></div>
      </Link>
      {p.role==="pending"?<>
        <button disabled={busy} aria-label={t.approve+" @"+p.username} title={t.approve} onClick={()=>void manage("approve",{account:p.id})}><Check/></button>
        <button disabled={busy} aria-label={t.decline+" @"+p.username} title={t.decline} onClick={()=>void manage("decline",{account:p.id})}><X/></button>
      </>:adding?<button disabled={busy} aria-label={t.add+" @"+p.username} onClick={()=>void manage("add",{account:p.id})}><Plus/></button>:
        admin&&!p.mine&&p.role!=="owner"&&(owner||p.role!=="admin")&&<button aria-label={t.manage+" @"+p.username} onClick={()=>{fail("");pick(p);}}><Ellipsis/></button>}
    </div>;
  }
  const close=()=>{ask(undefined);pick(undefined);add(false);fail("");input("");};
  const alert=error&&<p role="alert">{error}</p>;
  return <div className="group-panel">
    <div className="group-heading"><GroupIcon room={room} name={room.name} open={room.public}/><strong>{room.name}{room.verified && <Verified lang={lang} size={17}/>}</strong><span>{room.public?t.public:t.private} · {room.count}</span>
      {room.slug&&<span>killerwave.xyz/group/{room.slug}</span>}
      {!!room.aliases?.length&&<details className="group-addresses">
        <summary>{site.admin.chatAliases} · {room.aliases.length}</summary>
        {room.aliases.map(address=><Link key={address} prefetch={false} href={"/group/"+address}>killerwave.xyz/group/{address}</Link>)}
      </details>}
      {room.description && <p>{room.description}</p>}
    </div>
    <div className="group-tools">
      {admin&&!room.public&&<button onClick={()=>{fail("");add(true);}}><UserPlus/>{t.add}</button>}
      {(room.public||admin)&&<button disabled={!room.public&&!members.data?.invite} onClick={async()=>{
        try{await navigator.clipboard.writeText(link);mark(true);setTimeout(()=>mark(false),2200);}catch{setFallback(link);}
      }}>{copied?<Check/>:<Copy/>}{copied?t.copied:t.link}</button>}
      {fallback&&<input aria-label={t.link} readOnly value={fallback} onFocus={e=>e.target.select()}/>}
      {admin&&!room.public&&<button onClick={()=>ask("rotate")}><Link2Off/>{t.rotate}</button>}
      <button disabled={busy} onClick={()=>void manage("mute",{enabled:!room.muted})}>{room.muted?<Bell/>:<BellOff/>}{room.muted?t.unmute:t.mute}</button>
      {!owner&&<button className="group-danger" onClick={report}><Flag/>{site.admin.reportGroup}</button>}
      {owner&&<button onClick={()=>editing(true)}><Pencil/>{t.edit}</button>}
    </div>
    {!adding&&!selected&&!confirm&&alert}
    {admin&&room.requests>0&&<><h2>{t.requests} · {room.requests}</h2>{people.filter(p=>p.role==="pending").map(p=>person(p))}</>}
    <h2>{t.members} · {room.count}</h2>
    {members.error?<p role="alert">{readableError(lang,members.error)}</p>:people.filter(p=>p.role!=="banned"&&p.role!=="pending").map(p=>person(p))}
    {admin&&people.some(p=>p.role==="banned")&&<><h2>{t.banned}</h2>{people.filter(p=>p.role==="banned").map(p=>person(p))}</>}
    <div className="group-tools"><button className="group-danger" onClick={()=>ask(owner?"delete":"leave")}>{owner?<Trash2/>:<LogOut/>}{owner?t.delete:t.leave}</button></div>
    {edit&&owner&&<GroupEditor room={room} close={()=>editing(false)} saved={refresh}/>}
    {adding&&admin&&!room.public&&<Dialog title={t.add} close={close} closeLabel={site.social.close} className="group-modal">
      <label><Search size={18}/><input type="search" maxLength={100} placeholder={site.chat.find} autoFocus value={term} onChange={e=>{input(e.target.value);fail("");}}/></label>
      {alert||<p>{t.inviteHint}</p>}
      {results.error?<p role="alert">{readableError(lang,results.error)}</p>:query&&results.data&&!matches.length?<p>{site.chat.none}</p>:matches.map(p=>person(p,true))}
    </Dialog>}
    {selected&&!confirm&&<Dialog title={"@"+selected.username} close={close} closeLabel={site.social.close} className="group-modal">
      <div className="group-tools">
        {selected.role==="banned"?<button disabled={busy} onClick={()=>void manage("unban",{account:selected.id})}>{t.unban}</button>:<>
          {owner&&<><button disabled={busy} onClick={()=>void manage(selected.role==="admin"?"demote":"promote",{account:selected.id})}>{selected.role==="admin"?t.demote:t.promote}</button>
          <button onClick={()=>ask("transfer")}>{t.transfer}</button></>}
          <button className="group-danger" onClick={()=>ask("ban")}>{t.ban}</button>
        </>}
      </div>{alert}
    </Dialog>}
    {confirm&&<Dialog title={t[confirm]+" · "+(selected?"@"+selected.username:room.name)} close={close} closeLabel={site.social.close} className="group-modal">
      <p>{t[`${confirm}Hint` as const]} {confirm==="rotate"&&room.requests>0&&t.resetRequests}</p>{alert}
      <button className="group-primary group-destructive" disabled={busy} onClick={()=>void manage(confirm,{account:selected?.id})}>{t[confirm]}</button>
    </Dialog>}
  </div>;
}
