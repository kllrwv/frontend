"use client";
import { useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { GlassLens } from "./liquid-glass/glass-lens";
import { GlassLayer } from "./liquid-glass/glass-layer";
const motionQuery = "(prefers-reduced-motion: reduce)";
const mobileQuery = "(max-width: 44rem)";
function subscribe(query: string, callback: () => void) {
  const match = window.matchMedia(query);
  match.addEventListener("change", callback);
  return () => match.removeEventListener("change", callback);
}
const watchMotion = (callback: () => void) => subscribe(motionQuery, callback);
const watchMobile = (callback: () => void) => subscribe(mobileQuery, callback);
const reducedMotion = () => window.matchMedia(motionQuery).matches;
const isMobile = () => window.matchMedia(mobileQuery).matches;
const serverFalse = () => false;
export function LiquidSurface({ clear = false, still = false, disabled = false }: { clear?: boolean; still?: boolean; disabled?: boolean }) {
  const reduced = useSyncExternalStore(watchMotion, reducedMotion, serverFalse);
  if (reduced || disabled) return null;
  return <GlassLayer material={clear ? "clear" : "tinted"} tint={clear ? .68 : undefined} blur={clear ? 16 : undefined} pull={false} swell={!still} />;
}
export function GlassControl({ children, className = "", disabled, ...props }: ComponentProps<"button">) {
  return <button {...props} className={`${className} kw-glass-control`} data-glass-host="" disabled={disabled}>
    <LiquidSurface disabled={disabled} />
    {children}
  </button>;
}
export function GlassNavigation({ children, label, value }: { children: ReactNode; label: string; value: string | null }) {
  const mobile = useSyncExternalStore(watchMobile, isMobile, serverFalse);
  const reduced = useSyncExternalStore(watchMotion, reducedMotion, serverFalse);
  return <nav className="social-nav kw-lens-navigation kw-segments" data-glass-host="" aria-label={label}>
    {!reduced && <GlassLens value={value} orientation={mobile ? "horizontal" : "vertical"} />}
    {children}
  </nav>;
}
export function GlassSegments<T extends string>({ value, options, change, label, className }: {
  value: T; options: { value: T; label: string; lang?: string }[]; change: (value: T) => void; label: string; className: string;
}) {
  const reduced = useSyncExternalStore(watchMotion, reducedMotion, serverFalse);
  return <div className={`${className} kw-segments`} role="radiogroup" aria-label={label} data-glass-host="">
    {!reduced && options.length > 1 && <GlassLens value={value} orientation="horizontal" />}
    {options.map((option, index) => <button key={option.value} type="button" lang={option.lang}
      role="radio" aria-checked={option.value === value} tabIndex={option.value === value ? 0 : -1}
      onClick={() => change(option.value)} onKeyDown={event => {
        const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
        if (!direction && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : (index + direction + options.length) % options.length;
        change(options[next].value);
        const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
        buttons?.[next]?.focus();
      }}>
      {option.value === value && <span className="kw-segment-highlight" data-glass-highlight="" aria-hidden="true" />}
      <span className="kw-segment-label">{option.label}</span>
    </button>)}
  </div>;
}
