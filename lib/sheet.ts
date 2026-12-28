// A phrase as standard notation: two pitches on a five-line staff, the person's own low note and a minor
// third above, one note per syllable, and the held last syllable as a longer note.
import type { Score } from "./compose";

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
/** How each pitch class is spelled for the low note (same spelling as the studio's note names). */
const SPELL: [number, -1 | 0 | 1][] = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];

export type Pitch = { midi: number; letter: number; octave: number; acc: -1 | 0 | 1; name: string };

export const midiOf = (f: number) => Math.round(69 + 12 * Math.log2(f / 440));
const accSign = (a: number) => (a < 0 ? "♭" : a > 0 ? "♯" : "");

export function spellLow(midi: number): Pitch {
  const pc = ((midi % 12) + 12) % 12;
  const [letter, acc] = SPELL[pc];
  const octave = Math.floor(midi / 12) - 1;
  return { midi, letter, octave, acc, name: `${LETTERS[letter]}${accSign(acc)}${octave}` };
}

/** The note a minor third (three semitones) above, spelled two letters up, as a third should be. */
export function thirdAbove(low: Pitch, semis = 3): Pitch {
  const midi = low.midi + semis;
  const letter = (low.letter + 2) % 7;
  const octave = low.octave + (low.letter + 2 >= 7 ? 1 : 0);
  const natural = (octave + 1) * 12 + NATURAL[letter];
  const acc = Math.max(-1, Math.min(1, midi - natural)) as -1 | 0 | 1;
  return { midi, letter, octave, acc, name: `${LETTERS[letter]}${accSign(acc)}${octave}` };
}

export type Clef = "bass" | "treble";
/** Bass clef for low and middle voices; treble once the low note is above A3. */
export const clefFor = (low: Pitch): Clef => (low.midi > 57 ? "treble" : "bass");

/** Diatonic steps above the staff's bottom line (G2 in bass clef, E4 in treble). Lines are even numbers 0..8. */
export function staffStep(p: Pitch, clef: Clef): number {
  const d = p.octave * 7 + p.letter;
  return d - (clef === "bass" ? 2 * 7 + 4 : 4 * 7 + 2);
}

/** Ledger lines a note needs: even steps below 0 or above 8, between the staff and the note. */
export function ledgers(step: number): number[] {
  const out: number[] = [];
  for (let s = -2; s >= step; s -= 2) out.push(s);
  for (let s = 10; s <= step; s += 2) out.push(s);
  return out;
}

export type SheetNote = { text: string; high: boolean; pitch: Pitch; step: number; kind: "quarter" | "half"; word?: number };
export type Sheet = { clef: Clef; low: Pitch; high: Pitch; bpm: number; notes: SheetNote[] };

/**
 * The phrase as notes. Every syllable is a quarter note at the pace's beat (the studio plays unstressed
 * ones a little shorter, 0.8 of a beat), and the last syllable, held 1.6 beats, is written as a half note.
 */
export function sheetFor(score: Score, baseHz: number): Sheet {
  const low = spellLow(midiOf(baseHz));
  const high = thirdAbove(low, score.interval);
  const clef = clefFor(low);
  const bpm = Math.round(score.sps * 60);
  const notes = score.notes.map((n, i) => {
    const pitch = n.high ? high : low;
    return { text: n.text, word: n.word, high: n.high, pitch, step: staffStep(pitch, clef), kind: i === score.notes.length - 1 ? "half" as const : "quarter" as const };
  });
  return { clef, low, high, bpm, notes };
}

/**
 * Splits a long phrase into staff lines of about four notes, as even as possible, so a phone can draw it at a
 * readable size (a 13-syllable phrase on one staff puts the words at about 6 px). Phrases of up to five notes stay
 * on one line. A break that would split a word moves one note either way when that keeps every line at 2 to 5 notes.
 */
export function systems(sheet: Sheet): Sheet[] {
  const notes = sheet.notes, n = notes.length;
  if (n <= 5) return [sheet];
  const lines = Math.ceil(n / 4);
  const wordStart = (j: number) => notes[j].word === undefined || notes[j].word !== notes[j - 1].word;
  const cuts: number[] = [0];
  for (let k = 1; k < lines; k++) {
    const ideal = Math.round((k * n) / lines);
    const next = Math.round(((k + 1) * n) / lines);
    const ok = (j: number) => j - cuts[cuts.length - 1] >= 2 && j - cuts[cuts.length - 1] <= 5 && next - j >= 2 && next - j <= 5;
    cuts.push([ideal, ideal + 1, ideal - 1].find((j) => j > 0 && j < n && ok(j) && wordStart(j)) ?? ideal);
  }
  cuts.push(n);
  return cuts.slice(1).map((end, k) => ({ ...sheet, notes: notes.slice(cuts[k], end) }));
}
