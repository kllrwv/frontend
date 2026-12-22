import type { CSSProperties } from "react";
import type { Lang } from "../lib/locale";
import { NameWithBadge } from "./verified";
export type NameStyle = { color?: string; end?: string; glow?: boolean };
function readable(color: string, light: boolean) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const brightness = (299 * r + 587 * g + 114 * b) / 1000;
  const target = light ? 100 : 155;
  const mix = light ? 0 : 255;
  if (light ? brightness <= target : brightness >= target) return color;
  const ratio = (target - brightness) / (mix - brightness);
  return `rgb(${[r, g, b].map(c => Math.round(c + (mix - c) * ratio)).join(" ")})`;
}
export function DisplayName({ user, lang, size }: {
  user: { name: string; verified?: boolean; name_style?: NameStyle }; lang: Lang; size?: number;
}) {
  const { color, end, glow } = user.name_style ?? {};
  const label = user.verified ? <NameWithBadge name={user.name} lang={lang} size={size} /> : user.name;
  if (!color) return <>{label}</>;
  const style = {
    "--start-dark": readable(color, false), "--start-light": readable(color, true),
    "--end-dark": readable(end || color, false), "--end-light": readable(end || color, true),
  } as CSSProperties;
  return <span className="styled-name" style={style} data-gradient={!!end} data-glow={!!glow}>{label}</span>;
}
