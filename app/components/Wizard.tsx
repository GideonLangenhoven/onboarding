"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { callWizard } from "../lib/api";
import {
  DAY_LABELS,
  adminUrlFor,
  applyTourFills,
  emptyRange,
  emptyTour,
  hasOwnWaiver,
  type Credentials,
  type FillValue,
  type Readiness,
  type SetupMode,
  type SiteSummary,
  type StepContext,
  type TestBooking,
  type TourDraft,
  type TrackEvent,
  type Values,
} from "../lib/onboarding";
import {
  FINISH_INDEX,
  REVIEW_INDEX,
  SECTION_KEYS,
  STEPS,
  STEP_COUNT,
  stepIndexForSection,
  type Section,
  type Step,
} from "../lib/steps";
import { Business, Find } from "./steps/Identity";
import { Refunds, describeTier, readTiers } from "./steps/Refunds";
import { Tours } from "./steps/Tours";
import { Waiver } from "./steps/Waiver";
import { Welcome } from "./steps/Welcome";
import { Finish, Review, WaitCard } from "./steps/GoLive";
import Preview from "./Preview";
import TalkLine from "./TalkLine";
import Mark from "./Mark";
import Confetti from "./Confetti";

const SCREENS: Record<string, ComponentType<StepContext>> = {
  welcome: Welcome,
  find: Find,
  business: Business,
  tours: Tours,
  refunds: Refunds,
  waiver: Waiver,
  review: Review,
  finish: Finish,
};

/** Screens with no Continue: Welcome has Start, and First payment is the last one. */
const OWN_BUTTON = new Set(["welcome", "finish"]);

/** The line under the preview on the pine half. */
const CAPTIONS: Record<string, string> = {
  welcome: "Your booking site. It fills in as you answer.",
  find: "Your booking site. It fills in as you answer.",
  business: "Your business name, as guests see it.",
  tours: "Your tours, as guests see them.",
  refunds: "Guests see your policy before they pay.",
  waiver: "Guests sign your waiver before the trip.",
  review: "Guests can book here as soon as you open it.",
};

/** Held as JSON strings in `values` so every answer is one flat string map. */
const JSON_KEYS = new Set(["refund_policy_tiers"]);

/** Ring the boxes on this step that `apply` changes, so the client sees what the assistant filled in. */
function flashChanged(apply: () => void) {
  const root = document.getElementById("wizard-step");
  if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
  const fields = () => Array.from(root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea"));
  const before = new Map(fields().map((el) => [el, el.value]));
  apply();
  // Two frames: React commits the new values, then the browser paints them.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const accent = getComputedStyle(root).getPropertyValue("--accent").trim();
      for (const el of fields()) {
        if (before.get(el) === el.value) continue;
        el.animate([{ boxShadow: `0 0 0 4px rgb(${accent} / 0.35)` }, { boxShadow: `0 0 0 4px rgb(${accent} / 0)` }], {
          duration: 1200,
          easing: "ease-out",
        });
      }
    }),
  );
}

type Session = {
  business_name?: string;
  booking_site_url?: string;
  client_name?: string;
  wizard_step?: string;
};

type State = {
  business?: Record<string, unknown>;
  tours?: Record<string, unknown>[];
  creds?: Credentials;
  wizard_step?: string;
  login_email?: string;
  setup?: { mode: SetupMode | null; site: SiteSummary | null };
};

function toValues(business: Record<string, unknown>): Values {
  const values: Values = {};
  for (const [key, value] of Object.entries(business)) {
    if (value === null || value === undefined) continue;
    values[key] = typeof value === "object" ? JSON.stringify(value) : String(value);
  }
  return values;
}

function toTours(rows: Record<string, unknown>[]): TourDraft[] {
  return rows.map((row) => {
    const slotCount = Number(row.slot_count) || 0;
    return {
      id: String(row.id),
      name: String(row.name ?? ""),
      base_price_per_person: String(row.base_price_per_person ?? ""),
      duration_minutes: String(row.duration_minutes ?? "120"),
      default_capacity: String(row.default_capacity ?? "10"),
      description: String(row.description ?? ""),
      meeting_point: String(row.meeting_point ?? ""),
      slot_count: slotCount,
      // A tour that already has departures starts with no new dates, so pressing
      // Next again does not pile more slots onto the calendar.
      ranges: slotCount > 0 ? [] : [emptyRange()],
    };
  });
}

/**
 * This screen's answers as the assistant sees them, keyed like step.fields. An
 * unnamed tour is still our placeholder (2 hours, 10 seats, daily at 09:00), so
 * the assistant isn't told those as if the client had said them.
 */
function talkValues(step: Step, values: Values, tours: TourDraft[]) {
  const last = tours[tours.length - 1];
  const tour = last?.name.trim() ? last : undefined;
  const range = tour?.ranges[0];
  const fromTour: Record<string, string> = tour
    ? {
        "tour.name": tour.name,
        "tour.price": tour.base_price_per_person,
        "tour.duration_minutes": tour.duration_minutes,
        "tour.capacity": tour.default_capacity,
        "tour.description": tour.description,
        "tour.times": range ? range.times.filter(Boolean).join(", ") : "",
        "tour.days": range ? range.days_of_week.map((d) => DAY_LABELS[d]).join(", ") : "",
      }
    : {};
  const out: Record<string, string> = {};
  for (const field of step.fields || []) {
    const value = field.key.startsWith("tour.") ? fromTour[field.key] : values[field.key];
    if (value) out[field.key] = value;
  }
  return out;
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** "What is this?" plus, where the assistant can help, the talk or type switch. */
export function ScreenHead({
  step,
  mode,
  onMode,
  onExplain,
}: {
  step: Pick<Step, "explain" | "fields"> & { id: string };
  mode: SetupMode;
  onMode: (mode: SetupMode) => void;
  onExplain: () => void;
}) {
  const [open, setOpen] = useState(false);
  const talkable = Boolean(step.fields?.length);
  if (!step.explain && !talkable) return null;

  return (
    <div className="max-w-[560px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {step.explain ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`explain-${step.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-accent underline-offset-4 hover:underline"
            onClick={() => {
              if (!open) onExplain();
              setOpen(!open);
            }}
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
              <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M10 9v4.5M10 6.2v.1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            {open ? "Hide" : "What is this?"}
          </button>
        ) : (
          <span />
        )}
        {talkable && (
          <div role="group" aria-label="How you answer" className="inline-flex rounded-full border border-line-strong bg-white p-0.5 text-[13px]">
            {(["talk", "type"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => onMode(option)}
                className={`rounded-full px-3 py-1 transition ${
                  mode === option ? "bg-accent font-medium text-white" : "text-muted hover:text-ink"
                }`}
              >
                {option === "talk" ? "Talk it through" : "Fill in forms"}
              </button>
            ))}
          </div>
        )}
      </div>
      {open && step.explain && (
        <p
          id={`explain-${step.id}`}
          className="fade-in mt-3 max-w-xl rounded-xl bg-mint/50 px-4 py-3 text-[15px] leading-relaxed text-accent-dark"
        >
          {step.explain}
        </p>
      )}
    </div>
  );
}

export default function Wizard({ token, session }: { token: string; session: Session }) {
  const [values, setValues] = useState<Values>({});
  const [tours, setToursState] = useState<TourDraft[]>([]);
  const [creds, setCreds] = useState<Credentials>({});
  const [index, setIndex] = useState(0);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [mode, setMode] = useState<SetupMode | null>(null);
  const [site, setSite] = useState<SiteSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [note, setNote] = useState("");
  const [parked, setParked] = useState<{ email: string; admin_url: string; admin_email_sent: boolean } | null>(null);
  const [parking, setParking] = useState(false);
  // Which way the next step slides in.
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const [opening, setOpening] = useState(false);
  const [firstBooking, setFirstBooking] = useState<TestBooking | null>(null);

  const dirty = useRef(false);
  // Tours the server has, so one removed on screen is also taken off the booking site.
  const savedTours = useRef<string[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const heading = useRef<HTMLHeadingElement>(null);
  const opened = useRef<{ id: string; at: number } | null>(null);

  const step = STEPS[index];
  // v5: the waiver step came in before the last check, so positions
  // saved by an older wizard are meaningless. Those resume from the server's wizard_step.
  const storageKey = `bookingtours-wizard-v5-step-${token}`;
  // Once go-live has run the server refuses save-step, so nothing before it is editable.
  const live = values.subscription_status === "ACTIVE";

  const set = useCallback((patch: Values) => {
    dirty.current = true;
    setValues((current) => ({ ...current, ...patch }));
  }, []);

  const setTours = useCallback((next: TourDraft[]) => {
    dirty.current = true;
    setToursState(next);
  }, []);

  /** Best effort: tracking never slows or interrupts the client. */
  const track = useCallback(
    (event: TrackEvent) => {
      callWizard("track", token, { events: [event] }).catch(() => {});
    },
    [token],
  );

  /** What the assistant heard, put into the same boxes the client would type in. */
  const fill = useCallback(
    (fills: Record<string, FillValue>) =>
      flashChanged(() => {
        const patch: Values = {};
        const tourFills: Record<string, FillValue> = {};
        for (const [key, value] of Object.entries(fills)) {
          if (key.startsWith("tour.")) tourFills[key] = value;
          else if (JSON_KEYS.has(key)) patch[key] = JSON.stringify(value);
          else patch[key] = Array.isArray(value) ? value.join(", ") : String(value);
        }
        if (Object.keys(patch).length) set(patch);
        if (Object.keys(tourFills).length) {
          dirty.current = true;
          setToursState((current) => applyTourFills(current, tourFills));
        }
      }),
    [set],
  );

  const load = useCallback(async () => {
    const data = await callWizard<State>("get-state", token);
    const business = toValues(data.business || {});
    // The website lives with the drafts it produced, not on the business row.
    if (data.setup?.site?.url && !business.website) business.website = data.setup.site.url;
    if (data.login_email) business.login_email = data.login_email;
    // The two waiver answers live only on screen until Continue, so a reload of saved data keeps them.
    setValues((current) => ({
      ...business,
      ...(current.waiver_risks ? { waiver_risks: current.waiver_risks } : {}),
      ...(current.waiver_rules ? { waiver_rules: current.waiver_rules } : {}),
    }));
    setCreds(data.creds || {});
    setMode(data.setup?.mode || null);
    setSite(data.setup?.site || null);
    const loaded = toTours(data.tours || []);
    savedTours.current = loaded.map((tour) => tour.id!);
    setToursState(loaded.length > 0 ? loaded : [emptyTour()]);
    return data;
  }, [token]);

  const refresh = useCallback(async () => {
    try {
      await load();
    } catch (caught) {
      setError((caught as Error).message);
    }
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    // Loading the client's saved answers on mount is the one thing this screen
    // cannot do any other way, and the cancelled flag covers the unmount race.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
      .then((data) => {
        if (cancelled) return;
        let resume: number;
        if (data.business?.subscription_status === "ACTIVE") {
          resume = FINISH_INDEX;
        } else {
          let stored = NaN;
          try {
            stored = Number(window.localStorage.getItem(storageKey));
          } catch {
            // Private mode: fall back to the server's position.
          }
          resume =
            Number.isInteger(stored) && stored > 0 && stored < STEPS.length
              ? stored
              : stepIndexForSection(data.wizard_step || session.wizard_step);
          resume = Math.min(resume, REVIEW_INDEX);
        }
        setIndex(resume);
      })
      .catch((caught) => {
        if (!cancelled) setError((caught as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load, storageKey, session.wizard_step]);

  /** Runs saves one after another so a debounce and a Continue never overlap. */
  const save = useCallback(() => {
    const section: Section | null = step.section;
    if (!section || live) return Promise.resolve();

    dirty.current = false;
    setError("");
    setSaveState("saving");

    const run = async () => {
      if (section === "tours") {
        const payload = tours
          .filter((tour) => tour.name.trim())
          .map((tour, order) => ({
            ...(tour.id ? { id: tour.id } : {}),
            name: tour.name.trim(),
            base_price_per_person: Number(tour.base_price_per_person) || 0,
            duration_minutes: Number(tour.duration_minutes) || 0,
            default_capacity: Number(tour.default_capacity) || 0,
            description: tour.description,
            meeting_point: tour.meeting_point.trim(),
            sort_order: order,
            ranges: tour.ranges.filter(
              (range) =>
                range.start_date &&
                range.end_date &&
                range.times.filter(Boolean).length > 0 &&
                range.days_of_week.length > 0,
            ),
          }));

        if (payload.length === 0) {
          setSaveState("idle");
          return;
        }

        const result = await callWizard<{
          tours?: { tour_id: string; name: string; slots_created: number }[];
        }>("save-step", token, {
          step: "tours",
          data: { tours: payload, removed: savedTours.current.filter((id) => !tours.some((tour) => tour.id === id)) },
        });

        const created = (result.tours || []).reduce((sum, row) => sum + (row.slots_created || 0), 0);
        if (created > 0) setNote(`${created} departures added to your calendar`);
        await load();
      } else if (section === "waiver") {
        const risks = values.waiver_risks?.trim() || "";
        const rules = values.waiver_rules?.trim() || "";
        if (!risks && !rules) {
          setSaveState("idle");
          return;
        }
        const result = await callWizard<{ waiver_text: string }>("save-step", token, {
          step: "waiver",
          data: { risks, rules },
        });
        setValues((current) => ({ ...current, waiver_text: result.waiver_text }));
      } else {
        const data: Record<string, unknown> = {};
        for (const key of SECTION_KEYS[section]) {
          const value = values[key];
          if (value === undefined) continue;
          if (JSON_KEYS.has(key)) {
            try {
              data[key] = JSON.parse(value);
            } catch {
              continue;
            }
          } else {
            data[key] = value;
          }
        }
        if (Object.keys(data).length === 0) {
          setSaveState("idle");
          return;
        }
        // The server writes only its own whitelist and reports back what it took,
        // so never tell the client "Saved" when nothing actually landed.
        const result = await callWizard<{ saved?: string[] }>("save-step", token, {
          step: section,
          data,
        });
        if (Array.isArray(result.saved) && result.saved.length === 0) {
          setSaveState("idle");
          return;
        }
      }
      setSaveState("saved");
    };

    queue.current = queue.current.then(run, run).catch((caught: Error) => {
      dirty.current = true;
      setSaveState("idle");
      setError(caught.message);
      throw caught;
    });

    return queue.current;
  }, [step.section, live, tours, values, token, load]);

  useEffect(() => {
    if (!dirty.current) return;
    // Saving tours reloads them from the server, which would overwrite whatever
    // the client is halfway through typing. The waiver needs both answers. Those two
    // screens save on Continue only.
    if (step.section === "tours" || step.section === "waiver") return;
    const timer = setTimeout(() => {
      save().catch(() => {
        // Already surfaced in the error banner.
      });
    }, 1500);
    return () => clearTimeout(timer);
  }, [save, step.section]);

  useEffect(() => {
    if (loading) return;
    try {
      window.localStorage.setItem(storageKey, String(index));
    } catch {
      // Resume falls back to the server's wizard_step.
    }
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [index, loading, storageKey]);

  // One "open" per screen visit, which is also where its time on screen starts.
  useEffect(() => {
    if (loading || parked || opened.current?.id === step.id) return;
    opened.current = { id: step.id, at: Date.now() };
    track({ stage: 1, screen: step.id, event: "open" });
  }, [loading, parked, step.id, track]);

  function msOnScreen() {
    return opened.current ? Date.now() - opened.current.at : undefined;
  }

  function move(to: number) {
    setValidationError("");
    setSaveState("idle");
    const next = Math.min(Math.max(to, 0), STEPS.length - 1);
    setDir(next < index ? "back" : "forward");
    setIndex(next);
  }

  function changeMode(next: SetupMode) {
    setMode(next);
    if (next !== mode) track({ stage: 1, screen: step.id, event: "mode", detail: next });
  }

  async function goNext() {
    setNote("");
    const failed = step.validate?.(values);
    if (failed) {
      setValidationError(failed);
      return;
    }

    if (step.id === "tours") {
      const named = tours.filter((tour) => tour.name.trim());
      if (named.length === 0) {
        setValidationError("Add at least one tour, so your guests have something to book.");
        return;
      }
      const incomplete = named.find(
        (tour) =>
          !(Number(tour.base_price_per_person) > 0) || !(Number(tour.duration_minutes) > 0),
      );
      if (incomplete) {
        setValidationError(`${incomplete.name} still needs a price and a length.`);
        return;
      }
    }

    try {
      await save();
    } catch {
      return; // Stay put so nothing is lost. The banner explains why.
    }
    track({ stage: 1, screen: step.id, event: "done", ms: msOnScreen() });
    move(index + 1);
  }

  /** Open your site: the existing go-live action, then on to First payment. */
  async function openSite() {
    setOpening(true);
    setError("");
    try {
      const data = await callWizard<{ readiness: Readiness }>("go-live", token);
      setReadiness(data.readiness || {});
      setValues((current) => ({ ...current, subscription_status: "ACTIVE" }));
      track({ stage: 1, screen: step.id, event: "finish", ms: msOnScreen() });
      move(FINISH_INDEX);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setOpening(false);
    }
  }

  async function goTo(stepId: string) {
    const to = STEPS.findIndex((s) => s.id === stepId);
    if (to === -1 || live) return;
    try {
      await save();
    } catch {
      return;
    }
    move(to);
  }

  /** Busy client: save what's here, get the dashboard login, and finish there later. */
  async function finishLater() {
    setParking(true);
    setError("");
    try {
      await save();
      setParked(await callWizard<{ email: string; admin_url: string; admin_email_sent: boolean }>("finish-later", token));
      track({ stage: 1, screen: step.id, event: "skip", detail: "finish later", ms: msOnScreen() });
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setParking(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center" role="status">
        <div className="flex items-center gap-3 text-muted">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          Loading your setup
        </div>
      </div>
    );
  }

  const Screen = SCREENS[step.id];
  const businessName = values.business_name || session.business_name || "Your business";
  const bookingSiteUrl = values.booking_site_url || session.booking_site_url || "";
  const context: StepContext = {
    token,
    values,
    set,
    tours,
    setTours,
    creds,
    refresh,
    bookingSiteUrl,
    adminUrl: adminUrlFor(values.subdomain),
    businessName,
    goNext: () => void goNext(),
    goTo: (id) => void goTo(id),
    readiness,
    firstBooking,
    setFirstBooking,
    markYocoConnected: () => setCreds((current) => ({ ...current, yoco_configured: true })),
    mode,
    setMode: changeMode,
    site,
    setSite,
    track,
  };

  const talking = mode === "talk" && Boolean(step.fields?.length) && !live;
  const canGoBack = index > 0 && !live;
  const canFinishLater = index > 0 && index <= REVIEW_INDEX && !live;
  const status =
    saveState === "saving" ? "Saving" : note || (saveState === "saved" ? "All changes saved" : "");
  const firstName = (values.name || session.client_name || "").trim().split(/\s+/)[0];
  const title = step.id === "welcome" && firstName ? `Hi ${firstName}. ${step.title}` : step.title;
  // The server checks the same three things before it opens a site.
  const canOpen =
    tours.some((tour) => tour.name.trim() && (tour.slot_count || 0) > 0) && hasOwnWaiver(values.waiver_text);
  const savingTours = saveState === "saving" && step.section === "tours";
  const policy =
    step.id === "refunds" || step.id === "review"
      ? readTiers(values.refund_policy_tiers).map(describeTier).join(". ")
      : undefined;

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      {firstBooking && <Confetti />}
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2.5 border-b border-line bg-white px-4 text-sm sm:px-8 lg:px-14">
        <Mark />
        <strong className="font-display text-[15px]">BookingTours</strong>
        <span className="hidden min-w-0 truncate text-muted sm:inline">Setting up {businessName}</span>
        <span
          className={`ml-auto flex min-w-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${
            status ? "bg-mint text-accent-dark" : "hidden text-muted sm:flex"
          }`}
          aria-live="polite"
        >
          {saveState === "saving" ? (
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" />
          ) : status ? (
            <Check />
          ) : null}
          <span className="truncate">{status || (step.section === "tours" || step.section === "waiver" ? "Saves when you continue" : "Saves automatically")}</span>
        </span>
      </header>

      <div className="grid flex-1 min-[900px]:grid-cols-2">
        <main className="flex min-w-0 flex-col justify-center px-4 py-8 sm:px-8 sm:py-10 lg:px-14 lg:py-14">
          {parked ? (
            <div className="fade-in space-y-6">
              <h1 className="max-w-[16ch] font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.06] tracking-[-0.025em]">
                Finish in your dashboard
              </h1>
              <p className="max-w-[46ch] text-[17px] leading-relaxed">
                Everything you&apos;ve entered is saved.{" "}
                {parked.admin_email_sent
                  ? `We've emailed ${parked.email} a link to set your dashboard password. It works for 48 hours.`
                  : `Sign in with ${parked.email}. Can't find your password link? Ask your BookingTours contact to resend it.`}{" "}
                Your dashboard shows what&apos;s left and a Go live button for when you&apos;re ready.
              </p>
              {parked.admin_url && (
                <a href={parked.admin_url} target="_blank" rel="noreferrer" className="btn-primary self-start">
                  Open my dashboard
                </a>
              )}
            </div>
          ) : (
          <form
            key={step.id}
            id="wizard-step"
            data-dir={dir}
            className="step-in flex flex-col gap-6"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (step.id === "review") void openSite();
              else if (!OWN_BUTTON.has(step.id)) void goNext();
            }}
          >
            {step.label && (
              <div className="max-w-[520px] space-y-2 text-sm text-muted">
                <p>
                  <b className="font-semibold text-ink">{step.label}</b> · step {index} of {STEP_COUNT}
                </p>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-mint"
                  role="progressbar"
                  aria-label="Setup progress"
                  aria-valuemin={0}
                  aria-valuemax={STEP_COUNT}
                  aria-valuenow={index}
                  aria-valuetext={`${step.label}, step ${index} of ${STEP_COUNT}`}
                >
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-500 motion-reduce:transition-none"
                    style={{ width: `${(index / STEP_COUNT) * 100}%` }}
                  />
                </div>
              </div>
            )}

            <h1
              ref={heading}
              tabIndex={-1}
              className="max-w-[16ch] font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.06] tracking-[-0.025em] outline-none"
            >
              {title}
            </h1>
            {step.intro && <p className="max-w-[46ch] text-[17px] leading-relaxed">{step.intro}</p>}

            {!live && (
              <ScreenHead
                step={step}
                mode={mode || "type"}
                onMode={changeMode}
                onExplain={() => track({ stage: 1, screen: step.id, event: "explain" })}
              />
            )}

            {talking && (
              <div className="max-w-[560px]">
                <TalkLine
                  token={token}
                  step={step}
                  values={talkValues(step, values, tours)}
                  currency={values.currency || "ZAR"}
                  onFill={fill}
                />
              </div>
            )}

            <Screen {...context} />

            {validationError && (
              <p className="max-w-[560px] rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger" role="alert">
                {validationError}
              </p>
            )}

            {error && (
              <p className="max-w-[560px] rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger" role="alert">
                {error} Nothing is lost, try again in a moment.
              </p>
            )}

            {(canGoBack || !OWN_BUTTON.has(step.id)) && (
              <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
                {canGoBack && (
                  <button type="button" className="btn-ghost" onClick={() => move(index - 1)}>
                    Back
                  </button>
                )}
                {step.id === "review" ? (
                  <button type="submit" className="btn-primary" disabled={opening || !canOpen}>
                    {opening ? "Opening your site" : "Open my booking site"}
                  </button>
                ) : (
                  !OWN_BUTTON.has(step.id) && (
                    <button type="submit" className="btn-primary" disabled={savingTours}>
                      {savingTours ? "Saving tours" : "Continue"}
                    </button>
                  )
                )}
                {canFinishLater && (
                  <button
                    type="button"
                    className="rounded-full px-2 py-1.5 text-sm text-muted underline underline-offset-4 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 disabled:opacity-50"
                    disabled={parking}
                    onClick={() => void finishLater()}
                  >
                    {parking ? "Saving" : "Finish later in my dashboard"}
                  </button>
                )}
              </div>
            )}
          </form>
          )}
        </main>

        <aside className="min-w-0 bg-pine">
          <div className="sticky top-14 flex items-center justify-center px-4 py-8 sm:p-10 min-[900px]:min-h-[calc(100dvh-3.5rem)] lg:p-14">
            <div className="w-full min-w-0 max-w-[560px]">
              {step.id === "finish" && !parked ? (
                <WaitCard
                  booking={firstBooking}
                  yocoDone={Boolean(creds.yoco_configured || readiness?.yoco || firstBooking)}
                  values={values}
                  tours={tours}
                  adminUrl={context.adminUrl}
                />
              ) : (
                <Preview
                  values={values}
                  tours={tours}
                  bookingSiteUrl={bookingSiteUrl}
                  businessName={businessName}
                  caption={CAPTIONS[step.id]}
                  policy={policy}
                />
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
