"use client";

import type { ReactNode } from "react";
import type { SetupMode, StepContext } from "../../lib/onboarding";

const STAGES = [
  ["Take a paid booking", "Today, about ten minutes. Your business, meeting point, cancellation policy and first tour."],
  ["Look professional", "Your logo, colours, photos and headline, drafted from your website for you to check."],
  ["Run the day", "What guests bring, waivers, guides, reminders and WhatsApp. Before your first trip."],
  ["Grow", "Reviews, marketing, vouchers and promo codes. Once bookings are coming in."],
] as const;

function MicIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <rect x="7" y="2.5" width="6" height="10" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function PenIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path d="M12.5 4.5l3 3L8 15H5v-3l7.5-7.5zM11 6l3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function Choice({
  icon,
  title,
  detail,
  pressed,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="group flex h-full flex-col rounded-2xl border border-line bg-white p-5 text-left transition hover:border-accent hover:bg-mint/30 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20 aria-pressed:border-accent aria-pressed:bg-mint/40"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mint text-accent-dark transition group-hover:bg-accent group-hover:text-white">
        {icon}
      </span>
      <span className="mt-4 block font-display text-lg font-semibold">{title}</span>
      <span className="hint mt-1 block">{detail}</span>
    </button>
  );
}

export function Welcome({ values, businessName, mode, setMode, goNext }: StepContext) {
  const firstName = (values.name || "").trim().split(/\s+/)[0];

  function choose(next: SetupMode) {
    setMode(next);
    goNext();
  }

  return (
    <div className="space-y-8">
      <p className="text-[17px] leading-relaxed">
        {firstName ? `Hi ${firstName}. ` : ""}Let&apos;s get <strong>{businessName}</strong> taking paid bookings
        today. Setup comes in four short stages. This first one takes about ten minutes, and every answer saves as
        you go, so you can close the tab and come back to the same link.
      </p>

      <div>
        <ol className="space-y-2">
          {STAGES.map(([title, detail], i) => (
            <li
              key={title}
              className={`fade-in flex gap-3 rounded-xl border p-3.5 ${i === 0 ? "border-accent/30 bg-mint/40" : "border-line bg-bg/60"}`}
              style={{ animationDelay: `${150 + i * 90}ms` }}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  i === 0 ? "bg-accent text-white" : "bg-mint text-accent-dark"
                }`}
              >
                {i + 1}
              </span>
              <span>
                <span className="block text-sm font-semibold">
                  {title}
                  {i === 0 && <span className="ml-2 font-normal text-accent">Now</span>}
                </span>
                <span className="hint text-[13px]">{detail}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="hint mt-3">Stages two to four live in your dashboard. We&apos;ll point you to each one when it matters.</p>
      </div>

      <fieldset>
        <legend className="font-display text-xl font-semibold">How would you like to do this?</legend>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Choice
            icon={<MicIcon />}
            title="Talk it through"
            detail="Tell us about your business in your own words, typed or out loud. We fill in the boxes and you check them."
            pressed={mode === "talk"}
            onClick={() => choose("talk")}
          />
          <Choice
            icon={<PenIcon />}
            title="Fill in the forms"
            detail="Type your answers into the boxes yourself. Quickest if you know exactly what you want."
            pressed={mode === "type"}
            onClick={() => choose("type")}
          />
        </div>
        <p className="hint mt-3">
          You can switch at any time. You don&apos;t need any passwords or payment details today.
        </p>
      </fieldset>
    </div>
  );
}
