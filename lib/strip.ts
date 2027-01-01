// A phrase drawn small, as two sung bands in columns: one column per syllable, as wide as the syllable is long in time,
// the syllable written in the upper field when it is sung high and in the lower field when it is sung low.
// Columns wrap onto a new line on narrow screens instead of shrinking the words.
import type { Note } from "./compose";

export type StripColumn = { text: string; high: boolean; grow: number };

export function stripColumns(notes: Pick<Note, "text" | "high" | "dur">[]): StripColumn[] {
  const shortest = Math.min(...notes.map((n) => n.dur).filter((d) => d > 0), Infinity);
  return notes.map((n) => ({ text: n.text, high: n.high, grow: Number.isFinite(shortest) && n.dur > 0 ? Math.round((n.dur / shortest) * 100) / 100 : 1 }));
}

/** The phrase in words, for a screen reader: "Good (high), mor (high), ning (low)". */
export const stripWords = (cols: StripColumn[]) => cols.map((c) => `${c.text} (${c.high ? "high" : "low"})`).join(", ");
