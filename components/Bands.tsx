"use client";
import type { Note } from "@/lib/compose";
import { labelLayout, labelX, phraseLines, type RibbonPoint } from "@/lib/ribbon";
import { bandX, bandY, BAND_PAD } from "@/lib/bands";

type Props = {
  notes: Note[]; total: number; interval?: number;
  /** the syllable being heard now: it lights */
  active?: number;
  points?: RibbonPoint[]; taps?: number[]; statuses?: (boolean | null)[]; playhead?: number | null;
  /** touch a syllable to hear it */
  onSyllable?: (i: number) => void;
  /** fitted label size asked for, in thousandths of the width; capped by maxPx */
  wanted?: number; maxPx?: number | string; minLabel?: number;
  /** where the syllable rows sit, in percent of the height: the middle of each field unless text shares the field */
  highAt?: number; lowAt?: number; rowGap?: number;
  /** how far below the syllable's middle its note line runs (percent of the height), so the voice underlines the words instead of striking them out */
  lineBelow?: number;
  className?: string; style?: React.CSSProperties;
  /** what the drawing shows, for screen readers */
  title?: string;
  children?: React.ReactNode;
};

/**
 * The phrase as two sung bands: the upper field is the high note, the lower field the low note, edge to edge.
 * Each syllable is set huge in the band it is sung in, at the time it is sung. The singer's voice is drawn
 * across the full width over the bands, taps are marks on the seam.
 */
export function Bands({ notes, total, interval = 3, active = -1, points, taps, statuses, playhead = null, onSyllable, wanted = 240, maxPx = 160, minLabel = 0, highAt = 25, lowAt = 75, rowGap = 11, lineBelow = 9, className = "", style, title, children }: Props) {
  const { fs, rows } = labelLayout(notes, total, wanted, minLabel, 1000, BAND_PAD);
  const segs: string[] = [];
  let cur = "";
  // with two rows of syllables the voice runs under the lower row, so it never strikes a syllable out
  const under = lineBelow + (rows === 2 ? rowGap : 0);
  const sm = smooth(points ?? []);
  for (const p of sm) {
    if (p.st === null) { if (cur) segs.push(cur); cur = ""; continue; }
    cur += `${cur ? "L" : "M"}${bandX(p.t, total).toFixed(1)},${bandY(p.st, interval, (highAt + under) * 10, (lowAt + under) * 10).toFixed(1)} `;
  }
  if (cur) segs.push(cur);
  const words = notes.map((n) => `${n.text} (${n.high ? "high" : "low"})`).join(", ");
  const Tag = onSyllable ? "button" : "span";
  return (
    <div className={`bands ${className}`} style={style} role="group" aria-label={title ?? `The melody: ${words}`}>
      <div className="band band-high" aria-hidden="true" />
      <div className="band band-low" aria-hidden="true" />
      {notes.map((n, k) => {
        const mid = labelX(bandX(n.start + n.dur / 2, total), (n.text.length * (n.high ? 0.7 : 0.64) * fs) / 2 + 24) / 10;
        const row = rows === 2 ? (k % 2 === 0 ? -1 : 1) : 0;
        const top = (n.high ? highAt : lowAt) + row * rowGap;
        const mark = statuses?.[k] === true ? "ok" : statuses?.[k] === false ? "miss" : undefined;
        return (
          <Tag key={k} className={`syl ${n.high ? "syl-high" : "syl-low"}`} data-on={k === active} data-mark={mark}
            style={{ left: `${mid}%`, top: `${top}%`, ["--fs" as string]: fs, ["--max" as string]: typeof maxPx === "number" ? `${maxPx}px` : maxPx }}
            {...(onSyllable ? { type: "button", onClick: () => onSyllable(k), "aria-label": `${n.text}, ${n.high ? "high" : "low"} note${mark ? (mark === "ok" ? ", reached" : ", missed") : ""}. Hear it.` } : {})}>
            {n.text}
            {!onSyllable && <span className="sr-only">, {n.high ? "high" : "low"} note{mark ? (mark === "ok" ? ", reached" : ", missed") : ""}</span>}
          </Tag>
        );
      })}
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
        {(taps ?? []).map((t, k) => (
          <g key={`t${k}`}>
            <line x1={bandX(t, total)} x2={bandX(t, total)} y1={475} y2={525} stroke="#16181d" strokeWidth={11} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
            <line x1={bandX(t, total)} x2={bandX(t, total)} y1={475} y2={525} stroke="#fff" strokeWidth={5} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
          </g>
        ))}
        {segs.map((d, k) => <path key={`e${k}`} d={d} fill="none" stroke="#16181d" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
        {segs.map((d, k) => <path key={`v${k}`} d={d} fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
        {playhead !== null && <line x1={bandX(playhead, total)} x2={bandX(playhead, total)} y1={0} y2={1000} stroke="#fff" strokeWidth={2} strokeDasharray="8 8" vectorEffect="non-scaling-stroke" />}
      </svg>
      {children}
    </div>
  );
}

/** A short running average over the voice, so vibrato does not read as a wrong note at this scale. Gaps stay gaps. */
function smooth(pts: RibbonPoint[], r = 3): RibbonPoint[] {
  return pts.map((p, i) => {
    if (p.st === null) return p;
    let sum = 0, n = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(pts.length - 1, i + r); j++) { const v = pts[j].st; if (v !== null) { sum += v; n++; } }
    return { t: p.t, st: sum / n };
  });
}

/**
 * On a phone: the phrase set as lines of whole words (like the systems of a score), each line its own pair of bands,
 * read left to right and then down. Lighting, taps, marks, the playhead and the voice are cut to each line's time.
 */
export function BandLines(props: Props & { lineClass?: string; lineMax?: number | string }) {
  const { notes, total, active = -1, points, taps, statuses, playhead = null, onSyllable, title, lineClass = "min-h-[120px] flex-1", lineMax = "min(96px, 7svh)", className = "", style, children, ...rest } = props;
  const lines = phraseLines(notes);
  if (lines.length < 2) return <Bands {...props} minLabel={0} />;
  return (
    <div role="group" aria-label={title} className={`flex flex-col gap-1 bg-white ${className}`} style={style}>
      {lines.map((l, j) => {
        const end = l.t0 + l.total;
        return (
          <Bands key={j} {...rest} notes={l.notes} total={l.total} active={active - l.from} minLabel={0} maxPx={lineMax} wanted={300}
            points={points?.filter((p) => p.t >= l.t0 - 0.2 && p.t <= end + 0.2).map((p) => ({ ...p, t: p.t - l.t0 }))}
            taps={taps?.filter((t) => t >= l.t0 - 0.2 && (t < end || j === lines.length - 1)).map((t) => t - l.t0)}
            statuses={statuses?.slice(l.from, l.from + l.notes.length)}
            playhead={playhead !== null && playhead >= l.t0 && (playhead < end || j === lines.length - 1) ? playhead - l.t0 : null}
            onSyllable={onSyllable ? (i) => onSyllable(l.from + i) : undefined} className={lineClass}
            title={`Line ${j + 1} of ${lines.length}: ${l.notes.map((n) => `${n.text} ${n.high ? "high" : "low"}`).join(", ")}`} />
        );
      })}
      {children}
    </div>
  );
}
