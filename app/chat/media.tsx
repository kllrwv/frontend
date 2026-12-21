import { useEffect, useState } from "react";
import { useSession } from "../(social)/session";
import { copy } from "../lib/locale";
import { ImageViewer, MediaPlayer } from "../feed/media-player";
import { RoundPlayer } from "./round-player";
import { VoicePlayer, voiceNote } from "./voice-player";
export type MediaDetails = {mime?:string;title?:string;round:boolean;voice?:boolean;duration_ms?:number;waveform?:number[]};
export function ChatMedia({source,file,details}:{source?:string;file?:File;details:MediaDetails}) {
  const {lang}=useSession();
  const [local,setLocal]=useState<{file:File;url:string}>();
  useEffect(()=>{
    if(!file)return;
    const url=URL.createObjectURL(file);
    setLocal({file,url});
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  const src=file?(local?.file===file?local.url:undefined):source;
  const mime=details.mime;
  if(!src||!mime)return null;
  if(mime.startsWith("image/")) return <ImageViewer key={src} source={src} lang={lang} label={copy[lang].chat.photo}/>;
  if(details.round) return <RoundPlayer key={src} src={src} durationMs={details.duration_ms}/>;
  if(voiceNote(details)) return <VoicePlayer key={src} src={src} waveform={details.waveform} durationMs={details.duration_ms}/>;
  return <MediaPlayer key={src} source={src} kind={mime.startsWith("audio/")?"audio":"video"} title={details.title||""} lang={lang}/>;
}
