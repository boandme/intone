import { describe, expect, it } from "vitest";
import { bandOf, bandX, bandY, BAND_PAD } from "@/lib/bands";

describe("sung bands", () => {
  it("puts the low note in the middle of the lower field and the high note in the middle of the upper field", () => {
    expect(bandY(0, 3)).toBe(750);
    expect(bandY(3, 3)).toBe(250);
    expect(bandY(1.5, 3)).toBe(500);
  });
  it("keeps far-off pitches inside the drawing", () => {
    expect(bandY(12, 3)).toBe(20);
    expect(bandY(-9, 3)).toBe(980);
  });
  it("names the band a pitch is sung in by the seam half way between the notes", () => {
    expect(bandOf(2.9)).toBe("high");
    expect(bandOf(1.4)).toBe("low");
  });
  it("spans the phrase across the full width", () => {
    expect(bandX(0, 4)).toBe(BAND_PAD);
    expect(bandX(4, 4)).toBe(1000 - BAND_PAD);
    expect(bandX(2, 4)).toBe(500);
  });
});

import { stripColumns, stripWords } from "@/lib/strip";
describe("phrase strips", () => {
  it("gives each syllable a column as wide as it is long in time, in its band", () => {
    const cols = stripColumns([{ text: "Good", high: true, dur: 1 }, { text: "mor", high: true, dur: 1 }, { text: "ning", high: false, dur: 1.6 }]);
    expect(cols.map((c) => c.grow)).toEqual([1, 1, 1.6]);
    expect(stripWords(cols)).toBe("Good (high), mor (high), ning (low)");
  });
  it("copes with an empty phrase and zero lengths", () => {
    expect(stripColumns([])).toEqual([]);
    expect(stripColumns([{ text: "a", high: false, dur: 0 }])[0].grow).toBe(1);
  });
});
