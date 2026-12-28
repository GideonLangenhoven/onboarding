"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { callWizard } from "../../lib/api";
import { countSlots, duration, hasOwnWaiver, money, type StepContext, type TestBooking, type TourDraft, type Values } from "../../lib/onboarding";
import { describeTier, readTiers } from "./Refunds";
import { ReadWaiver } from "./Waiver";

function Row({
  label,
  children,
  warn,
  onEdit,
}: {
  label: string;
  children: ReactNode;
  warn?: string;
  onEdit: () => void;
}) {
  return (
    <li className="grid gap-x-3 gap-y-0.5 px-4 py-3 text-[14.5px] [overflow-wrap:anywhere] sm:grid-cols-[130px_minmax(0,1fr)_auto]">
      <span className="text-muted">{label}</span>
      <div className="min-w-0">
        {children}
        {warn && <p className="mt-1 text-[13px] text-warm">{warn}</p>}
      </div>
      <button
        type="button"
        className="justify-self-start text-sm font-medium text-accent underline-offset-4 hover:underline sm:justify-self-end"
        onClick={onEdit}
      >
        Edit<span className="sr-only"> {label.toLowerCase()}</span>
      </button>
    </li>
  );
}

/** Open your site: everything they answered, read back before the booking site goes public. */
export function Review({ values, tours, businessName, goTo }: StepContext) {
  const named = tours.filter((t) => t.name.trim());

  return (
    <div className="max-w-[560px] space-y-4">
      <ul className="divide-y divide-line rounded-[14px] border border-line">
        <Row label="Business" onEdit={() => goTo("business")}>
          {businessName}
        </Row>
        <Row label="Bookings go to" onEdit={() => goTo("business")}>
          {values.operator_email || "Not set yet"}
        </Row>
        {named.length === 0 && (
          <Row label="Tours" warn="Add a tour so guests have something to book." onEdit={() => goTo("tours")}>
            None yet
          </Row>
        )}
        {named.map((tour, i) => {
          const meet = tour.meeting_point.trim() || values.meeting_point || "";
          const departures = (tour.slot_count || 0) + countSlots(tour.ranges);
          return (
            <Row
              key={tour.id || i}
              label={`Tour ${i + 1}`}
              warn={
                departures === 0
                  ? "No departures on the calendar, so this tour can't be booked yet."
                  : meet
                    ? undefined
                    : "Guests won't know where to go. Add where they meet."
              }
              onEdit={() => goTo("tours")}
            >
              {[tour.name, `${money(values.currency, tour.base_price_per_person)} per person`, duration(tour.duration_minutes)]
                .filter(Boolean)
                .join(" · ")}
              <br />
              Meets at {meet || "not set yet"}
            </Row>
          );
        })}
        <Row label="If a guest cancels" onEdit={() => goTo("refunds")}>
          {readTiers(values.refund_policy_tiers).map(describeTier).join(" · ")}
        </Row>
        <Row
          label="Your waiver"
          warn={hasOwnWaiver(values.waiver_text) ? undefined : "Write your waiver before you open your site."}
          onEdit={() => goTo("waiver")}
        >
          {hasOwnWaiver(values.waiver_text) ? <ReadWaiver html={values.waiver_text} /> : "Not written yet"}
        </Row>
      </ul>
      <p className="hint">You can change any of this later in Settings.</p>
    </div>
  );
}

function Mark({ state }: { state: "done" | "next" | "later" }) {
  return (
    <span
      className={`mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full ${
        state === "done" ? "pop bg-accent text-white" : state === "next" ? "border-2 border-accent" : "border-2 border-line-strong"
      }`}
      aria-hidden="true"
    >
      {state === "done" && (
        <svg viewBox="0 0 16 16" className="h-3 w-3">
          <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

function RunStep({ state, title, children }: { state: "done" | "next" | "later"; title: string; children: ReactNode }) {
  return (
    <li
      aria-current={state === "next" ? "step" : undefined}
      className={`flex gap-3.5 rounded-[14px] border px-4 py-4 ${
        state === "next" ? "border-accent bg-mint/40" : "border-line"
      } ${state === "later" ? "text-muted" : ""}`}
    >
      <Mark state={state} />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <h2 className="font-display text-base font-bold leading-snug">
          {title}
          <span className="sr-only">{state === "done" ? ", done" : state === "next" ? ", do this now" : ", after that"}</span>
        </h2>
        {children}
      </div>
    </li>
  );
}

const FALLBACK = "You can also add it later in your dashboard under Settings, Integration Credentials.";

/** The key goes straight to save-credentials. It is never logged, stored or shown back. */
function ConnectYoco({ token, onConnected }: { token: string; onConnected: () => void }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function connect() {
    const secret = key.trim();
    if (!secret || busy) return;
    setBusy(true);
    setError("");
    try {
      await callWizard("save-credentials", token, { yoco_secret_key: secret });
      setKey("");
      onConnected();
    } catch (caught) {
      // Whatever the server says, the key itself never goes back on screen.
      setError(((caught as Error).message || "That didn't work.").split(secret).join("your key"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="hint mt-0.5">Paste your Yoco Live secret key. Payments then go straight into your Yoco account.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          className="input h-[38px] min-w-0 flex-[1_1_140px] py-0"
          aria-label="Yoco secret key"
          placeholder="Paste your Yoco secret key"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void connect();
            }
          }}
        />
        <button type="button" className="btn-primary" disabled={busy || !key.trim()} onClick={() => void connect()}>
          {busy ? "Connecting" : "Connect"}
        </button>
      </div>
      {error && (
        <p className="mt-3 rounded-lg border border-danger/20 bg-danger/5 px-3.5 py-2.5 text-sm text-danger" role="alert">
          {error} {FALLBACK}
        </p>
      )}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium text-accent underline-offset-4 hover:underline">
          Where do I find my Yoco key?
        </summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink">
          <li>Sign in to your Yoco account.</li>
          <li>Open Sell online, then Payment gateway.</li>
          <li>Copy the Live secret key. It starts with sk_live_.</li>
        </ol>
        <p className="hint mt-2">No Yoco account yet? Sign up with Yoco first. Your setup link keeps your place.</p>
      </details>
    </>
  );
}

/** First payment: the site is open, connect Yoco, then book yourself onto a trip and pay. */
export function Finish({
  token,
  bookingSiteUrl,
  adminUrl,
  values,
  tours,
  creds,
  readiness,
  firstBooking,
  setFirstBooking,
  markYocoConnected,
}: StepContext) {
  const [copied, setCopied] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    if (firstBooking) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const data = await callWizard<{ found: boolean; booking: TestBooking | null }>(
          "check-test-booking",
          token,
        );
        if (!cancelled && data.found && data.booking) setFirstBooking(data.booking);
      } catch {
        // Keep polling quietly. A blip here should not alarm anyone.
      }
    }, 6000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [token, firstBooking, setFirstBooking]);

  useEffect(() => {
    if (!firstBooking || done.current) return;
    done.current = true;
    // Already completed is still completed.
    callWizard("complete", token).catch(() => {});
  }, [firstBooking, token]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(bookingSiteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the address is on screen to select by hand.
    }
  }

  // The login goes to the invited address, which can differ from the bookings address.
  const email = values.login_email || values.operator_email;
  // A paid booking means payments work, wherever the key was added.
  const yocoDone = Boolean(creds.yoco_configured || readiness?.yoco || firstBooking);
  const host = bookingSiteUrl.replace(/^https?:\/\//, "");
  const departures = tours.reduce((sum, t) => sum + (t.slot_count || 0), 0);

  return (
    <div className="max-w-[608px] space-y-5">
      <ol className="space-y-2.5">
        <RunStep state="done" title="Your booking site is open">
          <p className="hint mt-0.5">
            {[host, departures > 0 && `${departures} departure${departures === 1 ? "" : "s"} on your calendar`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </RunStep>

        {yocoDone ? (
          <RunStep state="done" title="Yoco is connected">
            <p className="hint mt-0.5">Payments go straight into your Yoco account.</p>
          </RunStep>
        ) : (
          <RunStep state="next" title="Connect Yoco so guests can pay">
            <ConnectYoco token={token} onConnected={markYocoConnected} />
          </RunStep>
        )}

        {firstBooking ? (
          <RunStep state="done" title="You took your first payment">
            <p className="hint mt-0.5">Booking, payment and the confirmation email all work.</p>
          </RunStep>
        ) : yocoDone ? (
          <RunStep state="next" title="Book yourself onto a trip and pay">
            <p className="hint mt-0.5">
              Open your booking site on your phone, pick any date and pay with your own card. We are watching for
              it.
            </p>
            {bookingSiteUrl && (
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={bookingSiteUrl} target="_blank" rel="noreferrer" className="btn-primary">
                  Open my booking site
                </a>
                <button type="button" className="btn-ghost" onClick={() => void copy()}>
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
            )}
          </RunStep>
        ) : (
          <RunStep state="later" title="Book yourself onto a trip and pay">
            <p className="mt-0.5 text-sm">This is how you check that everything works.</p>
          </RunStep>
        )}
      </ol>

      <p className="hint max-w-[560px]">
        {readiness?.admin_email_sent
          ? `We emailed ${email || "you"} a link to set your dashboard password. It works for 48 hours.`
          : `Check ${email || "your inbox"} for the link to set your dashboard password. Can't find it? Ask your BookingTours contact to send it again.`}{" "}
        <a
          className="font-medium text-accent underline-offset-4 hover:underline"
          href={adminUrl}
          target="_blank"
          rel="noreferrer"
        >
          Open my dashboard
        </a>
      </p>
    </div>
  );
}

/** The pine half of First payment: waiting, then the booking the moment it is paid. */
export function WaitCard({
  booking,
  yocoDone,
  values,
  tours,
  adminUrl,
}: {
  booking: TestBooking | null;
  yocoDone: boolean;
  values: Values;
  tours: TourDraft[];
  adminUrl: string;
}) {
  const named = tours.filter((t) => t.name.trim());

  return (
    <div className="mx-auto w-full max-w-[480px] rounded-[18px] bg-white p-6 [overflow-wrap:anywhere]" aria-live="polite">
      {booking ? (
        <div className="fade-in">
          <h2 className="font-display text-xl font-bold leading-tight">Your first booking is in.</h2>
          <p className="hint mt-1.5">This is what every booking looks like from now on.</p>
          <div className="mt-4 rounded-xl bg-mint/50 px-4 py-3.5 text-sm">
            <span className="text-muted">Paid</span>
            <b className="block font-display text-3xl font-bold leading-tight tracking-tight tabular-nums">
              {money(values.currency, booking.total_amount) || booking.total_amount}
            </b>
            {/* The booking does not name its tour, so only say it when there is just one. */}
            {named.length === 1 ? `${named[0].name} · ` : ""}
            {booking.ref_code}
            <br />
            <span className="text-muted">{booking.customer_name}</span>
          </div>
          <a href={adminUrl} target="_blank" rel="noreferrer" className="btn-primary mt-4">
            Open my dashboard
          </a>
        </div>
      ) : (
        <>
          <h2 className="flex items-center font-display text-xl font-bold leading-tight">
            <span className="mr-2.5 h-[9px] w-[9px] shrink-0 animate-pulse rounded-full bg-accent motion-reduce:animate-none" aria-hidden="true" />
            Waiting for your first booking
          </h2>
          <p className="hint mt-1.5">
            {yocoDone
              ? "Nothing yet. It shows here within a few seconds of you paying."
              : "Connect Yoco first, then make a booking on your own site."}
          </p>
        </>
      )}
    </div>
  );
}
