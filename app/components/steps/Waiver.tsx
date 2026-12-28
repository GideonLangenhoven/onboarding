"use client";

import { TextArea } from "../Field";
import { hasOwnWaiver, waiverLines, type StepContext } from "../../lib/onboarding";

/** The whole waiver as guests will read it. Plain text, never rendered as HTML. */
export function ReadWaiver({ html }: { html: string | undefined }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-accent underline-offset-4 hover:underline">
        Read the whole waiver
      </summary>
      <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto rounded-xl bg-bg px-4 py-3 [overflow-wrap:anywhere]">
        {waiverLines(html).map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    </details>
  );
}

export function Waiver({ values, set }: StepContext) {
  const saved = hasOwnWaiver(values.waiver_text);
  return (
    <div className="max-w-[560px] space-y-5">
      {saved && (
        <div className="space-y-2 rounded-[14px] border border-line px-4 py-3">
          <p className="text-[15px]">Your waiver is saved. To write it again, fill in both boxes.</p>
          <ReadWaiver html={values.waiver_text} />
        </div>
      )}
      <TextArea
        id="waiver_risks"
        label="What can go wrong on your trips?"
        hint="One per line. Think of the place, the weather, animals, equipment and how fit guests must be."
        rows={5}
        maxLength={3000}
        placeholder={"Uneven ground and long walks\nSudden changes in the weather"}
        value={values.waiver_risks || ""}
        onChange={(e) => set({ waiver_risks: e.target.value })}
      />
      <TextArea
        id="waiver_rules"
        label="What must guests do to stay safe?"
        hint="One per line. These are your own rules and instructions."
        rows={5}
        maxLength={3000}
        placeholder={"Stay with the guide at all times\nWear closed shoes"}
        value={values.waiver_rules || ""}
        onChange={(e) => set({ waiver_rules: e.target.value })}
      />
      <p className="hint">
        You can read the whole waiver on the next screen and change any word later in Settings. It is a starting
        point, not legal advice, so ask your lawyer or insurer to check it.
      </p>
    </div>
  );
}
