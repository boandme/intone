import Link from "next/link";
import { dictionary } from "cmu-pronouncing-dictionary";
import { analyzePhrase } from "@/lib/syllables";
import { compose } from "@/lib/compose";
import { synthAttempt } from "@/lib/synth";
import { scoreAttempt } from "@/lib/score";
import { ribbonPoints, mapTaps } from "@/lib/ribbon";
import { STEPS } from "@/lib/steps";
import { Bands } from "@/components/Bands";
import { HomeBands, type Demo } from "./HomeBands";

const D = dictionary as Record<string, string>;

function demo(text: string): Demo {
  const score = compose(analyzePhrase(text, D).syllables, 1);
  const a = synthAttempt(score, { base: 143, stretch: 1.12, stepSemis: 2.7, seed: 11 });
  const at = scoreAttempt(a.samples, a.sr, score, 147, a.taps);
  return { text, score, points: ribbonPoints(at, score), taps: mapTaps(at, score) };
}

const PRACTICE: [string, string][] = [
  ["Type their phrases", "“Good morning, Maria.” “I need the bathroom.” Intone finds each syllable and its stress in a pronouncing dictionary of more than 130,000 entries and writes the melody: stressed syllables high, the rest low, the last one held."],
  ["Sing and tap", "The guide hums or sings at a pitch that suits their voice while a pad pulses once per syllable. They sing along and tap with the left hand, the core of MIT, at whatever support step they are on."],
  ["See the voice", "A pitch tracker draws their voice over the melody. Feedback is about shape and beat, never perfect pitch: did the voice step up on “mor”? Were the taps even? Then one suggestion for what to do next."],
];

/* A small two-band strip at the head of each measure: the words set high and low, then the taps under them, then the voice drawn under the words. */
function Motif({ stage }: { stage: 0 | 1 | 2 }) {
  const syl: [string, number, boolean][] = [["Good", 22, false], ["mor", 122, true], ["ning", 212, false]];
  return (
    <svg viewBox="0 0 300 104" className="mb-4 block h-auto w-full max-w-[20rem]" aria-hidden="true" focusable="false">
      <rect x="0" y="0" width="300" height="44" fill="var(--color-high)" />
      <rect x="0" y="44" width="300" height="44" fill="var(--color-low)" />
      {syl.map(([t, x, hi]) => (
        <text key={t} x={x} y={hi ? 30 : 74} fill="#fff" fontSize="25" fontWeight="600">{t}</text>
      ))}
      {stage >= 1 && syl.map(([t, x]) => <circle key={t} cx={x + 24} cy="97" r="5" fill="var(--color-ink)" />)}
      {stage >= 2 && <path d="M18 82 L78 82 C98 82 104 38 122 38 L170 38 C190 38 196 82 212 82 L290 82" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

export default function Home() {
  const demos = ["Good morning, Maria", "I want coffee", "Thank you", "Call my daughter"].map(demo);
  return (
    <div>
      <HomeBands demos={demos} />

      <div className="paper-edge">
        <section aria-labelledby="how-h" className="mx-auto max-w-6xl px-4 pt-12 pb-10">
          <h2 id="how-h" className="text-3xl font-semibold sm:text-4xl">How a practice works</h2>
          {/* three measures of one line of music, divided by bar lines, ending on the final double bar */}
          <ol className="mt-6 grid border-y-[3px] border-ink md:grid-cols-3">
            {PRACTICE.map(([h, p], i) => (
              <li key={h} className={`px-0 py-5 md:px-6 md:py-6 ${i < 2 ? "border-b-2 border-ink md:border-b-0 md:border-r-2" : "md:border-r-[8px] md:[border-right-style:double]"} ${i === 0 ? "md:pl-0" : ""}`}>
                <Motif stage={i as 0 | 1 | 2} />
                <h3 className="text-2xl font-semibold">{h}</h3>
                <p className="mt-2 text-muted">{p}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="steps-h" className="mx-auto max-w-6xl px-4 pb-12">
          <h2 id="steps-h" className="text-3xl font-semibold sm:text-4xl">Six steps, from most help to none</h2>
          <p className="mt-3 max-w-3xl text-muted">MIT fades support step by step until the person says the phrase on their own. A therapist picks the step; Intone runs it the same way every time, between sessions. The bar under each step is how much of the guide&apos;s voice is left.</p>
          <ol className="mt-6 grid gap-x-3 gap-y-6 sm:grid-cols-2 lg:grid-cols-6" aria-label="The six support steps">
            {STEPS.map((s, i) => (
              <li key={s.id}>
                <Link href={`/studio/?step=${s.id}`} className="group block">
                  <span className="mark">{s.n}</span>
                  <span className="mt-3 block h-4 border-2 border-ink" aria-hidden="true"><span className="block h-full bg-high" style={{ width: `${[100, 100, 55, 30, 18, 0][i]}%` }} /></span>
                  <span className="mt-3 block text-xl font-semibold leading-tight group-hover:underline">{s.name}</span>
                  <span className="mt-1 block text-[17px] text-muted">{s.short}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="book-h" className="mx-auto max-w-6xl px-4 pb-12">
          <h2 id="book-h" className="text-3xl font-semibold sm:text-4xl">A songbook of the phrases you practice</h2>
          <p className="mt-3 max-w-3xl text-muted">Every practiced phrase becomes a strip of its own song, with the voice drawn over it. The songbook stacks them like a printed songbook, and prints a one-page summary for the next therapy visit, with a suggested next step for each phrase. The <Link className="font-semibold text-ink underline underline-offset-4 hover:decoration-2" href="/sheet">phrase sheet</Link> prints the phrases as sheet music at the singer&apos;s own notes, to sing from on paper.</p>
          <div className="mt-6 border-y-[3px] border-ink">
            {demos.slice(1).map((d) => (
              <figure key={d.text} className="grid items-stretch border-b-2 border-ink last:border-b-0 sm:grid-cols-[14rem_1fr]">
                <figcaption className="px-1 py-3 text-2xl font-semibold sm:py-0 sm:self-center">{d.text}</figcaption>
                <Bands notes={d.score.notes} total={d.score.total} points={d.points} taps={d.taps} wanted={200} maxPx={52} lineBelow={14} className="h-44" title={`Example strip for ${d.text}, with a sung attempt drawn over it`} />
              </figure>
            ))}
          </div>
          <p className="mt-3 text-[15px] text-muted">Examples on this page use a synthesized voice run through the same analysis as a real attempt.</p>
        </section>

        <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 md:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold">Why this matters</h2>
            <p className="mt-3 text-muted">About 2 million people in the United States live with aphasia, and stroke is its leading cause (NIDCD). MIT asks a clinician to sing every phrase with the person and tap their hand, which makes practice depend on therapy hours. At home, alone, it is hard to know whether the melody went up in the right place or the beat held.</p>
            <p className="mt-3 text-muted">The evidence is promising but mixed, and research suggests rhythm does much of the work. So Intone scores rhythm on its own, and a therapist can switch melody feedback off.</p>
            <Link href="/how" className="mt-4 inline-block font-semibold underline underline-offset-4 hover:decoration-2">How it works, sources and limits</Link>
          </div>
          <div>
            <h2 className="text-3xl font-semibold">Built to be safe to use</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>An educational practice tool, not a medical device. It does not diagnose or replace therapy.</li>
              <li>Microphone audio is analyzed in the browser and thrown away; only scores and the drawn line are saved, on this device.</li>
              <li>It says &ldquo;I couldn&apos;t hear that&rdquo; instead of inventing a score.</li>
              <li>Large type and a big tap target. The space bar also taps, so a keyboard or an adaptive switch that sends a key press works.</li>
            </ul>
            <p className="mt-5"><Link href="/setup" className="btn btn-ghost">I&apos;m a speech therapist: send home a plan</Link></p>
          </div>
        </section>
      </div>
    </div>
  );
}
