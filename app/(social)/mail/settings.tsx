"use client";
import { useState } from "react";
import { ArrowLeft, ArrowUpRight, Inbox, Mail } from "lucide-react";
import "./mail.css";
import { api } from "../../lib/api";
import { copy, type Lang } from "../../lib/locale";
import { readableError, useResource } from "../../profile/profile-data";
import { useSession } from "../session";
type Mailbox = { id: string; local_part: string };
type Device = { id: string; description: string };
const host = "mail.killerwave.xyz";
export function MailSettings({ state }: { state?: string }) {
  const { lang } = useSession();
  const t = copy[lang].mail;
  const list = useResource<Mailbox[]>("mail");
  return <main className="mail-portal">
    <div className="mail-portal-inner">
      <a className="mail-portal-back" href={state ? "https://" + host + "/" : "/"}><ArrowLeft size={16} aria-hidden="true" />{state ? t.webmail : t.back}</a>
      <header className="mail-portal-heading">
        <span className="mail-portal-icon"><Mail size={24} aria-hidden="true" /></span>
        <div><h1>{state ? t.pick : t.title}</h1>{state && <p>{t.pickHint}</p>}</div>
      </header>
      {list.error ? <p role="alert">{readableError(lang, list.error)}</p> : !list.data ? <p role="status">{copy[lang].loading}</p> :
        list.data.length ? list.data.map(row => <MailboxCard key={row.id} row={row} state={state} lang={lang} />) :
          <p className="mail-portal-empty">{state ? t.emptyPick : t.empty}</p>}
    </div>
  </main>;
}
function MailboxCard({ row, state, lang }: { row: Mailbox; state?: string; lang: Lang }) {
  const t = copy[lang].mail;
  const address = row.local_part + "@killerwave.xyz";
  const path = "mail/" + row.id + "/devices";
  const devices = useResource<Device[]>(path);
  const [label, setLabel] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await action(); devices.reload(); }
    catch (cause) { setError(readableError(lang, cause)); }
    finally { setBusy(false); }
  }
  return <section className="mail-portal-box">
    <div className="mail-portal-address">
      <Inbox size={20} aria-hidden="true" />
      <h2>{address}</h2>
      <a className="mail-portal-open" href={state ? "/api/mail/" + row.id + "/start?state=" + state : "https://" + host + "/?_kw_pick=1"}>{t.open}<ArrowUpRight size={16} aria-hidden="true" /></a>
    </div>
    <details>
      <summary>{t.clients}</summary>
      <div className="settings-stack">
        <p>{t.clientHint}</p>
        <p><code>imap · {host} · 993 · ssl/tls</code><br/><code>smtp · {host} · 465 · ssl/tls</code></p>
        <p>{t.login} <code>{address}</code></p>
        <form className="settings-stack" onSubmit={event => {
          event.preventDefault();
          void run(async () => {
            const value = await api<{secret:string}>(path, { label });
            setSecret(value.secret);
            setLabel("");
          });
        }}>
          <label>{t.device}<input value={label} onChange={event => setLabel(event.target.value)} required maxLength={64} /></label>
          <button type="submit" className="social-primary" disabled={busy}>{t.create}</button>
        </form>
        {secret && <div role="status"><p>{t.once}</p><code>{secret}</code>{" "}
          <button type="button" className="social-secondary" onClick={() => setSecret("")}>{t.hide}</button></div>}
        {devices.data?.map(device => <div key={device.id} className="settings-row">
          <span>{device.description}</span>
          <button type="button" className="social-secondary" disabled={busy} onClick={() => {
            if (window.confirm(t.confirmRevoke)) void run(() => api(path + "/" + encodeURIComponent(device.id) + "/revoke", {}));
          }}>{t.revoke}</button>
        </div>)}
        {(error || devices.error != null) && <p role="alert">{error || readableError(lang, devices.error)}</p>}
      </div>
    </details>
  </section>;
}
