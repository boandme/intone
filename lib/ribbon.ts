// Map an attempt onto the score's timeline so the sung trace can be drawn over the target notes.
import type { Score } from "./compose";
import type { Attempt } from "./score";

export type RibbonPoint = { t: number; st: number | null };

export function ribbonPoints(a: Attempt, score: Score, maxPoints = 400): RibbonPoint[] {
  if (!a.span) return [];
  const [s0, s1] = a.span;
  const knotsX: number[] = [s0], knotsY: number[] = [0];
  if (a.alignment === "nuclei" && a.nuclei.length === score.notes.length) {
    a.nuclei.forEach((t, k) => {
      const n = score.notes[k];
      const y = n.start + Math.min(0.3, n.dur * 0.3);
      if (t > knotsX[knotsX.length - 1] && y > knotsY[knotsY.length - 1]) { knotsX.push(t); knotsY.push(y); }
    });
  }
  if (s1 > knotsX[knotsX.length - 1]) { knotsX.push(s1); knotsY.push(score.total); }
  const map = (t: number) => {
    if (t <= knotsX[0]) return knotsY[0] - (knotsX[0] - t);
    for (let k = 1; k < knotsX.length; k++) {
      if (t <= knotsX[k]) {
        const u = (t - knotsX[k - 1]) / (knotsX[k] - knotsX[k - 1]);
        return knotsY[k - 1] + u * (knotsY[k] - knotsY[k - 1]);
      }
    }
    return score.total + (t - knotsX[knotsX.length - 1]);
  };
  const inSpan = a.frames.filter((f) => f.t >= s0 - 0.05 && f.t <= s1 + 0.05);
  const step = Math.max(1, Math.ceil(inSpan.length / maxPoints));
  const pts: RibbonPoint[] = [];
  for (let i = 0; i < inSpan.length; i += step) {
    const f = inSpan[i];
    pts.push({ t: +map(f.t).toFixed(3), st: f.st === null ? null : +f.st.toFixed(2) });
  }
  return pts;
}

export function mapTaps(a: Attempt, score: Score): number[] {
  if (!a.span) return [];
  const [s0, s1] = a.span;
  const k = score.total / Math.max(0.1, s1 - s0);
  return a.taps.map((t) => (t - s0) * k);
}

// Largest label size (in viewBox units, at most `wanted`) at which each syllable label, centred under its note,
// stays clear of its neighbours and of the ends. Widths are estimated for Lexend: about 0.64 em a character, 0.7 bold.
export function fitLabelSize(
  notes: { text: string; start: number; dur: number; high?: boolean }[],
  total: number, wanted: number, width = 1000, padX = 18, min = 16, stride = 1,
): number {
  if (!notes.length) return wanted;
  const x = (t: number) => padX + (Math.max(-0.3, Math.min(total + 0.3, t)) / Math.max(0.1, total)) * (width - 2 * padX);
  const half = (n: { text: string; high?: boolean }) => (n.text.length * (n.high ? 0.7 : 0.64)) / 2; // half-width per unit of font size
  const centre = notes.map((n) => (x(n.start) + x(n.start + n.dur)) / 2);
  let fs = wanted;
  // stride 2: labels alternate between two rows, so each only has to clear the one two notes on
  for (let k = 0; k + stride < notes.length; k++) {
    const room = centre[k + stride] - centre[k];
    fs = Math.min(fs, room / (half(notes[k]) + half(notes[k + stride]) + 0.35));
  }
  fs = Math.min(fs, centre[0] / half(notes[0]), (width - centre[notes.length - 1]) / half(notes[notes.length - 1]));
  return Math.max(min, Math.floor(fs));
}

/** Label size and rows: one row if the labels fit at `readable` or more, otherwise two alternating rows when that makes them larger. */
export function labelLayout(
  notes: { text: string; start: number; dur: number; high?: boolean }[],
  total: number, wanted: number, readable: number, width = 1000, padX = 18,
): { fs: number; rows: 1 | 2 } {
  const one = fitLabelSize(notes, total, wanted, width, padX);
  if (one >= readable || notes.length < 3) return { fs: one, rows: 1 };
  // two rows: the end labels are kept inside the drawing (labelX), so only same-row neighbours limit the size
  const x = (t: number) => padX + (Math.max(-0.3, Math.min(total + 0.3, t)) / Math.max(0.1, total)) * (width - 2 * padX);
  const centre = notes.map((n) => (x(n.start) + x(n.start + n.dur)) / 2);
  const half = (n: { text: string; high?: boolean }) => (n.text.length * (n.high ? 0.7 : 0.64)) / 2;
  const fits = (fs: number) => notes.every((n, k) => k + 2 >= notes.length
    || labelX(centre[k + 2], half(notes[k + 2]) * fs, width) - half(notes[k + 2]) * fs - (labelX(centre[k], half(n) * fs, width) + half(n) * fs) >= 0.35 * fs);
  let two = Math.floor(wanted);
  while (two > one && !fits(two)) two--;
  return two > one ? { fs: two, rows: 2 } : { fs: one, rows: 1 };
}

/** A label's centre, moved in just enough to keep a label of half-width `hw` inside 0..width. */
export function labelX(centre: number, hw: number, width = 1000): number {
  return Math.min(width - hw, Math.max(hw, centre));
}

/**
 * On a phone a long phrase is set as lines, like the systems of a score: whole words only, each line its own pair of bands,
 * so the syllables stay large and read in order, left to right and then down. Each line is re-timed from 0.
 */
export type PhraseLine<N> = { from: number; notes: N[]; total: number; t0: number };
export function phraseLines<N extends { text: string; word: number; start: number; dur: number }>(notes: N[], maxChars?: number): PhraseLine<N>[] {
  const words: N[][] = [];
  for (const n of notes) { const w = words[words.length - 1]; if (w && w[0].word === n.word) w.push(n); else words.push([n]); }
  const chars = (ns: N[]) => ns.reduce((s, n) => s + n.text.length, 0);
  const groups: N[][] = [];
  if (maxChars === undefined) {
    // two lines at most, broken between the words where the longer line is shortest; two syllables or one word stay on one line
    if (notes.length < 3 || words.length < 2) groups.push([...notes]);
    else {
      let best = 1, bestLen = Infinity;
      for (let k = 1; k < words.length; k++) {
        const len = Math.max(chars(words.slice(0, k).flat()), chars(words.slice(k).flat()));
        if (len < bestLen) { best = k; bestLen = len; }
      }
      groups.push(words.slice(0, best).flat(), words.slice(best).flat());
    }
  } else for (const w of words) {
    const g = groups[groups.length - 1];
    if (g && chars(g) + chars(w) <= maxChars) g.push(...w); else groups.push([...w]);
  }
  let from = 0;
  return groups.map((g) => {
    const t0 = g[0].start;
    const line = { from, t0, notes: g.map((n) => ({ ...n, start: n.start - t0 })), total: g.reduce((s, n) => s + n.dur, 0) };
    from += g.length;
    return line;
  });
}
