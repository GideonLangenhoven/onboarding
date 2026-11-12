"use client";

import type { StepContext } from "../../lib/onboarding";

export function Tick() {
  return (
    <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-white" aria-hidden="true">
      <svg viewBox="0 0 16 16" className="h-3 w-3">
        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function Welcome({ businessName, bookingSiteUrl, goNext }: StepContext) {
  const host = bookingSiteUrl.replace(/^https?:\/\//, "");
  const have = [
    ["Your own booking site", host ? `, at ${host}` : ""],
    ["Your tours", ", with their dates on the calendar"],
    ["Card payments", ", straight into your Yoco account"],
  ];

  return (
    <div className="space-y-6">
      <p className="max-w-[46ch] text-[17px] leading-relaxed">
        Answer a few questions about {businessName} and your booking site fills in as you go. When you finish you
        will have:
      </p>

      <ul className="max-w-xl divide-y divide-line">
        {have.map(([title, rest]) => (
          <li key={title} className="flex gap-3 py-2.5 text-[15px]">
            <Tick />
            <span className="min-w-0 break-words">
              <strong>{title}</strong>
              {rest}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <button type="button" className="btn-primary" onClick={goNext}>
          Start
        </button>
        <span className="hint">Have your tour prices and times ready. Everything saves as you go.</span>
      </div>
    </div>
  );
}
