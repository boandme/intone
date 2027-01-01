"use client";
import { apiFetch, BASE_PATH } from "@/lib/api-client";
import type { Score } from "@/lib/compose";
import { Bands } from "@/components/Bands";
import { useEffect, useMemo, useRef, useState } from "react";
import { encodePlan, DEFAULT_SETTINGS, type Phrase } from "@/lib/store";
import { STEPS, type StepId } from "@/lib/steps";
import { VOICE_PRESETS, noteName } from "@/lib/notes";

const SAMPLE = `Good morning, Ana | What do you say when you wake up?
I want tea | What would you like to drink?
Thank you | What do you say when someone helps you?
Where is Luis? | Who are you looking for?
I need to rest | What do you tell me when you're tired?`;

export default function Setup() {
  const [name, setName] = useState("");
  const [text, setText] = useState(SAMPLE);
  const [step, setStep] = useState<StepId>("unison");
  const [sps, setSps] = useState(0.7);
  const [base, setBase] = useState(DEFAULT_SETTINGS.base);
  const [pitch, setPitch] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const linkRef = useRef<HTMLTextAreaElement>(null);
  // where the browser won't copy (no clipboard access, or it was refused), select the link so it can be copied by hand
  const copyLink = async () => {
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(link);
      setCopyFailed(false); setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { setCopyFailed(true); linkRef.current?.focus(); linkRef.current?.select(); }
  };
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin + BASE_PATH), []);

  const phrases: Phrase[] = useMemo(() => text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 30).map((l, i) => {
    const [t, q] = l.split("|").map((x) => x.trim());
    return { id: `s${i}`, text: t.slice(0, 120), question: q ? q.slice(0, 160) : undefined };
  }).filter((p) => p.text), [text]);

  // the plan as it will be sung: each phrase as a strip of its two-note song, written by the same composer as the studio
  const [sung, setSung] = useState<{ text: string; score: Score | null }[]>([]);
  const preview = phrases.slice(0, 6).map((p) => p.text).join("\n");
  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(() => {
      Promise.all(preview.split("\n").filter(Boolean).map((text) => apiFetch("/api/compose", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, sps }) })
        .then(async (r) => ({ text, score: r.ok ? ((await r.json()).score as Score) : null })).catch(() => ({ text, score: null }))))
        .then((rows) => alive && setSung(rows));
    }, 350);
    return () => { alive = false; window.clearTimeout(t); };
  }, [preview, sps]);

  const link = useMemo(() => {
    if (!origin || !phrases.length) return "";
    const code = encodePlan({ name: name.trim() || undefined, phrases, settings: { step, sps, base, pitchFeedback: pitch } });
    return `${origin}/studio/?plan=${code}`;
  }, [origin, phrases, name, step, sps, base, pitch]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-4xl font-semibold">Send home a practice plan</h1>
      <p className="mt-2 max-w-3xl text-muted">For speech-language pathologists and families. Write the phrases you are working on, choose the support step and pace, and share the link. The plan travels inside the link itself; nothing is stored on a server and no account is needed.</p>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section className="card space-y-4 pt-4">
          <div>
            <label htmlFor="nm" className="block text-sm font-semibold">First name or nickname (optional)</label>
            <input id="nm" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="mt-1 w-full border border-ink px-3 py-2" placeholder="e.g. Ana" />
          </div>
          <div>
            <label htmlFor="ph" className="block text-sm font-semibold">Phrases, one per line. Add “| question” for step 6.</label>
            <textarea id="ph" value={text} onChange={(e) => setText(e.target.value)} rows={8} className="mt-1 w-full border border-ink px-3 py-2 font-mono text-sm" />
            <p className="mt-1 text-xs text-muted">{phrases.length} phrase{phrases.length === 1 ? "" : "s"}. Short, high-use phrases first; MIT moves from 2–3 syllables to 5 or more.</p>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold">Support step to start at</legend>
            <div className="mt-1 grid gap-1 sm:grid-cols-2">
              {STEPS.map((s) => (
                <label key={s.id} className={`flex cursor-pointer items-start gap-2 rounded border px-3 py-2 text-sm ${step === s.id ? "border-brand bg-brand-soft" : "border-line"}`}>
                  <input type="radio" name="step" checked={step === s.id} onChange={() => setStep(s.id)} className="mt-0.5 accent-[#16181d]" />
                  <span><strong>{s.n}. {s.name}</strong></span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pace" className="block text-sm font-semibold">Pace (syllables a second)</label>
              <select id="pace" value={sps} onChange={(e) => setSps(Number(e.target.value))} className="mt-1 w-full border border-ink px-2 py-2">
                <option value={0.7}>Slow (0.7 a second)</option><option value={1}>Steady (1 a second)</option><option value={1.4}>Quicker (1.4 a second)</option>
              </select>
            </div>
            <div>
              <label htmlFor="low" className="block text-sm font-semibold">Low note</label>
              <select id="low" value={base} onChange={(e) => setBase(Number(e.target.value))} className="mt-1 w-full border border-ink px-2 py-2">
                {VOICE_PRESETS.map((v) => <option key={v.base} value={v.base}>{v.label} ({noteName(v.base)})</option>)}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pitch} onChange={(e) => setPitch(e.target.checked)} className="accent-[#16181d]" /> Melody feedback on (off = rhythm-only practice)</label>
        </section>
        <section className="space-y-4">
          <div className="card pt-4">
            <h2 className="text-2xl font-semibold">Practice link</h2>
            {link ? (
              <>
                <label htmlFor="lnk" className="sr-only">Practice link</label>
                <textarea id="lnk" ref={linkRef} readOnly value={link} rows={4} className="mt-2 w-full break-all border border-ink bg-paper px-3 py-2 font-mono text-xs" />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn btn-primary" onClick={() => void copyLink()}>{copied ? "Copied" : "Copy link"}</button>
                  <a className="btn btn-ghost" href={link}>Open it here</a>
                </div>
                {copyFailed && <p className="mt-2 text-[15px]" role="status">This browser didn&apos;t allow copying. The link above is selected: copy it with Ctrl+C (Command+C on a Mac), or press and hold it on a phone.</p>}
              </>
            ) : <p className="mt-2 text-muted">Add at least one phrase.</p>}
            <p className="mt-3 text-sm text-muted">Opening the link replaces the phrase list on that device and keeps its practice history.</p>
          </div>
          <div className="card pt-4">
            <h2 className="text-2xl font-semibold">The plan, as it will be sung</h2>
            <p className="mt-1 text-[15px] text-muted">Upper field: high note. Lower field: low note. {phrases.length > 6 ? `The first 6 of ${phrases.length} phrases.` : ""} Check that the high notes fall on the syllables you stress.</p>
            <ul className="mt-3 border-y-2 border-ink">
              {sung.map((r, i) => (
                <li key={i} className="border-b border-ink py-2 last:border-b-0">
                  <p className="font-semibold [overflow-wrap:anywhere]">{r.text}</p>
                  {r.score ? <Bands notes={r.score.notes} total={r.score.total} wanted={200} maxPx={40} className="mt-1 h-24" /> : <p className="text-[15px] text-warn">This phrase can&apos;t be sung as written: it needs letters and at most 14 syllables.</p>}
                </li>
              ))}
            </ul>
          </div>
          <div className="card pt-4 text-sm">
            <h2 className="text-xl font-semibold">Good to know</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">
              <li>Stress comes from the CMU Pronouncing Dictionary. Names it doesn&apos;t know are guessed from spelling and flagged; tap a syllable in the studio to fix it.</li>
              <li>Melody is judged by direction relative to the person&apos;s own voice (any key, any octave). Rhythm is scored separately.</li>
              <li>The songbook prints a one-page log you can bring to sessions.</li>
              <li>This is a practice aid, not a medical device. You decide the protocol.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
