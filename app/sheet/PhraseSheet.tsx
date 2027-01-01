"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { audio, playGuide } from "@/lib/audio";
import type { Score } from "@/lib/compose";
import { load, type State } from "@/lib/store";
import { VOICE_PRESETS, noteName } from "@/lib/notes";
import { sheetFor, systems, type Sheet } from "@/lib/sheet";
import { Staff } from "@/components/Staff";

const PACES = [{ label: "Slow", sps: 0.7 }, { label: "Steady", sps: 1 }, { label: "Quicker", sps: 1.4 }];

export default function PhraseSheet() {
  const [st, setSt] = useState<State | null>(null);
  const [base, setBase] = useState(147);
  const [sps, setSps] = useState(1);
  const [playing, setPlaying] = useState<string | null>(null); // one phrase at a time, so two never sound together
  const hear = (id: string, s: Score) => {
    if (playing) return;
    const t0 = playGuide(s, base, { mode: "sing", volume: st?.settings.guideVolume ?? 0.8, ticks: true, startIn: 0.2 });
    setPlaying(id);
    window.setTimeout(() => setPlaying(null), Math.max(0, (t0 - audio().currentTime + s.total) * 1000) + 150);
  };
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [scores, setScores] = useState<Record<string, Score | string>>({});

  useEffect(() => {
    const s = load();
    setSt(s);
    setBase(s.settings.base);
    setSps(s.settings.sps);
    setChosen(Object.fromEntries(s.phrases.slice(0, 4).map((p) => [p.id, true])));
  }, []);

  useEffect(() => {
    if (!st) return;
    let alive = true;
    for (const p of st.phrases) {
      apiFetch("/api/compose", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: p.text, sps, high: p.high }) })
        .then(async (r) => { const j = await r.json(); if (alive) setScores((x) => ({ ...x, [p.id]: r.ok ? (j.score as Score) : (j.error ?? "Could not write this phrase.") })); })
        .catch(() => alive && setScores((x) => ({ ...x, [p.id]: "Could not reach the composer." })));
    }
    return () => { alive = false; };
  }, [st, sps]);

  if (!st) return <div className="mx-auto max-w-6xl px-4 py-10">Loading your phrases…</div>;
  const voices = VOICE_PRESETS.some((v) => v.base === st.settings.base) ? VOICE_PRESETS : [{ label: "Your note from the studio", base: st.settings.base }, ...VOICE_PRESETS];
  const picked = st.phrases.filter((p) => chosen[p.id]);
  const anySheet = picked.map((p) => scores[p.id]).find((s): s is Score => typeof s === "object");
  const keyLine = anySheet ? sheetFor(anySheet, base) : null;

  return (
    <div>
      {/* the music stand: every setting in one strip on the low note's field, above the page */}
      <div className="no-print z-30 bg-low text-white md:sticky md:top-0">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end gap-x-6 gap-y-3 px-4 py-3">
          <div>
            <label className="block text-[15px] font-semibold" htmlFor="sh-voice">Low note</label>
            <select id="sh-voice" className="mt-1 min-h-11 rounded border-2 border-white bg-white px-3 text-ink" value={base} onChange={(e) => setBase(Number(e.target.value))}>
              {voices.map((v) => <option key={v.label} value={v.base}>{v.label} ({noteName(v.base)})</option>)}
            </select>
          </div>
          <fieldset>
            <legend className="text-[15px] font-semibold">Pace, {Math.round(sps * 60)} beats a minute</legend>
            <div className="mt-1 flex flex-wrap gap-1">
              {PACES.map((p) => (
                <button key={p.sps} type="button" aria-pressed={sps === p.sps} onClick={() => setSps(p.sps)}
                  className={`min-h-11 rounded border-2 border-white px-4 ${sps === p.sps ? "bg-white font-semibold text-low" : "hover:underline"}`}>{p.label}</button>
              ))}
            </div>
          </fieldset>
          <details className="relative">
            <summary className="flex min-h-11 cursor-pointer items-center rounded border-2 border-white px-4 font-semibold hover:underline">Phrases: {picked.length} of {st.phrases.length}</summary>
            <ul className="absolute left-0 top-full z-40 mt-1 w-[min(22rem,80vw)] space-y-1 border-[3px] border-ink bg-white p-3 text-ink">
              {st.phrases.map((p) => (
                <li key={p.id}>
                  <label className="flex min-h-11 items-center gap-3 [overflow-wrap:anywhere]">
                    <input type="checkbox" className="h-5 w-5 accent-ink" checked={!!chosen[p.id]} onChange={(e) => setChosen((c) => ({ ...c, [p.id]: e.target.checked }))} />
                    {p.text}
                  </label>
                </li>
              ))}
            </ul>
          </details>
          <button className="btn btn-white !min-h-11 sm:ml-auto" onClick={() => window.print()} disabled={!picked.length}>Print the phrase sheet</button>
        </div>
      </div>

      {/* the page itself, set like the first page of a score */}
      <div className="mx-auto max-w-5xl px-4 py-10 print:py-0">
      <header className="no-print border-b-[3px] border-ink pb-6 text-center">
        <h1 className="text-4xl font-semibold sm:text-5xl">Phrase sheet</h1>
        <p className="mx-auto mt-3 max-w-2xl text-lg text-muted">
          The phrases written as music, at the low note and pace that suit the singer, to sing from on paper: away from the screen, at the
          kitchen table, or with a family member who reads music. The high note is a minor third above the low one; &ldquo;Find my note&rdquo; in the <Link className="font-semibold text-ink underline underline-offset-4 hover:decoration-2" href="/studio">studio</Link> measures it.
        </p>
      </header>
      <section aria-labelledby="sheet-h" className="mt-8 print:mt-0">
        <h2 id="sheet-h" className="text-center text-2xl font-semibold">Songs to sing{st.name ? ` with ${st.name}` : ""}</h2>
        {keyLine && (
          <p className="mt-1 text-center text-[17px]">
            Low note <strong className="text-low">{keyLine.low.name}</strong>, high note <strong className="text-high">{keyLine.high.name}</strong>, {keyLine.clef} clef, {keyLine.bpm} beats a minute.
          </p>
        )}
        <ol className="mx-auto mt-3 max-w-3xl list-decimal space-y-1 pl-6 text-[17px]">
          <li>Hum the two notes first: the low one, then the high one a little above it.</li>
          <li>Sing each phrase slowly: <strong className="text-high">bold</strong> syllables on the high note, the rest on the low note, the last one held.</li>
          <li>Tap the table with the left hand once for each syllable, at each green dot.</li>
        </ol>
        {!picked.length && <p className="mt-6 text-lg">Tick at least one phrase above to put it on the sheet.</p>}
        <div className="mt-6 grid gap-8 md:grid-cols-2 print:grid-cols-2 print:gap-4">
          {picked.map((p) => {
            const s = scores[p.id];
            return (
              <article key={p.id} className={`border-t-2 border-ink pt-3 break-inside-avoid ${typeof s === "object" && s && s.notes.length > 5 ? "md:col-span-2 print:col-span-2" : ""}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h3 className="min-w-0 text-2xl font-semibold [overflow-wrap:anywhere]">{p.text}</h3>
                  {typeof s === "object" && s && <button type="button" className={`btn btn-ghost no-print !min-h-11 !py-1 ${playing !== null && playing !== p.id ? "opacity-60" : ""}`} aria-disabled={playing !== null && playing !== p.id ? true : undefined} onClick={() => hear(p.id, s)}>{playing === p.id ? "Playing…" : "Hear it"}<span className="sr-only">: {p.text}</span></button>}
                </div>
                {typeof s === "string" ? <p className="mt-2 text-warn">{s}</p> : s ? <PhraseStaff sheet={sheetFor(s, base)} title={p.text} /> : <p className="mt-2 text-muted">Writing the music…</p>}
              </article>
            );
          })}
        </div>
        <p className="mt-8 text-[15px] text-muted">Written from the same melody the studio sings. The studio plays unstressed syllables a little shorter than a beat; the sheet writes every syllable as one beat and the held last syllable as two, without bar lines or a time signature, since each phrase is sung as one line. &ldquo;Hear it&rdquo; plays the studio&apos;s guide voice at the chosen note and pace. A practice sheet, not a treatment plan: your speech therapist decides which phrases and which support step to use.</p>
      </section>
      </div>
    </div>
  );
}

/** One staff on wide screens and on paper; on a phone a long phrase wraps onto lines of up to four notes. */
function PhraseStaff({ sheet, title }: { sheet: Sheet; title: string }) {
  const lines = systems(sheet);
  if (lines.length === 1) return <div className="mt-2"><Staff sheet={sheet} title={title} /></div>;
  return (
    <>
      <div className="mt-2 hidden sm:block print:block"><Staff sheet={sheet} title={title} /></div>
      <div className="mt-2 space-y-1 sm:hidden print:hidden">{lines.map((l, i) => <Staff key={i} sheet={l} title={title} part={{ n: i + 1, of: lines.length }} />)}</div>
    </>
  );
}
