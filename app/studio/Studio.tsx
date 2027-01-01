"use client";
import { Strip } from "@/components/Strip";
import { stripColumns, type StripColumn } from "@/lib/strip";
import { apiFetch } from "@/lib/api-client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import type { Score } from "@/lib/compose";
import { MAX_WORDS, tokenize, type Syllable, type WordInfo } from "@/lib/syllables";
import { STEPS, stepById, type StepId } from "@/lib/steps";

/** True on phone-width screens, where the ribbon needs a taller drawing and bigger syllables to stay readable. */
function useNarrow(max = 640) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(`(max-width: ${max}px)`);
    const on = () => setNarrow(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [max]);
  return narrow;
}
import { load, save, uid, decodePlan, restorePhrase, type State, type Phrase } from "@/lib/store";
import { audio, getMic, playGuide, playSyllable, record, speak, stopGuide, tick, type Recorder } from "@/lib/audio";
import { noteMarks, scoreAttempt, type Attempt } from "@/lib/score";
import { ribbonPoints, mapTaps, type RibbonPoint } from "@/lib/ribbon";
import { exampleOptions } from "@/lib/example";
import { synthAttempt } from "@/lib/synth";
import { track, voicedMask, median, downsample, yin } from "@/lib/pitch";
import { semitones } from "@/lib/compose";
import { noteName, VOICE_PRESETS } from "@/lib/notes";
import { BandLines, Bands } from "@/components/Bands";
import { usePlay } from "@/components/Transport";
import { Meter } from "@/components/Meter";
import { nextMove } from "@/lib/next";

type Composed = { syllables: Syllable[]; words: WordInfo[]; score: Score };
type Phase = "idle" | "listen" | "wait" | "record" | "analyzing" | "result" | "calibrate";
type Result = { attempt: Attempt; points: RibbonPoint[]; taps: number[]; example: boolean; step: StepId };

const TEMPOS = [{ label: "Slow", sps: 0.7 }, { label: "Steady", sps: 1 }, { label: "Quicker", sps: 1.4 }];

export default function Studio() {
  const params = useSearchParams();
  const [st, setSt] = useState<State | null>(null);
  const [planNote, setPlanNote] = useState<string | null>(null);
  const [phraseId, setPhraseId] = useState<string>("");
  const [composed, setComposed] = useState<Composed | null>(null);
  const [composeErr, setComposeErr] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [active, setActive] = useState(-1);
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [tapFlash, setTapFlash] = useState(0);
  const [tapCount, setTapCount] = useState(0);
  const [level, setLevel] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [micErr, setMicErr] = useState<string | null>(null);
  const [newText, setNewText] = useState("");
  const [newQ, setNewQ] = useState("");
  // the last phrase removed, so a slip of the hand can be undone
  const [removed, setRemoved] = useState<{ phrase: Phrase; index: number } | null>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (removed) undoRef.current?.focus(); }, [removed]);
  const [calib, setCalib] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<Recorder | null>(null);
  const tapsRef = useRef<number[]>([]);
  const rafRef = useRef<number>(0);
  const timers = useRef<number[]>([]);
  const runRef = useRef(0);
  const padRef = useRef<HTMLButtonElement>(null);
  const settingsRef = useRef<HTMLDetailsElement>(null);
  // open the folded helper settings (phones), scroll there and focus one control in them
  const openSettingsAt = (selector: string) => {
    const d = settingsRef.current; if (!d) return;
    d.open = true;
    const b = d.querySelector<HTMLButtonElement>(selector);
    d.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    b?.focus({ preventScroll: true });
  };
  const openStepPicker = () => openSettingsAt('[aria-label="Support step"] [aria-pressed="true"]');
  const narrow = useNarrow();
  const liveRef = useRef<RibbonPoint[]>([]);
  const [live, setLive] = useState<RibbonPoint[]>([]);

  // load state (and a therapist's plan from the URL)
  useEffect(() => {
    let s = load();
    const plan = params.get("plan");
    if (plan) {
      const p = decodePlan(plan);
      if (p) {
        s = { ...s, name: p.name ?? s.name, phrases: p.phrases, settings: { ...s.settings, ...p.settings } };
        save(s);
        setPlanNote(`Loaded ${p.phrases.length} phrase${p.phrases.length === 1 ? "" : "s"}${p.name ? ` for ${p.name}` : ""} from your therapist's link.`);
      } else setPlanNote("That practice link could not be read. Your saved phrases are shown instead.");
    }
    // a rehearsal mark on the transport opens the studio at that step
    const want = params.get("step");
    if (want && STEPS.some((x) => x.id === want) && want !== s.settings.step) {
      s = { ...s, settings: { ...s.settings, step: want as StepId } };
      save(s);
      window.dispatchEvent(new Event("intone:step"));
    }
    setSt(s);
    setPhraseId(params.get("phrase") ?? s.phrases[0]?.id ?? "");
  }, [params]);

  const update = useCallback((f: (s: State) => State) => setSt((prev) => { if (!prev) return prev; const n = f(prev); save(n); return n; }), []);
  const phrase: Phrase | undefined = st?.phrases.find((p) => p.id === phraseId) ?? st?.phrases[0];
  const settings = st?.settings;
  const step = stepById(settings?.step ?? "unison");

  // compose again whenever the phrase, tempo or stress override changes
  useEffect(() => {
    if (!phrase || !settings) return;
    let alive = true;
    setComposeErr(null);
    apiFetch("/api/compose", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: phrase.text, sps: settings.sps, high: phrase.high }) })
      .then(async (r) => { const j = await r.json(); if (!alive) return; if (!r.ok) { setComposeErr(j.error ?? "Could not compose that phrase."); setComposed(null); } else setComposed(j); })
      .catch(() => alive && setComposeErr("Could not reach the composer. Check your connection and try again."));
    return () => { alive = false; };
  }, [phrase?.text, phrase?.high?.join(","), settings?.sps]); // eslint-disable-line react-hooks/exhaustive-deps

  // every phrase in the list is drawn as a small strip of its own melody
  const [outlines, setOutlines] = useState<Record<string, StripColumn[]>>({});
  const outlineKey = (p: Phrase) => `${p.text}|${p.high?.join(",") ?? ""}|${settings?.sps ?? 1}`;
  useEffect(() => {
    if (!st || !settings) return;
    let alive = true;
    const missing = st.phrases.filter((p) => !outlines[outlineKey(p)]);
    if (!missing.length) return;
    Promise.all(missing.map((p) => apiFetch("/api/compose", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: p.text, sps: settings.sps, high: p.high }) })
      .then((r) => r.json()).then((j) => [outlineKey(p), j.score ? stripColumns(j.score.notes) : null] as const).catch(() => [outlineKey(p), null] as const)))
      .then((rows) => { if (alive) setOutlines((o) => ({ ...o, ...Object.fromEntries(rows.filter((r): r is readonly [string, StripColumn[]] => r[1] !== null)) })); });
    return () => { alive = false; };
  }, [st?.phrases, settings?.sps]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearTimers = () => { timers.current.forEach((t) => clearTimeout(t)); timers.current = []; cancelAnimationFrame(rafRef.current); };
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  useEffect(() => () => { clearTimers(); recRef.current?.close(); streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  // live pitch: run YIN on the newest microphone buffer and draw it while the person sings
  const sampleLive = (tScore: number) => {
    const rec = recRef.current;
    if (!rec || !st) return;
    const buf = rec.latest();
    if (!buf) return;
    const last = liveRef.current[liveRef.current.length - 1];
    if (last && tScore - last.t < 0.03) return;
    let e = 0; for (let i = 0; i < buf.length; i++) e += buf[i] * buf[i];
    const rms = Math.sqrt(e / buf.length);
    let stv: number | null = null;
    if (rms > 0.01) {
      const { y, sr } = downsample(buf, rec.sr);
      const r = yin(y, sr);
      if (r.f0 && r.ap < 0.3) {
        stv = semitones(r.f0, st.settings.base);
        while (stv > 9) stv -= 12;
        while (stv < -6) stv += 12;
      }
    }
    liveRef.current = [...liveRef.current, { t: tScore, st: stv }];
    setLive(liveRef.current);
  };

  const follow = (t0: number, score: Score, extra = 0) => {
    const c = audio();
    const loop = () => {
      const t = c.currentTime - t0;
      setPlayhead(t >= -0.2 && t <= score.total + 0.2 ? Math.max(0, t) : null);
      setActive(score.notes.findIndex((n) => t >= n.start && t < n.start + n.dur));
      if (recRef.current) { setLevel(recRef.current.level()); if (t >= 0) sampleLive(t); }
      if (t < score.total + extra) rafRef.current = requestAnimationFrame(loop);
      else { setActive(-1); setPlayhead(null); }
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const finish = useCallback((example = false, data?: { samples: Float32Array; sr: number; taps: number[] }) => {
    if (!composed || !st) return;
    clearTimers();
    const rec = recRef.current;
    recRef.current = null;
    const run = runRef.current;
    const got = data ?? (rec ? { ...rec.stop(), taps: tapsRef.current.slice() } : null);
    if (!got) { setPhase("idle"); return; }
    setPhase("analyzing"); setActive(-1); setPlayhead(null);
    window.setTimeout(() => {
      if (run !== runRef.current) return;
      const attempt = scoreAttempt(got.samples, got.sr, composed.score, st.settings.base, got.taps, { pitchFeedback: st.settings.pitchFeedback });
      const points = ribbonPoints(attempt, composed.score);
      const taps = mapTaps(attempt, composed.score);
      setResult({ attempt, points, taps, example, step: st.settings.step });
      setPhase("result");
      if (!example && attempt.span) {
        update((s) => ({
          ...s,
          attempts: [...s.attempts, {
            id: uid(), phraseId: phrase!.id, text: phrase!.text, at: new Date().toISOString(), step: s.settings.step,
            melody: attempt.melody, beat: attempt.beat, together: attempt.together, stepSemis: attempt.step === null ? null : +attempt.step.toFixed(2),
            ribbon: points.filter((_, i) => i % 2 === 0), total: composed.score.total,
          }],
        }));
      }
    }, 30);
  }, [composed, st, phrase, update]);

  const beginRecording = (score: Score, withGuideAt?: number) => {
    const rec = record(streamRef.current!);
    recRef.current = rec; tapsRef.current = []; setTapCount(0);
    liveRef.current = []; setLive([]);
    setPhase("record");
    // move focus to the tap pad so the space bar taps instead of pressing another button
    // (the page goes back to the top, so the bands stay in view above the pad)
    window.setTimeout(() => { window.scrollTo({ top: 0 }); padRef.current?.focus({ preventScroll: true }); }, 60);
    if (withGuideAt !== undefined) {
      follow(withGuideAt, score, 1.0);
      later(() => finish(), (withGuideAt - audio().currentTime + score.total + 1.2) * 1000);
    } else {
      // your turn: stop after a long silence once the voice has started, or at the time limit
      const limit = score.total * 2.2 + 2.5;
      let heard = false, quietSince = 0, firstVoice = 0;
      const c = audio();
      const startT = c.currentTime;
      const watch = () => {
        if (!recRef.current) return;
        const lv = recRef.current.level();
        setLevel(lv);
        const t = c.currentTime - startT;
        if (lv > 0.02) { if (!heard) firstVoice = t; heard = true; quietSince = t; }
        if (heard) sampleLive(t - firstVoice);
        if ((heard && t - quietSince > 1.6 && t > 1) || t > limit) { finish(); return; }
        rafRef.current = requestAnimationFrame(watch);
      };
      rafRef.current = requestAnimationFrame(watch);
    }
  };

  const start = async () => {
    setLeftPage(false);
    if (!composed || !st) return;
    setMicErr(null); setResult(null);
    runRef.current++;
    try {
      if (!streamRef.current) streamRef.current = await getMic();
    } catch {
      setMicErr("The microphone is blocked or missing. Allow microphone access in your browser, or try the example attempt below.");
      return;
    }
    audio();
    const score = composed.score, base = st.settings.base, vol = st.settings.guideVolume;
    if (step.together) {
      const t0 = playGuide(score, base, { mode: step.guide === "hum" ? "hum" : "sing", volume: vol, fadeAt: step.fade ? 0.45 : undefined, ticks: true, startIn: 0.9 });
      beginRecording(score, t0);
    } else if (step.guide === "sing") {
      setPhase("listen");
      const t0 = playGuide(score, base, { mode: "sing", volume: vol, ticks: true, startIn: 0.3 });
      follow(t0, score);
      const after = (t0 - audio().currentTime + score.total) * 1000 + 200;
      later(() => {
        setPhase("wait");
        let left = Math.ceil(step.wait);
        setCountdown(left);
        const tickDown = () => {
          left -= 1; setCountdown(left);
          if (left <= 0) { tick(undefined, 0.2); beginRecording(score); } else later(tickDown, 1000);
        };
        if (step.wait >= 1) later(tickDown, 1000); else later(() => { tick(undefined, 0.2); beginRecording(score); }, step.wait * 1000);
      }, after);
    } else {
      setPhase("listen");
      await speak(phrase?.question || "What would you like to say?");
      later(() => { tick(undefined, 0.2); beginRecording(score); }, 300);
    }
  };

  // Leaving the page mid-attempt (a call, another app, the screen locking) would save a broken attempt to the log a therapist reads.
  const [leftPage, setLeftPage] = useState(false);
  useEffect(() => {
    if (phase !== "listen" && phase !== "wait" && phase !== "record") return;
    const vis = () => {
      if (document.visibilityState !== "hidden") return;
      clearTimers(); runRef.current++; recRef.current?.close(); recRef.current = null;
      setPhase("idle"); setActive(-1); setPlayhead(null); setLeftPage(true);
    };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  });

  const stopNow = () => { if (phase === "record") finish(); else { stopGuide(); clearTimers(); runRef.current++; recRef.current?.close(); recRef.current = null; setPhase("idle"); setActive(-1); setPlayhead(null); } };

  const [exampleMistake, setExampleMistake] = useState<string | null>(null);
  const exampleAttempt = (mistake = false) => {
    if (!composed || !st) return;
    clearTimers(); runRef.current++;
    const ex = exampleOptions(composed.score, st.settings.base, mistake);
    setExampleMistake(ex.wrong);
    const a = synthAttempt(composed.score, ex.options);
    finish(true, a);
  };

  const onTap = useCallback(() => {
    if (phase !== "record" || !recRef.current) return;
    tapsRef.current.push(audio().currentTime - recRef.current.t0);
    setTapCount(tapsRef.current.length);
    setTapFlash((x) => x + 1);
  }, [phase]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (phase === "record") { e.preventDefault(); onTap(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [phase, onTap]);

  // when an attempt ends, the Start/Stop controls are replaced: put focus on the suggestion so keyboard and screen-reader users land there
  const nextHeadRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (phase === "result") { nextHeadRef.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); } }, [phase]);

  const calibrate = async () => {
    setCalib(null); setMicErr(null);
    try { if (!streamRef.current) streamRef.current = await getMic(); } catch { setMicErr("The microphone is blocked or missing, so I can't find your note. Pick a voice range instead."); return; }
    setPhase("calibrate");
    const rec = record(streamRef.current);
    later(() => {
      const { samples, sr } = rec.stop();
      const fr = track(samples, sr); const v = voicedMask(fr);
      const f0s = fr.filter((_, i) => v[i]).map((f) => f.f0 as number);
      setPhase("idle");
      if (f0s.length < 40) { setCalib("I couldn't hear a steady hum. Try again a little louder, or pick a voice range."); return; }
      const base = Math.round(Math.min(330, Math.max(80, median(f0s))));
      update((s) => ({ ...s, settings: { ...s.settings, base } }));
      setCalib(`Your comfortable note is about ${noteName(base)} (${base} Hz). The low note is set there; the high note is a minor third above.`);
    }, 3200);
  };

  const toggleHigh = (i: number) => {
    if (!composed || !phrase) return;
    const highs = composed.syllables.map((s, k) => (k === i ? !s.high : s.high)).map((h, k) => (h ? k : -1)).filter((k) => k >= 0);
    update((s) => ({ ...s, phrases: s.phrases.map((p) => (p.id === phrase.id ? { ...p, high: highs.length ? highs : undefined } : p)) }));
    setResult(null);
  };

  const [addErr, setAddErr] = useState<string | null>(null);
  const addPhrase = (e: React.FormEvent) => {
    e.preventDefault();
    const t = newText.trim();
    if (!t) return;
    const n = tokenize(t).length;
    if (n === 0) return setAddErr("There are no words to sing in that phrase. Type it in letters or numbers.");
    if (n > MAX_WORDS) return setAddErr(`That phrase has ${n} words. Singing works best with short phrases: split it into phrases of ${MAX_WORDS} words or fewer.`);
    setAddErr(null);
    const id = uid();
    update((s) => ({ ...s, phrases: [...s.phrases, { id, text: t.slice(0, 120) }] }));
    setPhraseId(id); setNewText(""); setResult(null); setRemoved(null);
  };

  const stepIdx = STEPS.findIndex((s) => s.id === step.id);
  const guessed = composed?.words.filter((w) => w.source === "spelling") ?? [];
  const busy = phase !== "idle" && phase !== "result";
  const recentForPhrase = useMemo(() => st?.attempts.filter((a) => a.phraseId === phrase?.id).slice(-5).reverse() ?? [], [st, phrase]);

  // touch a syllable to hear it on its note
  const hearOne = (i: number) => {
    if (!composed || !st) return;
    const n = composed.score.notes[i];
    playSyllable(composed.score, i, st.settings.base, st.settings.guideVolume);
    setActive(i);
    later(() => setActive(-1), n.dur * 1000 + 40);
  };
  usePlay({ label: phase === "result" ? "Try again" : "Start", playing: busy, disabled: !composed || phase === "analyzing" || phase === "calibrate", onPlay: () => (busy ? stopNow() : void start()) });

  if (!st || !settings) return <div className="mx-auto max-w-6xl px-4 py-16 text-muted">Loading your studio...</div>;

  const move = phase === "result" && result ? nextMove({ ...result.attempt, missed: noteMarks(result.attempt).filter((m) => m === false).length }, result.step, { pitchFeedback: settings.pitchFeedback, sps: settings.sps }) : null;
  const setStep = (id: StepId) => { update((x) => ({ ...x, settings: { ...x.settings, step: id } })); setResult(null); setPhase("idle"); window.setTimeout(() => window.dispatchEvent(new Event("intone:step")), 0); };

  return (
    <div>
      {/* the practice itself: the phrase as two sung bands across the whole window */}
      <section aria-label="Practice">
        <div className="bg-high px-4 pt-4 pb-1 text-white sm:px-8 sm:pt-6">
          <p className="text-[17px] font-semibold">Step {step.n} of 6: {step.name} <button type="button" className="ml-1 inline-flex min-h-11 items-center font-semibold underline underline-offset-4 hover:decoration-2 disabled:no-underline disabled:opacity-70" onClick={openStepPicker} disabled={busy}>Change step</button></p>
          <h1 className="text-2xl font-semibold [overflow-wrap:anywhere] sm:text-3xl">{phrase?.text ?? "Add a phrase"}</h1>
        </div>
        {composed ? (
          <>
          {(() => { const B = narrow ? BandLines : Bands; return (
          <B notes={composed.score.notes} total={composed.score.total} interval={composed.score.interval} active={active} playhead={playhead}
            points={phase === "result" ? result?.points : phase === "record" ? live : undefined} taps={phase === "result" ? result?.taps : undefined}
            statuses={phase === "result" && result ? noteMarks(result.attempt) : undefined}
            onSyllable={busy ? undefined : hearOne} wanted={240} minLabel={narrow ? 130 : 0} maxPx={narrow ? "min(110px, 9svh)" : "min(150px, 13svh)"}
            rowGap={narrow ? 12.5 : 12} lineBelow={narrow ? 12 : 9}
            className={narrow ? (phase === "record" ? "h-[36svh] min-h-[260px]" : "h-[42svh] min-h-[300px]") : "h-[40svh] min-h-[280px]"}
            title={`${phrase?.text ?? ""}: ${composed.score.notes.map((n) => `${n.text} ${n.high ? "high" : "low"}`).join(", ")}.${busy ? "" : " Touch a syllable to hear it."}`} />
          ); })()}
          <div aria-live="polite" className="min-h-24 bg-low px-4 pt-1 pb-4 text-white sm:px-8 sm:pb-6">
            {phase === "idle" && leftPage && <p className="text-lg font-semibold" role="status">That attempt stopped when you left the page, so it was not saved.</p>}
            {phase === "idle" && <p className="text-xl sm:text-2xl">{step.together ? "Press Start. The guide begins after a short count, and you join in." : step.guide === "none" ? "Press Start to hear the question, then answer with the phrase." : "Press Start to listen. Your turn comes right after."}</p>}
            {phase === "listen" && <p className="text-2xl font-semibold sm:text-3xl">{step.guide === "none" ? "Listen to the question..." : "Listen..."}</p>}
            {phase === "wait" && <p className="text-2xl font-semibold sm:text-3xl">Hold it in your head... {countdown > 0 ? countdown : ""}</p>}
            {phase === "record" && <p className="text-2xl font-semibold sm:text-3xl">{step.together ? "Sing along and tap each syllable" : "Your turn: sing it and tap each syllable"} <span className="tabular">· taps {tapCount}</span></p>}
            {phase === "analyzing" && <p className="text-2xl sm:text-3xl">Listening back...</p>}
            {phase === "result" && result && <p className="text-xl font-semibold sm:text-2xl [overflow-wrap:anywhere]">{result.attempt.tips[0]}</p>}
            {phase === "record" && <div className="mt-2 h-2 w-48 bg-white/30" aria-hidden="true"><div className="h-2 bg-white" style={{ width: `${Math.min(100, level * 900)}%` }} /></div>}
          </div>
          </>
        ) : (
          <div className="flex h-[40svh] items-center justify-center bg-low px-4 text-xl text-white">{composeErr ?? "Writing the melody..."}</div>
        )}

        <div>
          <div className="mx-auto max-w-6xl px-4">
            {planNote && <p className="mt-4 border-2 border-good bg-good-soft px-4 py-3 text-good" role="status">{planNote}</p>}
            {micErr && <p className="mt-4 bg-warn-soft px-4 py-3 text-warn" role="alert">{micErr}</p>}
            {phase === "record" ? (
              /* while the song runs, the lower part of the screen is the tap pad */
              <div className="mt-4 grid gap-3 max-sm:mt-0 sm:grid-cols-[1fr_auto]">
                <button type="button" ref={padRef} onPointerDown={(e) => { e.preventDefault(); onTap(); }}
                  className="relative flex h-[30svh] min-h-40 touch-manipulation flex-col items-center justify-center border-[3px] border-ink bg-ink text-2xl font-semibold text-white active:bg-black max-sm:-mx-4 max-sm:border-x-0 sm:h-44 sm:w-full sm:bg-white sm:text-ink sm:active:bg-brand-soft">
                  {tapFlash > 0 && <span key={tapFlash} className="pulse pointer-events-none absolute inset-0 bg-white/15 sm:bg-ink/10" aria-hidden="true" />}
                  <span>Tap here once per syllable</span>
                  <span className="text-[17px] font-normal text-white/85 pointer-coarse:max-sm:hidden sm:text-muted">or press the space bar</span>
                  <span className="mt-1 text-[17px] font-normal tabular text-white/85 sm:text-muted" aria-hidden="true">{tapCount} tap{tapCount === 1 ? "" : "s"}</span>
                </button>
                <button className="btn btn-ghost !min-h-16 text-xl sm:h-44 sm:px-8" onClick={stopNow}>I&apos;m done</button>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {!busy ? (
                  <button className="btn btn-primary !min-h-16 min-w-48 text-xl max-sm:w-full" onClick={start} disabled={!composed}>{phase === "result" ? "Try again" : "Start"}</button>
                ) : (
                  <button className="btn btn-ghost !min-h-16 min-w-48 text-xl max-sm:w-full" onClick={stopNow} disabled={phase === "analyzing"}>Stop</button>
                )}
                {!busy && phrase && <button className="btn btn-ghost max-sm:flex-1" onClick={() => void speak(phrase.text)}>Hear the words spoken</button>}
              </div>
            )}
            {!busy && (
              <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-muted">
                <span><span className="inline-block h-3 w-5 bg-high align-middle" /> upper field: high note, <strong className="text-ink">bold</strong></span>
                <span><span className="inline-block h-3 w-5 bg-low align-middle" /> lower field: low note</span>
                {phase === "result" && <><span><span className="inline-block h-1.5 w-6 border border-ink bg-white align-middle" /> your voice</span><span>marks on the seam: your taps</span><span>solid underline: note reached</span><span>dashed outline: note missed</span></>}
              </p>
            )}
            {narrow && guessed.length > 0 && !busy && (
              <p className="mt-2 bg-warn-soft [overflow-wrap:anywhere] px-3 py-2 text-[15px] text-warn">I guessed the stress for {guessed.map((w) => `“${w.text}”`).join(", ")} from its spelling.{" "}
                <button type="button" className="font-semibold underline underline-offset-4" onClick={() => openSettingsAt("[data-notes] button")}>Check the high notes</button></p>
            )}
            {phase === "idle" && step.guide === "none" && phrase && !phrase.question && (
              <form className="mt-4" onSubmit={(e) => { e.preventDefault(); const q = newQ.trim(); if (!q) return; update((s) => ({ ...s, phrases: s.phrases.map((p) => (p.id === phrase.id ? { ...p, question: q.slice(0, 160) } : p)) })); setNewQ(""); }}>
                <label htmlFor="newq" className="block text-[15px]">This phrase has no question yet, so the guide asks &ldquo;What would you like to say?&rdquo;. A question it answers works better:</label>
                <div className="mt-2 flex gap-2">
                  <input id="newq" value={newQ} onChange={(e) => setNewQ(e.target.value)} maxLength={160} placeholder="e.g. Who is at the door?" className="min-h-12 min-w-0 flex-1 rounded border-2 border-ink bg-white px-4 py-2 text-lg" />
                  <button className="btn btn-ghost" type="submit">Save</button>
                </div>
              </form>
            )}
            {step.together && phase === "idle" && <p className="mt-3 text-[15px] text-muted">Headphones help in the sing-together steps, so the microphone hears your voice and not the guide.</p>}
            {phase === "idle" && composed && (
              <p className="mt-2 text-[15px] text-muted">
                No microphone, or just looking?{" "}
                <button type="button" className="inline-block min-h-11 py-2 font-semibold text-ink underline underline-offset-4 hover:decoration-2" onClick={() => exampleAttempt(false)}>See an example attempt</button>
                {" "}or{" "}
                <button type="button" className="inline-block min-h-11 py-2 font-semibold text-ink underline underline-offset-4 hover:decoration-2" onClick={() => exampleAttempt(true)}>one with a mistake</button>
                {" "}of this phrase, sung by a synthesized voice.
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pb-10">
      {move && (
        <section className="card mt-8 pt-4" aria-labelledby="next-h">
          <h2 id="next-h" ref={nextHeadRef} tabIndex={-1} className="text-lg font-semibold text-muted">What next</h2>
          <p className="mt-1 text-2xl font-semibold [overflow-wrap:anywhere]">{move.text}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {move.kind === "advance" && <button className="btn btn-primary" onClick={() => setStep(move.to)}>Go to step {stepById(move.to).n}</button>}
            {move.kind === "back" && <button className="btn btn-primary" onClick={() => setStep(move.to)}>Go back to step {stepById(move.to).n}</button>}
            {move.kind === "slower" && <button className="btn btn-primary" onClick={() => { update((x) => ({ ...x, settings: { ...x.settings, sps: 0.7 } })); setResult(null); setPhase("idle"); }}>Use the slow pace</button>}
            {(move.kind === "retry" || move.kind === "done") && <button className="btn btn-primary" onClick={start}>Try again</button>}
          </div>
          <p className="mt-2 text-[15px] text-muted">A suggestion for practice. Your speech therapist&apos;s plan comes first.</p>
        </section>
      )}

      {phase === "result" && result && (
        <section className="mt-8 space-y-5" aria-label="How it went">
          {result.example && <p className="bg-low-soft px-4 py-3 text-[15px] text-low">This is an example attempt made with a synthesized voice{exampleMistake ? `, which sang \u201c${exampleMistake}\u201d on the low note instead of the high one` : ""}, so you can see the feedback without a microphone. It is not saved.</p>}
          <div className="grid gap-6 sm:grid-cols-3">
            <Meter name="Melody" value={result.attempt.melody} hint={!settings.pitchFeedback ? "Melody feedback is off." : result.attempt.step !== null ? `Your step from low to high: ${Math.abs(result.attempt.step) < 0.05 ? "0.0" : result.attempt.step.toFixed(1)} semitones (guide: 3).` : "Steps up and down on the right syllables."} />
            <Meter name="Beat" value={result.attempt.beat} hint={result.attempt.tempo ? `Even taps, at your own speed${result.attempt.tempo > 1.25 ? " (slower than the guide, which is fine)" : ""}.` : "Tap once per syllable."} />
            <Meter name="Together" value={result.attempt.together} hint="Voice and taps landing at the same time." />
          </div>
          {result.attempt.tips.length > 1 && (
            <div>
              <h2 className="text-lg font-semibold">More to try</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5">{result.attempt.tips.slice(1).map((t, i) => <li key={i}>{t}</li>)}</ul>
            </div>
          )}
          <details className="text-[15px]">
            <summary className="cursor-pointer font-semibold hover:underline">What I measured</summary>
            <p className="mt-2 text-muted">Heard {result.attempt.heardSyllables} of {composed?.score.notes.length} syllables with a clear pitch; found {result.attempt.nuclei.length} sung syllables and {result.attempt.taps.length} taps; aligned by {result.attempt.alignment === "nuclei" ? "your syllables" : result.attempt.alignment === "time" ? "time (syllable count did not match)" : "nothing (no voice)"}. Melody is judged by the direction of each step relative to your own voice, so any key and any octave counts.</p>
          </details>
        </section>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section className="card min-w-0 pt-4" aria-labelledby="ph-h">
          <h2 id="ph-h" className="text-2xl font-semibold">{st.name ? `${st.name}'s phrases` : "Phrases"}</h2>
          <ul className="mt-3 space-y-4" aria-label="Choose a phrase">
            {st.phrases.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <button aria-pressed={p.id === phrase?.id} disabled={busy}
                  onClick={() => { setPhraseId(p.id); setResult(null); setPhase("idle"); }}
                  className={`group min-h-14 min-w-0 flex-1 text-left ${p.id === phrase?.id ? "outline-[3px] outline-offset-2 outline-ink [outline-style:solid]" : "hover:underline"}`}>
                  <span className={`block px-1 pb-1 text-lg [overflow-wrap:anywhere] ${p.id === phrase?.id ? "font-semibold" : ""}`}>{p.text}{p.id === phrase?.id && <span aria-hidden="true" className="ml-2 text-[15px] font-normal text-muted">singing now</span>}</span>
                  {outlines[outlineKey(p)] ? <Strip cols={outlines[outlineKey(p)]} soft={p.id !== phrase?.id} />
                    : <span aria-hidden="true" className={`flex min-h-[4.5rem] ${p.id === phrase?.id ? "bg-low" : "bg-low-soft"}`} />}
                </button>
                {st.phrases.length > 1 && (
                  <button aria-label={`Remove ${p.text}`} disabled={busy} className="h-11 w-11 rounded text-xl text-muted hover:bg-high-soft hover:text-high"
                    onClick={() => { setRemoved({ phrase: p, index: st.phrases.indexOf(p) }); update((s) => ({ ...s, phrases: s.phrases.filter((x) => x.id !== p.id) })); }}>×</button>
                )}
              </li>
            ))}
          </ul>
          <div role="status" className="min-h-0">
            {removed && (
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg">
                <span>Removed &ldquo;{removed.phrase.text}&rdquo;.</span>
                <button ref={undoRef} type="button" className="btn btn-ghost" onClick={() => {
                  const { phrase: back, index } = removed;
                  update((s) => ({ ...s, phrases: restorePhrase(s.phrases, back, index) }));
                  setRemoved(null);
                }}>Put it back</button>
              </p>
            )}
          </div>
          {addErr && <p className="mt-3 font-semibold text-[#8a4b00]" role="alert">{addErr}</p>}
          <label htmlFor="newp" className="mt-4 block font-semibold">Add your own phrase</label>
          <form onSubmit={addPhrase} className="mt-1 flex gap-2">
            <input id="newp" value={newText} onChange={(e) => setNewText(e.target.value)} maxLength={120} placeholder="e.g. Hi Jamal"
              className="min-h-12 min-w-0 flex-1 rounded border-2 border-ink bg-white px-5 py-2 text-lg" />
            <button className="btn btn-ghost" type="submit">Add</button>
          </form>
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2"><Link className="font-semibold underline underline-offset-4 hover:decoration-2" href="/songbook">Open the songbook</Link><Link className="font-semibold underline underline-offset-4 hover:decoration-2" href="/sheet">Print these as sheet music</Link></p>
        </section>

        <details ref={settingsRef} className="card min-w-0 pt-4" open={!narrow}>
          <summary className="cursor-pointer text-2xl font-semibold hover:underline">Settings for the helper</summary>
          <div className="mt-4 space-y-6">
            <fieldset>
              <legend className="font-semibold">Support step</legend>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Support step">
                {STEPS.map((s) => (
                  <button key={s.id} disabled={busy} title={s.name} aria-label={`Step ${s.n}: ${s.name}`} aria-pressed={s.id === step.id}
                    onClick={() => setStep(s.id)}
                    className="mark !h-12 !w-12">{s.n}</button>
                ))}
              </div>
              <p className="mt-1 text-[15px] text-muted">{step.name}. Step 1 gives the most help, step 6 none.</p>
            </fieldset>

            {composed && (
              <div>
                <p className="font-semibold">High and low notes</p>
                <p className="text-[15px] text-muted">Rose above is the high note, blue below the low note. Tap a syllable to move it to the other note.</p>
                <div className="mt-2" data-notes>
                  <Strip size="lg" cols={stripColumns(composed.score.notes)} onColumn={toggleHigh} disabled={busy} />
                  {phrase?.high && <button className="mt-2 inline-flex min-h-11 items-center text-[15px] font-semibold underline" onClick={() => update((s) => ({ ...s, phrases: s.phrases.map((p) => (p.id === phrase.id ? { ...p, high: undefined } : p)) }))}>Reset to natural stress</button>}
                </div>
                {guessed.length > 0 && <p className="mt-2 bg-warn-soft [overflow-wrap:anywhere] px-3 py-2 text-[15px] text-warn">I guessed the stress for {guessed.map((w) => `“${w.text}”`).join(", ")} from its spelling. Say it aloud and tap a syllable if the high note is in the wrong place.</p>}
              </div>
            )}

            <div>
              <label htmlFor="voice" className="font-semibold">Low note</label>
              <div className="mt-1 flex flex-wrap gap-2">
                <select id="voice" disabled={busy} value={VOICE_PRESETS.some((v) => v.base === settings.base) ? settings.base : "custom"}
                  onChange={(e) => e.target.value !== "custom" && update((s) => ({ ...s, settings: { ...s.settings, base: Number(e.target.value) } }))}
                  className="min-h-12 min-w-0 flex-1 rounded border-2 border-ink bg-white px-4 py-2">
                  {VOICE_PRESETS.map((v) => <option key={v.base} value={v.base}>{v.label} ({noteName(v.base)})</option>)}
                  {!VOICE_PRESETS.some((v) => v.base === settings.base) && <option value="custom">My note ({noteName(settings.base)})</option>}
                </select>
                <button className="btn btn-ghost" disabled={busy} onClick={calibrate}>{phase === "calibrate" ? "Hum now..." : "Find my note"}</button>
              </div>
              {phase === "calibrate" && <p className="mt-2 font-semibold" role="status">Hum one comfortable note for 3 seconds.</p>}
              {calib && <p className="mt-2 text-muted" role="status">{calib}</p>}
            </div>
            <fieldset>
              <legend className="font-semibold">Pace</legend>
              <p className="text-[15px] text-muted">Each tick is one beat, over four seconds.</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {TEMPOS.map((t) => (
                  <button key={t.sps} disabled={busy} aria-pressed={settings.sps === t.sps}
                    onClick={() => { update((s) => ({ ...s, settings: { ...s.settings, sps: t.sps } })); setResult(null); }}
                    className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded border-2 px-5 py-1 ${settings.sps === t.sps ? "border-ink bg-ink font-semibold text-white" : "border-line bg-white hover:border-ink"}`}>
                    <span>{t.label}</span>
                    {/* the syllables of four seconds at this pace, one tick each */}
                    <svg viewBox="0 0 84 12" className="h-3 w-[84px]" aria-hidden="true">
                      <line x1="0" x2="84" y1="11" y2="11" stroke="currentColor" strokeOpacity=".4" strokeWidth="1" />
                      {Array.from({ length: Math.ceil(4 * t.sps) }, (_, k) => <rect key={k} x={2 + (k / t.sps) * 20} y="0" width="4" height="11" fill="currentColor" />)}
                    </svg>
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="vol" className="font-semibold">Guide volume</label>
              <input id="vol" type="range" min={0.1} max={1} step={0.05} value={settings.guideVolume} disabled={busy}
                onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, guideVolume: Number(e.target.value) } }))} className="mt-1 h-11 w-full accent-[#16181d]" />
            </div>
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={settings.pitchFeedback} disabled={busy} className="mt-1.5 h-5 w-5 accent-[#16181d]"
                onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, pitchFeedback: e.target.checked } }))} />
              <span><strong>Melody feedback</strong><br /><span className="text-[15px] text-muted">Turn off for rhythm-only practice if your therapist prefers it.</span></span>
            </label>
            {!busy && <button className="btn btn-ghost" onClick={() => exampleAttempt(false)} disabled={!composed}>See an example attempt</button>}
          </div>
        </details>
      </div>

      {recentForPhrase.length > 0 && (
        <section className="card mt-10 pt-4">
          <h2 className="text-2xl font-semibold">Recent attempts at this phrase</h2>
          <ul className="mt-2 divide-y divide-line">
            {recentForPhrase.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{new Date(a.at).toLocaleString()} · step {stepById(a.step).n}</span>
                <span className="tabular text-muted">melody {a.melody === null ? "–" : Math.round(a.melody * 100) + "%"} · beat {a.beat === null ? "–" : Math.round(a.beat * 100) + "%"}</span></li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </div>
  );
}
