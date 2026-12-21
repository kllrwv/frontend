import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useSession } from "../(social)/session";
import { copy } from "../lib/locale";
export function RoundPlayer({ src, durationMs }: { src: string; durationMs?:number }) {
  const { lang } = useSession();
  const t = copy[lang].chat;
  const video = useRef<HTMLVideoElement>(null);
  const [playing, play] = useState(false);
  const [failed, fail] = useState(false);
  const [duration, length] = useState((durationMs??0)/1000);
  const [time, position] = useState(0);
  useEffect(() => {
    function pause(event: Event) {
      if (event.target !== video.current) video.current?.pause();
    }
    document.addEventListener("play", pause, true);
    return () => document.removeEventListener("play", pause, true);
  }, []);
  const remaining = Math.ceil(Math.max(0, duration - time));
  return <div className="dm-circle">
    <button type="button" aria-label={playing ? t.pause : t.play} onClick={() => {
      const el = video.current;
      if (!el) return;
      if (!el.paused) el.pause();
      else {
        fail(false);
        if (el.ended || el.currentTime > 3600) el.currentTime = 0;
        void el.play().catch(() => fail(true));
      }
    }}>
      <video playsInline preload={src.startsWith("blob:")?"auto":"metadata"} ref={video} src={src} onLoadedMetadata={e => {
        const el = e.currentTarget;
        if (!durationMs && !Number.isFinite(el.duration) && el.paused) el.currentTime = 1e7;
      }} onDurationChange={e => {
        const el = e.currentTarget;
        if (Number.isFinite(el.duration)) {
          length(el.duration);
          if (el.paused && el.currentTime >= el.duration) el.currentTime = 0;
        }
      }} onSeeked={e => {
        const el = e.currentTarget;
        if (!durationMs && el.paused && el.currentTime > 0 && !Number.isFinite(el.duration)) {
          length(el.currentTime);
          el.currentTime = 0;
        }
      }} onTimeUpdate={e => position(e.currentTarget.currentTime)} onPlay={() => play(true)} onPause={() => play(false)} onError={() => fail(true)} />
      <svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="49" pathLength="100" strokeDasharray={`${duration ? Math.min(100,time/duration*100) : 0} 100`} /></svg>
      <span>{playing ? <Pause size={17} /> : <Play size={17} fill="currentColor" />}{duration > 0 && <time>{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,"0")}</time>}</span>
    </button>
    {duration > 0 && <input type="range" min="0" max={duration} value={Math.min(time,duration)} step=".05" aria-label={t.seek} onChange={e => {
      if (video.current) video.current.currentTime = e.currentTarget.valueAsNumber;
    }} />}
    {failed && <p role="alert">{t.playback}</p>}
  </div>;
}
