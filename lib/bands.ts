// Geometry of the two sung bands, in a 1000 by 1000 drawing stretched over the window.
// The high note sits at the middle of the upper field, the low note at the middle of the lower field,
// so a voice that steps up a minor third crosses the seam.

export const BAND_PAD = 40;

/** x of a time in the phrase, kept just inside the window's edges. */
export function bandX(t: number, total: number, width = 1000, pad = BAND_PAD): number {
  return pad + (Math.max(-0.3, Math.min(total + 0.3, t)) / Math.max(0.1, total)) * (width - 2 * pad);
}

/** y of a pitch in semitones above the low note: the low note at `lo` (750), the high note at `hi` (250), clamped inside the drawing. */
export function bandY(st: number, interval = 3, hi = 250, lo = 750): number {
  return Math.max(20, Math.min(980, lo - (st / Math.max(0.5, interval)) * (lo - hi)));
}

/** Which band a pitch falls in: above the seam (half way between the notes) is the high band. */
export function bandOf(st: number, interval = 3): "high" | "low" {
  return st >= interval / 2 ? "high" : "low";
}
