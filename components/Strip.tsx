import type { StripColumn } from "@/lib/strip";

/**
 * A phrase as a small pair of sung bands: rose above for the high note, blue below for the low note, one column per syllable.
 * `soft` draws the fields pale (a phrase not chosen); `onColumn` turns every syllable into a button (the high and low note editor).
 */
export function Strip({ cols, soft = false, size = "md", onColumn, disabled }: {
  cols: StripColumn[]; soft?: boolean; size?: "md" | "lg";
  onColumn?: (i: number) => void; disabled?: boolean;
}) {
  const cell = size === "lg" ? "min-h-12 text-xl" : "min-h-9 text-lg";
  const hi = soft ? "bg-high-soft text-high" : "bg-high text-white";
  const lo = soft ? "bg-low-soft text-low" : "bg-low text-white";
  return (
    <span className="strip flex w-full flex-wrap gap-y-1" aria-hidden={onColumn ? undefined : true}>
      {cols.map((c, i) => {
        const label = <span className={`${c.high ? "font-bold" : "font-normal"} whitespace-nowrap px-1.5 leading-none`}>{c.text}</span>;
        const top = <span className={`flex ${cell} items-center justify-center ${hi}`}>{c.high && label}</span>;
        const bottom = <span className={`flex ${cell} items-center justify-center ${lo}`}>{!c.high && label}</span>;
        const style = { flexGrow: c.grow, flexBasis: 0 };
        return onColumn ? (
          <button key={i} type="button" disabled={disabled} onClick={() => onColumn(i)} style={style}
            className="strip-col flex min-w-11 flex-col hover:underline disabled:opacity-60"
            aria-label={`${c.text}, ${c.high ? "high" : "low"} note. Switch to ${c.high ? "low" : "high"}.`}>
            {top}{bottom}
          </button>
        ) : (
          <span key={i} style={style} className="flex min-w-fit flex-col">{top}{bottom}</span>
        );
      })}
    </span>
  );
}
