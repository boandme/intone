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
