"use client";

import { useEffect, useState } from "react";
import { TextArea } from "../Field";
import type { RefundTier, StepContext } from "../../lib/onboarding";

const PRESETS: { name: string; detail: string; tiers: RefundTier[] }[] = [
  {
    name: "Flexible",
    detail: "Full refund up to 24 hours before the trip",
    tiers: [
      { hours_before: 24, refund_percent: 100 },
      { hours_before: 0, refund_percent: 0 },
    ],
  },
  {
    name: "Standard",
    detail: "Full refund up to 48 hours before, half up to 24 hours before",
    tiers: [
      { hours_before: 48, refund_percent: 100 },
      { hours_before: 24, refund_percent: 50 },
      { hours_before: 0, refund_percent: 0 },
    ],
  },
  {
    name: "Strict",
    detail: "Half refund up to 7 days before, nothing after that",
    tiers: [
      { hours_before: 168, refund_percent: 50 },
      { hours_before: 0, refund_percent: 0 },
    ],
  },
];

const DEFAULT_TIERS = PRESETS[1].tiers;

export function readTiers(raw: string | undefined): RefundTier[] {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as RefundTier[]) : DEFAULT_TIERS;
  } catch {
    return DEFAULT_TIERS;
  }
}

export function describeTier(tier: RefundTier) {
  const when =
    tier.hours_before === 0
      ? "Later than that"
      : tier.hours_before % 24 === 0
        ? `${tier.hours_before / 24} day${tier.hours_before === 24 ? "" : "s"}+ before`
        : `${tier.hours_before}h+ before`;
  return `${when}: ${tier.refund_percent}% back`;
}

export function Refunds({ values, set }: StepContext) {
  const tiers = readTiers(values.refund_policy_tiers);
  const current = JSON.stringify(tiers);
  const [custom, setCustom] = useState(false);
  // Tiers that match no preset are their own, whether typed here or saved earlier.
  const own = custom || !PRESETS.some((preset) => JSON.stringify(preset.tiers) === current);

  // Nobody should reach the last check with no policy just because they agreed with
  // the default and pressed Continue, so write it in the moment it is shown.
  useEffect(() => {
    if (!values.refund_policy_tiers) set({ refund_policy_tiers: JSON.stringify(DEFAULT_TIERS) });
  }, [values.refund_policy_tiers, set]);

  function write(next: RefundTier[]) {
    const sorted = [...next].sort((a, b) => b.hours_before - a.hours_before);
    set({ refund_policy_tiers: JSON.stringify(sorted) });
  }

  function update(index: number, patch: Partial<RefundTier>) {
    write(tiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)));
  }

  return (
    <div className="max-w-[560px] space-y-9">
      <section className="space-y-3" aria-labelledby="guest-cancels">
        <h2 id="guest-cancels" className="font-display text-lg font-bold">
          When a guest cancels
        </h2>
        <p className="hint">
          A guest who cancels can take a voucher for the full amount, or a refund. Choose how much of a refund they
          get, depending on how early they cancel. Guests see this before they pay. Refunds wait on your Refunds
          page until you send them.
        </p>

        <div className="space-y-2" role="radiogroup" aria-labelledby="guest-cancels">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              role="radio"
              aria-checked={!own && JSON.stringify(preset.tiers) === current}
              onClick={() => {
                setCustom(false);
                write(preset.tiers);
              }}
              className="opt"
            >
              <span className="block text-[15px] font-semibold">{preset.name}</span>
              <span className="hint">{preset.detail}</span>
            </button>
          ))}
          <button type="button" role="radio" aria-checked={own} onClick={() => setCustom(true)} className="opt">
            <span className="block text-[15px] font-semibold">Set my own</span>
            <span className="hint">Choose your own notice periods and percentages</span>
          </button>
        </div>

        {own && (
          <div className="fade-in space-y-3 pt-1">
            {tiers.map((tier, index) => (
              <div key={index} className="flex flex-wrap items-center gap-2 text-sm">
                <label htmlFor={`hours-${index}`}>Cancels</label>
                <input
                  id={`hours-${index}`}
                  className="input w-20 py-1.5"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={tier.hours_before}
                  onChange={(e) => update(index, { hours_before: Number(e.target.value) })}
                />
                <span className="text-muted">hours or more before, gets</span>
                <input
                  id={`percent-${index}`}
                  aria-label="Percent refunded"
                  className="input w-20 py-1.5"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  value={tier.refund_percent}
                  onChange={(e) => update(index, { refund_percent: Number(e.target.value) })}
                />
                <span className="text-muted">% back</span>
                {tiers.length > 1 && (
                  <button
                    type="button"
                    className="ml-auto text-sm text-muted underline-offset-4 hover:text-danger hover:underline"
                    onClick={() => write(tiers.filter((_, i) => i !== index))}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="btn-small"
              onClick={() => write([...tiers, { hours_before: 12, refund_percent: 25 }])}
            >
              + Add a step
            </button>
          </div>
        )}

        <div className="pt-2">
          <TextArea
            id="refund_policy_text"
            label="Anything else guests should know"
            hint="Optional. Shown with your policy."
            rows={2}
            value={values.refund_policy_text || ""}
            onChange={(e) => set({ refund_policy_text: e.target.value })}
          />
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="you-cancel">
        <h2 id="you-cancel" className="font-display text-lg font-bold">
          When you cancel, for weather or anything else
        </h2>
        <p className="hint">
          Your policy above does not apply. Guests are owed the full amount they paid. Each time you cancel a trip
          you decide what to offer: a refund, a voucher, a new date, or any mix. You can also choose to sort it out
          with your guests yourself. There is nothing to set up now.
        </p>
      </section>
    </div>
  );
}
