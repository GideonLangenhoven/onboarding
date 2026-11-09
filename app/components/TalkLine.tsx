"use client";

// Talk it through: the client answers the screen in their own words, typed or
// spoken, and the assistant fills the boxes below. Prices, seats and lengths
// wait for a tap. Nothing is saved here: Continue saves exactly as it does when
// they type, through the same server whitelist.
import { useEffect, useRef, useState } from "react";
import { callWizard } from "../lib/api";
import { duration, money, type AssistField, type FillValue, type RefundTier } from "../lib/onboarding";
import type { Step } from "../lib/steps";
import { describeTier } from "./steps/Refunds";

type Reply = { reply: string; fills: Record<string, FillValue>; confirm: string[] };
type Turn = {
  role: "user" | "assistant";
  content: string;
  /** Fills waiting for "Use these". */
  pending?: Record<string, FillValue>;
  settled?: "used" | "declined";
};

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function speechRecognition(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as (new () => Recognition) | null;
}

function show(field: AssistField | undefined, value: FillValue, currency: string) {
  if (field?.kind === "money") return money(currency, Number(value)) || String(value);
  if (field?.key.endsWith("duration_minutes")) return duration(Number(value)) || `${value} min`;
  if (field?.kind === "tiers" && Array.isArray(value)) return (value as RefundTier[]).map(describeTier).join(" · ");
  return Array.isArray(value) ? value.join(", ") : String(value);
}

function MicIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" aria-hidden="true">
      <rect x="7" y="2.5" width="6" height="10" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" aria-hidden="true">
      <path d="M3.5 10h12M11 5.5l4.5 4.5-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function TalkLine({
  token,
  step,
  values,
  currency,
  onFill,
}: {
  token: string;
  step: Step;
  /** This screen's current answers, keyed like step.fields. */
  values: Record<string, string>;
  currency: string;
  onFill: (fills: Record<string, FillValue>) => void;
}) {
  const [turns, setTurns] = useState<Turn[]>(() => (step.ask ? [{ role: "assistant", content: step.ask }] : []));
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [Speech] = useState(speechRecognition);
  const recognition = useRef<Recognition | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const fields = step.fields || [];

  useEffect(() => {
    if (turns.length > 1) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns]);

  useEffect(() => () => recognition.current?.stop(), []);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    const history = turns.map(({ role, content }) => ({ role, content }));
    setTurns((t) => [...t, { role: "user", content: message }]);
    setDraft("");
    setBusy(true);
    try {
      const out = await callWizard<Reply>("assist", token, {
        screen: { id: step.id, title: step.title, explain: step.explain || step.intro || "", fields },
        values,
        message,
        history,
      });
      const now: Record<string, FillValue> = {};
      const later: Record<string, FillValue> = {};
      for (const [key, value] of Object.entries(out.fills || {})) {
        if ((out.confirm || []).includes(key)) later[key] = value;
        else now[key] = value;
      }
      if (Object.keys(now).length) onFill(now);
      setTurns((t) => [
        ...t,
        { role: "assistant", content: out.reply, ...(Object.keys(later).length ? { pending: later } : {}) },
      ]);
    } catch (caught) {
      setTurns((t) => [
        ...t,
        { role: "assistant", content: `${(caught as Error).message} You can type your answers in the boxes below instead.` },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function settle(index: number, outcome: "used" | "declined") {
    const turn = turns[index];
    if (outcome === "used" && turn.pending) onFill(turn.pending);
    setTurns((t) => t.map((x, i) => (i === index ? { ...x, settled: outcome } : x)));
  }

  function listen() {
    if (!Speech) return;
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const rec = new Speech();
    rec.lang = "en-ZA";
    rec.interimResults = true;
    rec.continuous = false;
    let heard = "";
    rec.onresult = (event) => {
      heard = Array.from(event.results).map((r) => r[0].transcript).join(" ");
      setDraft(heard);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      setListening(false);
      recognition.current = null;
      if (heard.trim()) void send(heard);
    };
    recognition.current = rec;
    setListening(true);
    rec.start();
  }

  return (
    <section aria-label="Talk it through" className="mt-6 rounded-2xl border border-line bg-bg/60 p-3 sm:p-4">
      <div className="max-h-80 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {turns.map((turn, index) =>
          turn.role === "assistant" ? (
            <div key={index} className="fade-in max-w-[90%]">
              <p className="rounded-2xl rounded-tl-md bg-white px-4 py-2.5 text-[15px] leading-relaxed shadow-[0_1px_2px_rgba(19,21,18,0.05)] ring-1 ring-line">
                {turn.content}
              </p>
              {turn.pending && (
                <div className="mt-2 rounded-xl border border-warm/40 bg-white p-3">
                  <p className="text-sm font-medium">Check these before I use them</p>
                  <ul className="mt-1.5 space-y-0.5 text-sm">
                    {Object.entries(turn.pending).map(([key, value]) => {
                      const field = fields.find((f) => f.key === key);
                      return (
                        <li key={key}>
                          <span className="text-muted">{field?.label || key}:</span>{" "}
                          <strong className="font-semibold">{show(field, value, currency)}</strong>
                        </li>
                      );
                    })}
                  </ul>
                  {turn.settled ? (
                    <p className="mt-2 text-sm text-muted">
                      {turn.settled === "used" ? "Done, they're in the boxes below." : "Left as it was. Tell me what it should be."}
                    </p>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" className="btn-small border-accent bg-accent text-white hover:bg-accent-dark" onClick={() => settle(index, "used")}>
                        Use these
                      </button>
                      <button type="button" className="btn-small" onClick={() => settle(index, "declined")}>
                        Not quite
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p key={index} className="fade-in ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-accent px-4 py-2.5 text-[15px] leading-relaxed text-white">
              {turn.content}
            </p>
          ),
        )}
        {busy && (
          <p className="flex w-fit items-center gap-1.5 rounded-2xl bg-white px-4 py-3 ring-1 ring-line" role="status">
            <span className="sr-only">Thinking</span>
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" style={{ animationDelay: `${dot * 150}ms` }} />
            ))}
          </p>
        )}
        <div ref={end} />
      </div>

      {/* Not a <form>: this sits inside the wizard's own form, and forms can't nest. */}
      <div className="mt-3 flex items-end gap-2">
        <label htmlFor={`talk-${step.id}`} className="sr-only">
          Your answer
        </label>
        <textarea
          id={`talk-${step.id}`}
          rows={1}
          className="input min-h-[46px] flex-1 resize-none"
          placeholder={listening ? "Listening..." : Speech ? "Type, or tap the mic and talk" : "Type it in your own words"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(draft);
            }
          }}
        />
        {Speech && (
          <button
            type="button"
            onClick={listen}
            aria-pressed={listening}
            aria-label={listening ? "Stop listening" : "Talk instead of typing"}
            className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border transition ${
              listening ? "mic-live border-accent bg-accent text-white" : "border-line-strong bg-white text-ink hover:bg-bg"
            }`}
          >
            <MicIcon />
          </button>
        )}
        <button
          type="button"
          onClick={() => void send(draft)}
          aria-label="Send"
          disabled={busy || !draft.trim()}
          className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-accent text-white transition hover:bg-accent-dark disabled:opacity-40"
        >
          <SendIcon />
        </button>
      </div>
    </section>
  );
}
