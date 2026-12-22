import { useState } from "react";
import { Check } from "lucide-react";
import { copy, type Lang } from "../lib/locale";
import { DisplayName } from "../ui/display-name";
import type { ProfileView } from "./profile-data";
const palettes = [
  ["#c9f5ff", "#39baff"], ["#8ef8cb", "#28bcbb"], ["#fff3aa", "#ff924a"],
  ["#ffb5ce", "#ff5081"], ["#e3c7ff", "#976dff"], ["#89dcff", "#f68cef"],
];
export function NameEditor({ user, name, lang, busy }: { user: ProfileView; name: string; lang: Lang; busy: boolean }) {
  const t = copy[lang].profiles.nameStyle;
  const initial = user.name_style;
  const [mode, setMode] = useState<"normal" | "solid" | "gradient">(initial?.end ? "gradient" : initial?.color ? "solid" : "normal");
  const [color, setColor] = useState(initial?.color ?? palettes[0][0]);
  const [end, setEnd] = useState(initial?.end ?? palettes[0][1]);
  const [glow, setGlow] = useState(initial?.glow ?? false);
  const gradient = mode === "gradient";
  const style = mode === "normal" ? {} : { color, end: gradient ? end : undefined, glow };
  return <fieldset className="name-editor" disabled={busy}>
    <legend>{t.title}</legend>
    <input type="hidden" name="name_style" value={JSON.stringify(style)} />
    <div className="name-preview"><DisplayName user={{ ...user, name: name.trim().toLowerCase() || user.name, name_style: style }} lang={lang} size={22} /></div>
    <div className="name-modes">{(["normal", "solid", "gradient"] as const).map(key =>
      <button key={key} type="button" aria-pressed={mode === key} onClick={() => {
        if (key === "gradient" && color === end) setColor(palettes.find(pair => pair[1] === end)?.[0] ?? "#ffffff");
        setMode(key);
      }}>{t[key]}</button>)}</div>
    {mode !== "normal" && <>
      <div className="name-presets">{palettes.map(([a, b], i) => {
        const active = gradient ? a === color && b === end : color === b;
        return <button key={a} type="button" aria-label={t.presets[i]} title={t.presets[i]} aria-pressed={active}
          onClick={() => { setColor(gradient ? a : b); setEnd(b); }}>
          <span style={{ background: gradient ? `linear-gradient(110deg,${a},${b})` : b }}>{active && <Check size={16} strokeWidth={3} />}</span>
        </button>;
      })}</div>
      <div className="name-colors">
        <label><input type="color" value={color} onChange={event => setColor(event.target.value)} />{gradient ? t.start : t.custom}</label>
        {gradient && <label><input type="color" value={end} onChange={event => setEnd(event.target.value)} />{t.end}</label>}
      </div>
      <label className="settings-row">{t.glow}<input type="checkbox" role="switch" checked={glow} onChange={event => setGlow(event.target.checked)} /></label>
    </>}
  </fieldset>;
}
