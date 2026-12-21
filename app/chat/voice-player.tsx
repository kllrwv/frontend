import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useSession } from "../(social)/session";
import { copy } from "../lib/locale";
export function voiceNote(body: {mime?:string; title?:string; voice?:boolean}) {
  return !!body.mime?.startsWith("audio/") && (body.voice || body.title === "note");
}
export function recordingWave(samples:number[], count=40) {
  if (!samples.length || !samples.some(Boolean)) return [];
  const size=Math.min(samples.length,count);
  return Array.from({length:size},(_,i) => {
    const start=Math.floor(i*samples.length/size);
    const end=Math.floor((i+1)*samples.length/size);
    return Math.round(Math.max(...samples.slice(start,end)));
  });
}
export function timeCode(seconds:number) {
  const whole=Math.max(0,Math.floor(seconds));
  return `${Math.floor(whole/60)}:${String(whole%60).padStart(2,"0")}`;
}
export function Waveform({samples,progress=0}:{samples:number[];progress?:number}) {
  return <div className="dm-wave" aria-hidden="true" data-empty={!samples.length}>
    {samples.length ? samples.map((value,i)=><span key={i} data-played={i/samples.length<progress} style={{height:`${Math.max(10, Math.min(100,value))}%`}}/>) : <span className="dm-wave-track"><span style={{width:`${progress*100}%`}}/></span>}
  </div>;
}
export function VoicePlayer({src,waveform=[],durationMs}:{src:string;waveform?:number[];durationMs?:number}) {
  const {lang}=useSession();
  const t=copy[lang].chat;
  const audio=useRef<HTMLAudioElement>(null);
  const [playing,setPlaying]=useState(false);
  const [failed,fail]=useState(false);
  const [duration,setDuration]=useState((durationMs??0)/1000);
  const [position,setPosition]=useState(0);
  const probing=useRef(false);
  useEffect(()=>{
    const pause=(event:Event)=>{if(event.target!==audio.current)audio.current?.pause();};
    document.addEventListener("play",pause,true);
    return ()=>document.removeEventListener("play",pause,true);
  },[]);
  function sync(el:HTMLAudioElement) {
    if (Number.isFinite(el.duration) && el.duration>0) setDuration(el.duration);
    else if (!durationMs && el.seekable.length) {
      const end=el.seekable.end(el.seekable.length-1);
      if(Number.isFinite(end)&&end>0) setDuration(end);
    }
  }
  function toggle() {
    const el=audio.current;
    if(!el)return;
    if(!el.paused){el.pause();return;}
    fail(false);
    if(el.ended||probing.current){probing.current=false;el.currentTime=0;}
    void el.play().catch(error=>{if(error?.name!=="AbortError")fail(true);});
  }
  const progress=duration?Math.min(1,position/duration):0;
  return <div className="dm-voice" role="group" aria-label={t.voice}>
    <audio ref={audio} src={src} preload={durationMs?"none":"metadata"} onLoadedMetadata={event=>{
      const el=event.currentTarget;
      sync(el);
      if(!durationMs&&!Number.isFinite(el.duration)&&el.paused&&!el.seekable.length){probing.current=true;el.currentTime=1e7;}
    }} onDurationChange={event=>sync(event.currentTarget)} onSeeked={event=>{
      const el=event.currentTarget;
      if(probing.current){probing.current=false;if(!Number.isFinite(el.duration)&&el.currentTime<120) setDuration(el.currentTime);el.currentTime=0;}
    }} onTimeUpdate={event=>{if(!probing.current)setPosition(event.currentTarget.currentTime);sync(event.currentTarget);}} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>{setPlaying(false);setPosition(0);if(audio.current)audio.current.currentTime=0;}} onError={()=>{setPlaying(false);fail(true);}}/>
    <button className="dm-voice-play" type="button" aria-label={playing?t.pause:t.play} onClick={toggle}>{playing?<Pause size={20} fill="currentColor"/>:<Play size={20} fill="currentColor"/>}</button>
    <div className="dm-voice-content">
      <div className="dm-voice-seek"><Waveform samples={waveform} progress={progress}/><input type="range" min={0} max={duration||1} step="any" value={Math.min(position,duration)} disabled={!duration} aria-label={t.seek} aria-valuetext={timeCode(position)} onChange={event=>{const el=audio.current;if(el){probing.current=false;el.currentTime=event.target.valueAsNumber;setPosition(el.currentTime);}}}/></div>
      <div className="dm-voice-meta"><time>{playing||position>0?timeCode(position):duration?timeCode(duration):"–:––"}</time>{(playing||position>0)&&<span>{timeCode(duration)}</span>}</div>
    </div>
    {failed&&<p role="alert">{t.playback}</p>}
  </div>;
}
