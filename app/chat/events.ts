import { useEffect } from "react";
import { api, ApiError } from "../lib/api";
type Update = { cursor: number; sounds: number[] };
export function useChatEvents(username?: string | null) {
  useEffect(() => {
    if (!username) return;
    const controller = new AbortController();
    const signal = controller.signal;
    let context: AudioContext | undefined;
    let nextNote = 0;
    function unlock() {
      if (typeof AudioContext === "undefined") return;
      context ??= new AudioContext();
      if (context.state === "suspended") void context.resume().catch(() => undefined);
    }
    function play(id: number) {
      if (!context || context.state !== "running" || signal.aborted) return;
      try {
        const key = "kw.chime."+username;
        if (Number(localStorage.getItem(key)) >= id) return;
        localStorage.setItem(key, String(id));
      } catch { if (!document.hasFocus()) return; }
      const time = Math.max(context.currentTime,nextNote);
      nextNote = time + .18;
      for (const [frequency,delay,gain] of [[740,0,.065],[1108.73,.072,.045]]) {
        const tone = context.createOscillator();
        const level = context.createGain();
        const start = time+delay;
        tone.frequency.setValueAtTime(frequency,start);
        tone.frequency.exponentialRampToValueAtTime(frequency*1.012,start+.16);
        level.gain.setValueAtTime(0,start);
        level.gain.linearRampToValueAtTime(gain,start+.009);
        level.gain.exponentialRampToValueAtTime(.0001,start+.36);
        tone.connect(level).connect(context.destination);
        tone.start(start);
        tone.stop(start+.38);
      }
    }
    async function watch() {
      let after: number | undefined;
      while (!signal.aborted) {
        try {
          const result: Update = await api("chats/watch"+(after === undefined ? "" : "?after="+after),undefined,signal);
          if (signal.aborted) return;
          after = result.cursor;
          window.dispatchEvent(new Event("kw-chats"));
          for (const id of result.sounds) {
            if (navigator.locks) await navigator.locks.request("kw-chime",() => play(id));
            else play(id);
          }
        } catch (reason) {
          if (signal.aborted) return;
          if (reason instanceof ApiError && reason.message === "sign_in_required") { window.location.reload(); return; }
          window.dispatchEvent(new Event("kw-disconnected"));
          await new Promise(resolve => setTimeout(resolve,3000));
        }
      }
    }
    window.addEventListener("pointerdown",unlock,{signal});
    window.addEventListener("keydown",unlock,{signal});
    void watch();
    return () => { controller.abort(); void context?.close(); };
  },[username]);
}
