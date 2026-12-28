import { describe, expect, it } from "vitest";
import { dictionary } from "cmu-pronouncing-dictionary";
import { analyzePhrase } from "@/lib/syllables";
import { compose } from "@/lib/compose";
import { VOICE_PRESETS, noteName } from "@/lib/notes";
import { clefFor, ledgers, midiOf, sheetFor, spellLow, staffStep, systems, thirdAbove } from "@/lib/sheet";

const D = dictionary as Record<string, string>;
const score = (t: string, sps = 1) => compose(analyzePhrase(t, D).syllables, sps);

describe("phrase sheet", () => {
  it("spells the low note as the studio names it, and the third two letters up", () => {
    for (const v of VOICE_PRESETS) expect(spellLow(midiOf(v.base)).name).toBe(noteName(v.base));
    expect(thirdAbove(spellLow(midiOf(147))).name).toBe("F3"); // D3 -> F3
    expect(thirdAbove(spellLow(midiOf(110))).name).toBe("C3"); // A2 -> C3
    expect(thirdAbove(spellLow(midiOf(131))).name).toBe("E♭3"); // C3 -> E♭3
    expect(thirdAbove(spellLow(midiOf(175))).name).toBe("A♭3"); // F3 -> A♭3
    expect(thirdAbove(spellLow(midiOf(220))).name).toBe("C4"); // A3 -> C4, crossing the octave
  });
  it("is always three semitones", () => {
    for (let m = 40; m < 70; m++) { const lo = spellLow(m); expect(thirdAbove(lo).midi - lo.midi).toBe(3); }
  });
  it("places notes on the staff", () => {
    expect(staffStep(spellLow(43), "bass")).toBe(0); // G2 bottom line
    expect(staffStep(spellLow(57), "bass")).toBe(8); // A3 top line
    expect(staffStep(spellLow(60), "bass")).toBe(10); // C4 one ledger line above
    expect(staffStep(spellLow(64), "treble")).toBe(0); // E4 bottom line in treble
    expect(ledgers(10)).toEqual([10]);
    expect(ledgers(-3)).toEqual([-2]);
    expect(ledgers(4)).toEqual([]);
  });
  it("uses bass clef up to A3 and treble above", () => {
    expect(clefFor(spellLow(57))).toBe("bass");
    expect(clefFor(spellLow(59))).toBe("treble");
  });
  it("writes one note per syllable, stressed high, the last held as a half note, tempo from the pace", () => {
    const s = sheetFor(score("Good morning", 1), 147);
    expect(s.notes.map((n) => n.pitch.name)).toEqual(["F3", "F3", "D3"]);
    expect(s.notes.map((n) => n.kind)).toEqual(["quarter", "quarter", "half"]);
    expect(s.bpm).toBe(60);
    expect(sheetFor(score("Good morning", 0.7), 147).bpm).toBe(42);
    expect(s.clef).toBe("bass");
  });
  it("keeps every note within three ledger lines over the studio's whole range", () => {
    for (let f = 80; f <= 330; f += 5) {
      const s = sheetFor(score("I want coffee"), f);
      for (const n of s.notes) expect(n.step).toBeGreaterThanOrEqual(-6), expect(n.step).toBeLessThanOrEqual(14);
    }
  });
});

describe("systems", () => {
  it("does not split a word across lines when a nearby break keeps lines even", () => {
    // Please tell my daugh-ter I will call her back af-ter lunch: 13 syllables, words 0..10
    const words = [0, 1, 2, 3, 3, 4, 5, 6, 7, 8, 9, 9, 10];
    const sh = { ...make(13), notes: make(13).notes.map((x, i) => ({ ...x, word: words[i] })) };
    const lines = systems(sh);
    for (let k = 1; k < lines.length; k++) expect(lines[k].notes[0].word).not.toBe(lines[k - 1].notes.at(-1)!.word);
    expect(lines.every((l) => l.notes.length >= 2 && l.notes.length <= 5)).toBe(true);
    expect(lines.flatMap((l) => l.notes)).toHaveLength(13);
  });
  const note = (i: number) => ({ text: `s${i}`, high: i % 2 === 0, pitch: { name: "C3", midi: 48, letter: 0, octave: 3, acc: 0 as const }, step: 4, kind: "quarter" as const });
  const make = (n: number) => ({ clef: "bass" as const, low: note(0).pitch, high: note(0).pitch, bpm: 90, notes: Array.from({ length: n }, (_, i) => note(i)) });
  it("keeps short phrases on one line", () => {
    expect(systems(make(3))).toHaveLength(1);
    expect(systems(make(5))).toHaveLength(1);
  });
  it("splits long phrases into even lines of at most four notes, in order", () => {
    expect(systems(make(6)).map((s) => s.notes.length)).toEqual([3, 3]);
    expect(systems(make(7)).map((s) => s.notes.length)).toEqual([4, 3]);
    expect(systems(make(13)).map((s) => s.notes.length)).toEqual([3, 4, 3, 3]);
    expect(systems(make(16)).map((s) => s.notes.length)).toEqual([4, 4, 4, 4]);
    expect(systems(make(16)).flatMap((s) => s.notes.map((n) => n.text))).toEqual(make(16).notes.map((n) => n.text));
  });
});
