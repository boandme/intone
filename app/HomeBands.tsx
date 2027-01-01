"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Score } from "@/lib/compose";
import { phraseLines, type RibbonPoint } from "@/lib/ribbon";
import { audio, playGuide, playSyllable, stopGuide } from "@/lib/audio";
import { load } from "@/lib/store";
import { Bands } from "@/components/Bands";
import { usePlay } from "@/components/Transport";

export type Demo = { text: string; score: Score; points: RibbonPoint[]; taps: number[] };

function useNarrow(max = 640) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(`(max-width: ${max}px)`);
    const on = () => setNarrow(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [max]);
  return narrow;
}

/** The first screen: a phrase you can sing. Touch a syllable and it sounds; Play sings the phrase, lighting each syllable as it is heard. */
export function HomeBands({ demos }: { demos: Demo[] }) {
  const [k, setK] = useState(0);
  const [active, setActive] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [voice, setVoice] = useState(false);
  const [base, setBase] = useState(147);
  const raf = useRef(0);
  const narrow = useNarrow();
  const d = demos[k];
  useEffect(() => setBase(load().settings.base), []);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const light = (t0: number, s: Score, only?: number) => {
    cancelAnimationFrame(raf.current);
    const c = audio();
    const loop = () => {
      const t = c.currentTime - t0;
      const i = only ?? s.notes.findIndex((n) => t >= n.start && t < n.start + n.dur);
      const end = only !== undefined ? s.notes[only].dur : s.total;
      setActive(t >= 0 && t < end ? (only ?? i) : -1);
      if (t < end) raf.current = requestAnimationFrame(loop);
      else { setActive(-1); setPlaying(false); }
    };
    raf.current = requestAnimationFrame(loop);
  };
  const hearOne = (i: number) => {
    if (playing) return;
    const t0 = playSyllable(d.score, i, base, load().settings.guideVolume);
    light(t0, { ...d.score, notes: d.score.notes.map((n, j) => (j === i ? { ...n, start: 0 } : n)) }, i);
  };
  const play = () => {
    if (playing) { cancelAnimationFrame(raf.current); setPlaying(false); setActive(-1); stopGuide(); return; }
    setPlaying(true);
    const t0 = playGuide(d.score, base, { mode: "sing", volume: load().settings.guideVolume, ticks: true, startIn: 0.15 });
    light(t0, d.score);
  };
  usePlay({ label: "Play the phrase", playing, onPlay: play });
  const next = demos[(k + 1) % demos.length];
  // on a phone a long phrase is set as lines of whole words, read left to right and then down, so the syllables stay large and in order
  const lines = phraseLines(d.score.notes);
  const title = `${d.text}, as a two-note song: ${d.score.notes.map((n) => `${n.text} ${n.high ? "high" : "low"}`).join(", ")}. Touch a syllable to hear it.`;

  return (
    <section aria-label="Sing a phrase" className="flex min-h-[max(560px,calc(100svh-var(--transport)))] flex-col">
      {/* the upper field continues above the phrase and the lower field below it, so words never sit on the syllables */}
      <div className="bg-high px-4 pt-5 text-white sm:px-8 sm:pt-8">
        <h1 className="text-[34px] font-semibold leading-none sm:text-5xl">Sing the words back.</h1>
        <p className="mt-2 text-[17px] sm:text-xl">Touch a syllable to hear it. Play sings the whole phrase.</p>
      </div>
      {narrow && lines.length > 1 ? (
        <div role="group" aria-label={title} className="flex min-h-[260px] flex-1 flex-col gap-1 bg-white">
          {lines.map((l, j) => (
            <Bands key={j} notes={l.notes} total={l.total} interval={d.score.interval} active={active - l.from}
              points={voice ? d.points.filter((p) => p.t >= l.t0 - 0.2 && p.t <= l.t0 + l.total + 0.2).map((p) => ({ ...p, t: p.t - l.t0 })) : undefined}
              taps={voice ? d.taps.filter((t) => t >= l.t0 - 0.2 && t < l.t0 + l.total).map((t) => t - l.t0) : undefined}
              onSyllable={(i) => hearOne(l.from + i)} wanted={300} minLabel={0} maxPx="min(96px, 7svh)" lineBelow={12} className="min-h-[120px] flex-1"
              title={`Line ${j + 1} of ${lines.length}: ${l.notes.map((n) => `${n.text} ${n.high ? "high" : "low"}`).join(", ")}`} />
          ))}
        </div>
      ) : (
      <Bands notes={d.score.notes} total={d.score.total} interval={d.score.interval} active={active}
        points={voice ? d.points : undefined} taps={voice ? d.taps : undefined}
        onSyllable={hearOne} wanted={narrow ? 300 : 240} minLabel={0} maxPx={narrow ? "min(120px, 9svh)" : "min(160px, 17svh)"}
        lineBelow={narrow ? 10 : 9} className="min-h-[220px] flex-1"
        title={title} />
      )}
      <div className="bg-low px-4 pb-5 text-white sm:px-8 sm:pb-8">
        <p className="max-w-3xl text-[17px] leading-snug sm:text-xl">For people with aphasia after a stroke<span className="hidden sm:inline">, and the families and speech therapists who practice with them</span>: many can sing words they cannot say.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4 sm:gap-3">
          <Link href="/studio" className="btn btn-white !min-h-12 text-lg max-sm:w-full">Practice your own phrases</Link>
          <button type="button" className="btn btn-onfield !min-h-12 max-sm:flex-1 max-sm:!px-3" aria-pressed={voice} onClick={() => setVoice((v) => !v)}>{voice ? "Hide the voice" : "Show a sung voice"}</button>
          <button type="button" className="btn btn-onfield !min-h-12 max-sm:flex-1 max-sm:!px-3" onClick={() => { cancelAnimationFrame(raf.current); stopGuide(); setPlaying(false); setActive(-1); setK((k + 1) % demos.length); }}>
            Next phrase<span className="sr-only">: {next.text}</span>
          </button>
        </div>
        {voice && <p className="mt-2 text-[15px] max-sm:sr-only" role="status">The white line is a synthesized voice run through the same analysis as a real attempt; the marks on the seam are its taps.</p>}
      </div>
    </section>
  );
}
