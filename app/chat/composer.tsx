import { GlassControl } from "../ui/glass";
import { useEffect, useRef, useState } from "react";
import { ChatMedia, type MediaDetails } from "./media";
import { recordingWave, timeCode, Waveform } from "./voice-player";
import type { Target } from "./actions";
import { Check, Mic, Paperclip, Send, Square, Video, X } from "lucide-react";
import { useSession } from "../(social)/session";
import { api } from "../lib/api";
import { copy } from "../lib/locale";
import { readableError } from "../profile/profile-data";
import { Shared, type Message } from "./chats";
const limit = 12 * 1024 * 1024;
type Upload = {file:File;round:boolean;voice?:boolean;duration_ms?:number;waveform?:number[]};
function details(upload?:Upload):MediaDetails {
  return {mime:upload?.file.type,title:upload?.file.name,round:upload?.round??false,voice:upload?.voice,duration_ms:upload?.duration_ms,waveform:upload?.waveform};
}
export function Composer({ target, reset, peer, post, queue, finish, discard }: { target?: Target; reset: () => void; discard: () => void; peer: string; post?: string; queue: (item: Message) => void; finish: (item?: Message) => void }) {
  const { lang } = useSession();
  const t = copy[lang].chat;
  const [draft, setDraft] = useState("");
  const [revision, revise] = useState("");
  const editing = target?.editing;
  const text = editing ? revision : draft;
  const setText = editing ? revise : setDraft;
  const [upload, attach] = useState<Upload>();
  const [error, fail] = useState("");
  const [sending, setBusy] = useState(false);
  const [asking, ask] = useState(false);
  const [seconds, tick] = useState(0);
  const [levels,setLevels] = useState<number[]>([]);
  const samples = useRef<number[]>([]);
  const [recording, setRecorder] = useState<MediaRecorder>();
  const camera = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const request = useRef("");
  const current = useRef<MediaRecorder | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current=false; stop(true); };
  },[]);
  useEffect(() => { request.current = ""; }, [text,upload,post,target]);
  useEffect(() => {
    if (target?.editing) revise(target.item.body.text);
    if (target) field.current?.focus();
    fail("");
  },[target]);
  useEffect(() => {
    if (!recording) return;
    if (camera.current) camera.current.srcObject=recording.stream;
    let context:AudioContext|undefined;
    let meter:ReturnType<typeof setInterval>|undefined;
    if (!recording.stream.getVideoTracks().length && typeof AudioContext!=="undefined") {
      try {
        context=new AudioContext();
        const source=context.createMediaStreamSource(recording.stream);
        const analyser=context.createAnalyser();
        analyser.fftSize=1024;
        source.connect(analyser);
        const values=new Uint8Array(analyser.fftSize);
        void context.resume().catch(()=>undefined);
        meter=setInterval(()=>{
          analyser.getByteTimeDomainData(values);
          const peak=values.reduce((max,value)=>Math.max(max,Math.abs(value-128)/128),0);
          const level=Math.round(Math.sqrt(peak)*100);
          samples.current.push(level);
          setLevels(samples.current.slice(-32));
        },100);
      } catch { if(context) void context.close().catch(()=>undefined); }
    }
    const interval = setInterval(() => tick(n => n+1),1000);
    const timer = setTimeout(() => stop(false),60_000);
    return () => { clearInterval(interval); clearTimeout(timer); clearInterval(meter); if(context?.state!=="closed") void context?.close().catch(()=>undefined); };
  },[recording]);
  function stop(cancel: boolean) {
    const recorder = current.current;
    if (!recorder) return;
    if (cancel) {
      current.current = null;
      recorder.onstop = null;
      recorder.ondataavailable = null;
      recorder.onerror = null;
      recorder.stream.getTracks().forEach(track => track.stop());
      if (recorder.state !== "inactive") {
        try { recorder.stop(); } catch {}
      }
      if (mounted.current) { setRecorder(undefined); ask(false); }
    } else if (recorder.state !== "inactive") {
      ask(true);
      try { recorder.stop(); }
      catch { stop(true); fail(t.recordFailed); }
    }
  }
  function captureError(reason: unknown) {
    const name = reason instanceof Error ? reason.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") return t.denied;
    if (name === "NotFoundError" || name === "DevicesNotFoundError") return t.recordMissing;
    if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return t.recordDevice;
    if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError") return t.recordMissing;
    return t.recordFailed;
  }
  async function record(round: boolean) {
    if (asking || current.current) return;
    fail("");
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      fail(t.recordUnsupported);
      return;
    }
    ask(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: round ? { facingMode: {ideal:"user"}, width:{ideal:480}, height:{ideal:480}, frameRate:{ideal:24,max:30} } : false });
    } catch (reason) {
      if (mounted.current) { fail(captureError(reason)); ask(false); }
      return;
    }
    if (!mounted.current) { stream.getTracks().forEach(track => track.stop()); return; }
    const types = round
      ? ["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/webm;codecs=vp8,opus","video/mp4","video/webm"]
      : ["audio/mp4;codecs=mp4a.40.2","audio/webm;codecs=opus","audio/mp4","audio/webm","audio/ogg;codecs=opus","audio/ogg"];
    const choices = types.filter(type => typeof MediaRecorder.isTypeSupported !== "function" || MediaRecorder.isTypeSupported(type));
    const bitrates: MediaRecorderOptions = round ? {videoBitsPerSecond:900000,audioBitsPerSecond:96000} : {audioBitsPerSecond:96000};
    const options: MediaRecorderOptions[] = [
      ...choices.map(mimeType => ({...bitrates,mimeType})),
      ...choices.map(mimeType => ({mimeType})),
      bitrates, {}
    ];
    for (const option of options) {
      if (!stream.active) break;
      let recorder: MediaRecorder;
      try { recorder = new MediaRecorder(stream,option); }
      catch { continue; }
      const chunks: Blob[] = [];
      let bytes = 0;
      const started = performance.now();
      recorder.ondataavailable = event => {
        if (event.data.size) {
          chunks.push(event.data);
          bytes += event.data.size;
          if (bytes > limit && current.current === recorder && recorder.state === "recording") stop(false);
        }
      };
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach(track => track.stop());
        if (current.current !== recorder) return;
        current.current = null;
        if (!mounted.current) return;
        setRecorder(undefined);
        ask(false);
        const mime = (chunks[0]?.type || recorder.mimeType || option.mimeType || "").split(";")[0].toLowerCase().trim();
        const allowed = round ? ["video/mp4","video/webm"] : ["audio/mp4","audio/webm","audio/ogg"];
        if (!allowed.includes(mime)) { fail(t.recordUnsupported); return; }
        const ext = mime === "audio/mp4" ? "m4a" : mime.split("/")[1];
        const file = new File(chunks,"note."+ext,{type:mime});
        if (!file.size || file.size > limit) fail(file.size ? t.size : t.recordEmpty);
        else attach({ file,round,voice:!round,duration_ms:Math.max(1,Math.min(120000,Math.round(performance.now()-started))),waveform:round?undefined:recordingWave(samples.current) });
      };
      recorder.onerror = event => {
        if (current.current !== recorder) return;
        const reason = (event as Event & {error?: DOMException}).error;
        stop(true);
        fail(captureError(reason));
      };
      try {
        recorder.start(1000);
        current.current = recorder;
        samples.current=[];
        setLevels([]);
        tick(0);
        setRecorder(recorder);
        ask(false);
        return;
      } catch {
        recorder.onstop = null;
        recorder.ondataavailable = null;
        recorder.onerror = null;
      }
    }
    stream.getTracks().forEach(track => track.stop());
    if (mounted.current) { fail(t.recordUnsupported); ask(false); }
  }
  function clearPost() {
    window.history.replaceState(null,"",peer.startsWith("groups/")?"/chats?group="+peer.slice(7):"/chats?with="+peer);
    discard();
  }
  const share = editing ? undefined : post;
  const ready = editing ? text.trim() !== target.item.body.text && !!(text.trim() || target.item.body.mime || target.item.body.post) : !!(text.trim() || upload || share);
  async function send() {
    if (!ready || recording || sending || asking) return;
    if (editing) {
      setBusy(true);
      fail("");
      try {
        await api("chats/"+peer+"/messages/"+target.item.id,{ action:"edit",text });
        reset();
        finish();
      } catch (reason) { fail(readableError(lang,reason)); }
      finally { setBusy(false); }
      return;
    }
    const form=new FormData();
    if (target) {
      form.set("reply",String(target.item.id));
      if (target.quote) form.set("quote",target.quote);
    }
    request.current ||= crypto.randomUUID();
    form.set("request",request.current);
    form.set("text",text);
    if (share) form.set("post",share);
    if (upload) {
      form.set("file",upload.file);
      form.set("round",String(upload.round));
      if(upload.voice) form.set("voice","true");
      if(upload.duration_ms) form.set("duration_ms",String(upload.duration_ms));
      if(upload.waveform?.length) form.set("waveform",JSON.stringify(upload.waveform));
    }
    setBusy(true);
    fail("");
    queue({ id:0,mine:true,seen:false,request:request.current,sent:Date.now()/1000,localFile:upload?.file,body:{ text,post:share,...details(upload) } });
    try {
      const result=await api<Message>("chats/"+peer,form);
      finish(result);
      if (!mounted.current) return;
      reset();
      if (share) clearPost();
      request.current="";
      setText("");
      attach(undefined);
      field.current?.focus();
    } catch (reason) { finish(); fail(t.failed+" · "+readableError(lang,reason)); }
    finally { setBusy(false); }
  }
  const cancel=copy[lang].social.cancel;
  return <form onSubmit={e => { e.preventDefault(); void send(); }}>
    {error && <p role="alert">{error}</p>}
    {asking && !recording && <p role="status">{t.recordWaiting}</p>}
    {target && <div className="dm-preview">
      <div className="dm-share"><b>{editing ? t.edit : target.quote ? t.quote : t.reply}</b><span>{target.quote || target.item.body.text || (target.item.body.post ? t.post : t.media)}</span></div>
      <button type="button" aria-label={cancel} onClick={reset} disabled={sending}><X /></button>
    </div>}
    {share && <div className="dm-preview"><Shared id={share}/><button type="button" disabled={sending} onClick={clearPost} aria-label={cancel}><X /></button></div>}
    {!editing && upload && <div className="dm-preview"><ChatMedia file={upload.file} details={details(upload)}/><button type="button" disabled={sending} onClick={() => attach(undefined)} aria-label={cancel}><X /></button></div>}
    {recording ? <div className="dm-recording">
      {recording.stream.getVideoTracks().length>0 && <div className="dm-recording-camera"><video ref={camera} autoPlay muted playsInline/></div>}
      <div className="dm-controls dm-recording-controls">
        <button type="button" aria-label={cancel} onClick={() => stop(true)}><X/></button>
        <div className="dm-recording-clock"><span className="dm-recording-dot" aria-hidden="true"/><time>{timeCode(seconds)}</time></div>
        {!recording.stream.getVideoTracks().length && <Waveform samples={levels} progress={1}/>}
        <button className="dm-recording-stop" type="button" aria-label={t.stop} disabled={asking} onClick={() => stop(false)}><Square size={18} fill="currentColor"/></button>
      </div>
    </div> : <div className="dm-controls">
      <input hidden ref={input} type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/webm,audio/x-m4a" onChange={e => {
        const file=e.target.files?.[0];
        e.target.value="";
        if (!file) return;
        fail(file.size>limit ? t.size : "");
        if (file.size<=limit) attach({file,round:false});
      }} />
      {!editing && <button type="button" aria-label={t.attach} disabled={sending || asking} onClick={() => input.current?.click()}><Paperclip /></button>}
      <textarea rows={1} placeholder={t.message} aria-label={t.message} maxLength={4000} ref={field} readOnly={sending} value={text} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer:fine)").matches) { e.preventDefault(); void send(); } }} />
      {editing ? <GlassControl className="dm-send" aria-label={t.save} disabled={sending || !ready}><Check /></GlassControl> : ready ? <GlassControl className="dm-send" aria-label={t.send} disabled={sending}><Send /></GlassControl> : <>
        <button type="button" disabled={asking} title={t.voice} aria-label={t.voice} onClick={() => record(false)}><Mic /></button>
        <button type="button" disabled={asking} title={t.round} aria-label={t.round} onClick={() => record(true)}><Video /></button>
      </>}
    </div>}
  </form>;
}
