"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { STEPS } from "@/lib/steps";
import { load } from "@/lib/store";
import { Logo } from "@/components/Logo";

/** A page that can sing something (the home page, the studio) puts its Play action on the transport. */
type PlayAction = { label: string; playing: boolean; disabled?: boolean; onPlay: () => void };
const Ctx = createContext<(a: PlayAction | null) => void>(() => {});

export function usePlay(a: PlayAction | null) {
  const set = useContext(Ctx);
  const key = a ? `${a.label}|${a.playing}|${a.disabled}` : "";
  const ref = useRef(a);
  ref.current = a;
  useEffect(() => {
    if (!ref.current) { set(null); return; }
    set({ ...ref.current, onPlay: () => ref.current?.onPlay() });
  }, [key, set]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => set(null), [set]);
}

const PAGES: [string, string][] = [["/songbook", "Songbook"], ["/sheet", "Sheet"], ["/setup", "Therapists"], ["/how", "About"]];

function PlayGlyph({ playing }: { playing: boolean }) {
  return playing
    ? <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="3" y="3" width="12" height="12" fill="currentColor" /></svg>
    : <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 2 L16 9 L4 16 Z" fill="currentColor" /></svg>;
}

export function TransportProvider({ children }: { children: React.ReactNode }) {
  const [play, setPlay] = useState<PlayAction | null>(null);
  const path = usePathname().replace(/\/$/, "") || "/";
  const [step, setStep] = useState<string | null>(null);
  const [open, setOpen] = useState<"steps" | "more" | null>(null);
  useEffect(() => { setStep(load().settings.step); setOpen(null); }, [path]);
  useEffect(() => {
    const on = () => setStep(load().settings.step);
    window.addEventListener("intone:step", on);
    return () => window.removeEventListener("intone:step", on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  const current = (h: string) => (path === h ? "page" : undefined);
  const stepHref = (id: string) => `/studio/?step=${id}`;

  return (
    <Ctx.Provider value={setPlay}>
      <nav aria-label="Transport" className="transport no-print">
        {open && (
          <div className="absolute inset-x-0 bottom-full border-t-[3px] border-ink bg-white px-3 py-3 md:hidden">
            {open === "steps" ? (
              <ol aria-label="Practice steps, from most help to none" className="space-y-1">
                {STEPS.map((s) => (
                  <li key={s.id}><Link href={stepHref(s.id)} className="flex min-h-11 items-center gap-3 hover:underline" aria-current={step === s.id ? "step" : undefined}>
                    <span className="mark" aria-current={step === s.id ? "step" : undefined}>{s.n}</span><span>{s.name}</span></Link></li>
                ))}
              </ol>
            ) : (
              <ul className="space-y-1">
                {[["/", "Home"], ["/studio", "Studio"], ["/songbook", "Songbook"], ["/sheet", "Phrase sheet"], ["/setup", "For therapists"], ["/how", "How it works"]].map(([h, l]) => (
                  <li key={h}><Link href={h} aria-current={current(h)} className="flex min-h-11 items-center text-lg font-semibold underline-offset-4 hover:underline aria-[current=page]:underline">{l}</Link></li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="mx-auto flex h-full max-w-[1600px] items-center gap-2 px-2 sm:gap-3 sm:px-4">
          <Link href="/" aria-current={current("/")} className="flex h-11 shrink-0 items-center gap-2 px-1 font-semibold hover:underline max-[419px]:hidden" aria-label="Intone, home"><Logo size={30} /><span className="hidden lg:inline">Intone</span></Link>
          {play ? (
            <button type="button" onClick={play.onPlay} disabled={play.disabled} aria-pressed={play.playing}
              className="flex h-11 shrink-0 items-center gap-2 bg-ink px-3 font-semibold sm:px-4 text-white hover:bg-black hover:underline disabled:bg-line disabled:text-muted">
              <PlayGlyph playing={play.playing} /><span className="sm:hidden">{play.playing ? "Stop" : "Play"}</span><span className="hidden sm:inline">{play.playing ? "Stop" : play.label}</span>
            </button>
          ) : (
            <Link href="/studio" aria-current={current("/studio")} className="flex h-11 shrink-0 items-center gap-2 bg-ink px-3 font-semibold sm:px-4 text-white hover:bg-black hover:underline"><PlayGlyph playing={false} /><span>Studio</span></Link>
          )}
          <ol aria-label="Practice steps, from most help to none" className="hidden items-center gap-1 md:flex">
            {STEPS.map((s) => (
              <li key={s.id}><Link href={stepHref(s.id)} className="mark" title={s.name} aria-label={`Step ${s.n}: ${s.name}`} aria-current={step === s.id ? "step" : undefined}>{s.n}</Link></li>
            ))}
          </ol>
          <button type="button" className="mark shrink-0 px-2 md:hidden" aria-expanded={open === "steps"} onClick={() => setOpen(open === "steps" ? null : "steps")}>Steps</button>
          <ul className="ml-auto flex items-center gap-1 sm:gap-2">
            {PAGES.map(([h, l], i) => (
              <li key={h} className={i >= 1 ? "hidden md:block" : "max-[359px]:hidden"}>
                <Link href={h} aria-current={current(h)} className="flex h-11 items-center px-1 font-semibold underline-offset-[6px] hover:underline aria-[current=page]:underline aria-[current=page]:decoration-[3px] sm:px-2">{l}</Link>
              </li>
            ))}
            <li className="md:hidden"><button type="button" className="flex h-11 items-center px-1 font-semibold hover:underline" aria-expanded={open === "more"} onClick={() => setOpen(open === "more" ? null : "more")}>More</button></li>
          </ul>
        </div>
      </nav>
      {children}
    </Ctx.Provider>
  );
}
