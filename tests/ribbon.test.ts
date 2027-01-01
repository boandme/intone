import { describe, it, expect } from "vitest";
import { dictionary } from "cmu-pronouncing-dictionary";
import { analyzePhrase } from "@/lib/syllables";
import { compose } from "@/lib/compose";
import { fitLabelSize, labelLayout } from "@/lib/ribbon";

const D = dictionary as Record<string, string>;
const score = (t: string) => compose(analyzePhrase(t, D).syllables, 1);
const gaps = (t: string, fs: number) => {
  const s = score(t);
  const x = (u: number) => 18 + (u / s.total) * (1000 - 36);
  const c = s.notes.map((n) => (x(n.start) + x(n.start + n.dur)) / 2);
  const h = s.notes.map((n) => (n.text.length * (n.high ? 0.7 : 0.64) * fs) / 2);
  return c.slice(1).map((ck, k) => ck - c[k] - h[k] - h[k + 1]);
};

describe("syllable label size", () => {
  it("keeps a short phrase at the size asked for", () => {
    const s = score("Thank you");
    expect(fitLabelSize(s.notes, s.total, 62)).toBe(62);
  });
  it("shrinks labels that would run together on a phone", () => {
    const s = score("Good morning, Maria");
    const fs = fitLabelSize(s.notes, s.total, 62);
    expect(fs).toBeLessThan(62);
    expect(Math.min(...gaps("Good morning, Maria", fs))).toBeGreaterThan(0);
  });
  it("never goes below the smallest readable size", () => {
    const s = score("Supercalifragilistic expialidocious international");
    expect(fitLabelSize(s.notes, s.total, 62)).toBeGreaterThanOrEqual(16);
  });
  it("puts a long phrase's labels on two alternating rows on a phone, larger than one row allows", () => {
    const s = score("Please tell my daughter I will call her back this evening");
    const one = fitLabelSize(s.notes, s.total, 44);
    const l = labelLayout(s.notes, s.total, 44, 40);
    expect(one).toBeLessThan(40);
    expect(l.rows).toBe(2);
    expect(l.fs).toBeGreaterThan(one);
  });
  it("keeps one row when the labels already fit", () => {
    const s = score("Good morning");
    expect(labelLayout(s.notes, s.total, 62, 40)).toEqual({ fs: 62, rows: 1 });
  });
});

import { phraseLines } from "@/lib/ribbon";
describe("phrase lines on a phone", () => {
  const n = (text: string, word: number, start: number, dur = 1) => ({ text, word, start, dur, high: false, i: 0 });
  it("breaks a long phrase between words only, and re-times each line from zero", () => {
    const lines = phraseLines([n("Good", 0, 0), n("mor", 1, 1), n("ning", 1, 2), n("Ma", 2, 3), n("ri", 2, 4), n("a", 2, 5, 1.6)], 12);
    expect(lines.map((l) => l.notes.map((x) => x.text).join(" "))).toEqual(["Good mor ning", "Ma ri a"]);
    expect(lines[1]).toMatchObject({ from: 3, t0: 3, total: 3.6 });
    expect(lines[1].notes[0].start).toBe(0);
  });
  it("by default balances a phrase over two lines", () => {
    const join = (ls: { notes: { text: string }[] }[]) => ls.map((l) => l.notes.map((x) => x.text).join(" "));
    expect(join(phraseLines([n("Good", 0, 0), n("mor", 1, 1), n("ning", 1, 2), n("Ma", 2, 3), n("ri", 2, 4), n("a", 2, 5)]))).toEqual(["Good mor ning", "Ma ri a"]);
    expect(join(phraseLines([n("I", 0, 0), n("want", 1, 1), n("cof", 2, 2), n("fee", 2, 3)]))).toEqual(["I want", "cof fee"]);
    expect(join(phraseLines([n("Call", 0, 0), n("my", 1, 1), n("daugh", 2, 2), n("ter", 2, 3)]))).toEqual(["Call my", "daugh ter"]);
    expect(phraseLines([n("Thank", 0, 0), n("you", 1, 1)])).toHaveLength(1);
  });
  it("keeps a short phrase on one line and never splits a word", () => {
    expect(phraseLines([n("Thank", 0, 0), n("you", 1, 1)], 12)).toHaveLength(1);
    expect(phraseLines([n("won", 0, 0), n("der", 0, 1), n("ful", 0, 2)], 4)).toHaveLength(1);
  });
});
