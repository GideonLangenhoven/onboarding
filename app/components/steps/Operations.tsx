"use client";

import { TextArea, TextField } from "../Field";
import type { StepContext } from "../../lib/onboarding";

export function Meeting({ values, set }: StepContext) {
  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="meeting_point"
          label="Meeting point"
          hint="The name of the spot."
          placeholder="The slipway at Long Beach"
          value={values.meeting_point || ""}
          onChange={(e) => set({ meeting_point: e.target.value })}
          autoFocus
        />
        <div>
          <TextField
            id="meeting_point_address"
            label="Its address"
            value={values.meeting_point_address || ""}
            placeholder={values.business_address || ""}
            onChange={(e) => set({ meeting_point_address: e.target.value })}
          />
          {values.business_address && !values.meeting_point_address && (
            <button
              type="button"
              className="chip mt-2"
              onClick={() => set({ meeting_point_address: values.business_address })}
            >
              Same as my business address
            </button>
          )}
        </div>
      </div>
      <TextArea
        id="directions"
        label="How to find it"
        hint="Parking, landmarks, anything that stops a guest phoning you lost."
        rows={3}
        value={values.directions || ""}
        onChange={(e) => set({ directions: e.target.value })}
      />
      <TextArea
        id="arrival_instructions"
        label="What to do on arrival"
        rows={2}
        placeholder="Come to the blue container 15 minutes before your start time."
        value={values.arrival_instructions || ""}
        onChange={(e) => set({ arrival_instructions: e.target.value })}
      />
    </div>
  );
}
