"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { AudioLines, Maximize, Minus, Pause, Play, Plus, Volume2, VolumeX, X } from "lucide-react";
import { copy, type Lang } from "../lib/locale";
export type Attachment = { position: number; kind: "image" | "video" | "audio"; title: string; deleted?: boolean };
const mib = 1024 * 1024;
const LIMITS: Record<string, number> = {
  "image/jpeg": 5, "image/png": 5, "image/webp": 5,
  "video/mp4": 64, "video/webm": 64,
  "audio/mpeg": 16, "audio/mp3": 16, "audio/mp4": 16, "audio/x-m4a": 16,
  "audio/ogg": 16, "audio/wav": 16, "audio/x-wav": 16, "audio/vnd.wave": 16,
};
export const fileAccept = Object.keys(LIMITS).join(",");
export function validAttachments(files: File[]) {
  return files.length <= 4 && files.every(file => file.size > 0 && file.size <= (LIMITS[file.type] ?? 0) * mib)
    && files.reduce((sum, file) => sum + file.size, 0) <= 96 * mib;
}
function timeCode(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
export function MediaPlayer({ source, kind, title, lang }: {
  source: string; kind: "video" | "audio"; title: string; lang: Lang;
}) {
  const t = copy[lang].social;
  const element = useRef<HTMLMediaElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [error, setError] = useState(false);
  const video = kind === "video";
  const label = title || t[kind];
  function syncDuration() {
    const media = element.current;
    const seconds = media?.duration ?? 0;
    setDuration(Number.isFinite(seconds) ? seconds : media?.seekable.length ? media.seekable.end(media.seekable.length-1) : 0);
  }
  function toggle() {
    const media = element.current;
    if (!media) return;
    if (media.paused) {
      setError(false);
      void media.play().catch(cause => { if (cause?.name !== "AbortError") setError(true); });
    } else media.pause();
  }
  async function fullscreen() {
    const media = element.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (frame.current?.requestFullscreen) await frame.current.requestFullscreen();
      else media?.webkitEnterFullscreen?.();
    } catch {
      media?.webkitEnterFullscreen?.();
    }
  }
  const events = {
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onEnded: () => setPlaying(false),
    onVolumeChange: () => setMuted(element.current?.muted ?? false),
    onDurationChange: syncDuration,
    onTimeUpdate: () => { setPosition(element.current?.currentTime ?? 0); syncDuration(); },
    onError: () => { setPlaying(false); setError(true); },
  };
  const transport = playing ? <Pause size={18} /> : <Play size={18} />;
  const seekValue = duration ? Math.min(duration, position) : 0;
  return <div className={`media-player media-${kind}`} ref={frame} role="group" aria-label={label}>
    {video ? <div className="video-stage">
      <video ref={node => { element.current = node; }} src={source} preload="metadata" playsInline aria-label={label} {...events} />
      <button type="button" className="video-toggle" onClick={toggle} aria-label={playing ? t.pause : t.play} data-playing={playing}>
        <span>{transport}</span>
      </button>
    </div> : <>
      <audio ref={node => { element.current = node; }} src={source} preload="none" {...events} />
      <div className="audio-title"><AudioLines size={22} aria-hidden="true" /><strong>{label}</strong></div>
    </>}
    <div className="media-control-bar">
      <button type="button" className="icon-action" onClick={toggle} aria-label={playing ? t.pause : t.play}>{transport}</button>
      <span className="media-time">{timeCode(seekValue)}</span>
      <input className="media-seek" type="range" min={0} max={duration || 1} step="any" value={seekValue}
        style={{ "--progress": `${duration ? seekValue / duration * 100 : 0}%` } as CSSProperties}
        aria-label={t.seek} aria-valuetext={timeCode(seekValue)} disabled={!duration}
        onChange={event => { if (element.current) element.current.currentTime = Number(event.target.value); }} />
      <span className="media-time">{duration ? timeCode(duration) : "–:––"}</span>
      <button type="button" className="icon-action" aria-label={muted ? t.unmute : t.mute}
        onClick={() => { if (element.current) element.current.muted = !element.current.muted; }}>
        {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
      {video && <button type="button" className="icon-action" aria-label={t.fullscreen} onClick={() => void fullscreen()}><Maximize size={17} /></button>}
    </div>
    {error && <p className="social-error media-error" role="status">{t.playerError}</p>}
  </div>;
}
export function ImageViewer({ source, lang, label, className = "" }: { source:string; lang:Lang; label?:string; className?:string }) {
  const t = copy[lang].social;
  const [open, show] = useState(false);
  const [zoom, setZoom] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, [open]);
  useLayoutEffect(() => {
    const element = stage.current;
    if (element && open) element.scrollTo((element.scrollWidth-element.clientWidth)/2,(element.scrollHeight-element.clientHeight)/2);
  }, [open,zoom]);
  function close() { show(false); setZoom(1); }
  return <>
    <button className={`kw-image-trigger ${className}`} type="button" aria-label={t.fullscreen} onClick={event => {
      event.stopPropagation();
      show(true);
    }}>
      <img src={source} alt={label ?? t.imageAlt} loading="lazy" decoding="async" />
      <span className="kw-image-expand" aria-hidden="true"><Maximize size={17} /></span>
    </button>
    {open && <dialog className="kw-image-dialog" ref={dialog} aria-label={label ?? t.imageAlt}
      onCancel={event => {event.preventDefault(); close();}} onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) close(); }}
      onKeyDown={event => {
        if (event.key === "+" || event.key === "=") setZoom(value => Math.min(4,value+.5));
        if (event.key === "-") setZoom(value => Math.max(1,value-.5));
      }}>
      <div className="kw-image-toolbar">
        <button type="button" aria-label={t.zoomOut} disabled={zoom===1} onClick={() => setZoom(value => Math.max(1,value-.5))}><Minus size={20} /></button>
        <span>{Math.round(zoom*100)}%</span>
        <button type="button" aria-label={t.zoomIn} disabled={zoom===4} onClick={() => setZoom(value => Math.min(4,value+.5))}><Plus size={20} /></button>
        <button className="kw-image-close" type="button" aria-label={t.close} onClick={close}><X size={23} /></button>
      </div>
      <div className="kw-image-stage" ref={stage} onClick={event => { if (event.target === event.currentTarget) close(); }}>
        <div className="kw-image-canvas" style={{width:zoom*100+"%",height:zoom*100+"%"}}>
          <img src={source} alt={label ?? t.imageAlt} onDoubleClick={() => setZoom(value => value===1?2:1)} />
        </div>
      </div>
    </dialog>}
  </>;
}
export function PostAttachments({ id, media, lang }: { id: string; media: Attachment[]; lang: Lang }) {
  if (!media.length) return null;
  return <div className="post-media">{media.map(file => {
    const source = `/api/posts/${id}/media/${file.position}`;
    return <div key={source}>{file.kind === "image"
      ? <ImageViewer className="post-image" source={source} lang={lang} />
      : <MediaPlayer source={source} kind={file.kind} title={file.title} lang={lang} />}
      {file.deleted && <p className="removed-caption">{copy[lang].admin.deletedAsset}</p>}</div>;
  })}</div>;
}
export function DraftAttachment({ file, lang, remove, disabled }: { file: File; lang: Lang; remove: () => void; disabled: boolean }) {
  const image = file.type.startsWith("image/");
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!image) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, image]);
  const t = copy[lang].social;
  return <div className="draft-attachment">
    {preview && <img src={preview} alt={t.draftImage} />}
    <span>{file.name}</span>
    <button type="button" className="icon-action" aria-label={t.removeMedia} onClick={remove} disabled={disabled}><X size={17} /></button>
  </div>;
}
