"use client";

import { useState } from "react";
import { TextField } from "../Field";
import { callWizard } from "../../lib/api";
import {
  CURRENCY_OPTIONS,
  TIMEZONE_OPTIONS,
  type SiteSummary,
  type StepContext,
} from "../../lib/onboarding";

export function Business({ values, set }: StepContext) {
  return (
    <div className="space-y-5">
      <TextField
        id="business_name"
        label="Business name"
        value={values.business_name || ""}
        onChange={(e) => set({ business_name: e.target.value })}
        autoComplete="organization"
        required
        autoFocus
      />
      <TextField
        id="business_tagline"
        label="One line about what you do"
        hint="Optional. For example: Sea kayaking with the penguins of Simon's Town."
        value={values.business_tagline || ""}
        onChange={(e) => set({ business_tagline: e.target.value })}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="name"
          label="Your name"
          value={values.name || ""}
          onChange={(e) => set({ name: e.target.value })}
          autoComplete="name"
        />
        <TextField
          id="operator_email"
          label="Bookings email"
          hint="Every new booking lands here."
          type="email"
          autoComplete="email"
          value={values.operator_email || ""}
          onChange={(e) => set({ operator_email: e.target.value })}
          required
        />
      </div>
      <TextField
        id="notification_email"
        label="Also send booking alerts to"
        hint="Optional. Leave blank to use your bookings email."
        type="email"
        value={values.notification_email || ""}
        onChange={(e) => set({ notification_email: e.target.value })}
      />
    </div>
  );
}

type Candidate = {
  place_id: string;
  name: string;
  address: string;
  website?: string;
  maps_uri?: string;
};

function hostOf(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
}

/** What the website read found, in plain words. */
function siteLine(site: SiteSummary) {
  const found = [
    site.logos ? `${site.logos} logo option${site.logos === 1 ? "" : "s"}` : "",
    site.photos ? `${site.photos} photo${site.photos === 1 ? "" : "s"}` : "",
    site.headline ? "a headline in your own words" : "",
  ].filter(Boolean);
  if (!found.length) return `We read ${hostOf(site.url)}, but there wasn't much we could use. You'll add your logo and photos in stage 2.`;
  const list = found.length > 1 ? `${found.slice(0, -1).join(", ")} and ${found[found.length - 1]}` : found[0];
  return `We read ${hostOf(site.url)} and found ${list}. You'll check them in stage 2. Nothing goes on your booking site until you say so.`;
}

export function Find({ token, values, set, site, setSite }: StepContext) {
  const [query, setQuery] = useState(values.business_name || "");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState<"idle" | "reading" | "failed">("idle");
  const linked = Boolean(values.google_place_id);

  async function search() {
    if (!query.trim()) return;
    setSearching(true);
    setMessage("");
    try {
      const data = await callWizard<{ candidates: Candidate[] }>("prefill-places", token, {
        query: query.trim(),
      });
      setCandidates(data.candidates || []);
      if (!data.candidates?.length) setMessage("No match on Google. Type your address below instead.");
    } catch {
      setCandidates([]);
      setMessage("Google search isn't available right now. Type your address below instead.");
    } finally {
      setSearching(false);
    }
  }

  async function readWebsite(url: string) {
    if (!url.trim()) return;
    setReading("reading");
    try {
      const data = await callWizard<{ site: SiteSummary | null }>("draft-site", token, { url: url.trim() });
      setSite(data.site);
      setReading("idle");
    } catch {
      setReading("failed");
    }
  }

  function choose(candidate: Candidate) {
    // Google's address ends in the country; South African operators are the default.
    const southAfrica = /south africa$/i.test(candidate.address.trim());
    const website = !values.website?.trim() && candidate.website ? candidate.website : "";
    set({
      ...(values.business_name?.trim() ? {} : { business_name: candidate.name }),
      business_address: candidate.address,
      google_place_id: candidate.place_id,
      social_google_reviews: candidate.maps_uri || "",
      ...(southAfrica && !values.timezone ? { timezone: "Africa/Johannesburg" } : {}),
      ...(southAfrica && !values.currency ? { currency: "ZAR" } : {}),
      ...(website ? { website } : {}),
    });
    setCandidates([]);
    setMessage("");
    if (website) void readWebsite(website);
  }

  return (
    <div className="space-y-6">
      <div>
        <label className="field" htmlFor="places-query">
          Your business name and town
        </label>
        <div className="flex gap-2">
          <input
            id="places-query"
            className="input flex-1"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void search();
              }
            }}
            placeholder="Sunset Kayaks, Simon's Town"
            autoFocus
          />
          <button type="button" className="btn-ghost shrink-0" onClick={() => void search()} disabled={searching}>
            {searching ? "Searching" : "Search"}
          </button>
        </div>
        {message && <p className="hint mt-2">{message}</p>}
      </div>

      {candidates.length > 0 && (
        <ul className="space-y-2" aria-label="Matches on Google">
          {candidates.map((candidate, i) => (
            <li key={candidate.place_id} className="fade-in" style={{ animationDelay: `${i * 70}ms` }}>
              <button
                type="button"
                onClick={() => choose(candidate)}
                className="w-full rounded-xl border border-line bg-white p-3.5 text-left transition hover:border-accent hover:bg-mint/30 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20"
              >
                <span className="block text-sm font-semibold">{candidate.name}</span>
                <span className="hint block text-[13px]">{candidate.address}</span>
                {candidate.website && <span className="mt-0.5 block text-[13px] text-accent">{hostOf(candidate.website)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {linked && (
        <p className="fade-in flex items-center gap-2 rounded-lg bg-mint/60 px-3.5 py-2.5 text-sm text-accent-dark">
          <span className="pop inline-block" style={{ animationDelay: "150ms" }} aria-hidden="true">★</span> Linked to Google. Your reviews will show on your booking site.
        </p>
      )}

      <TextField
        id="business_address"
        label="Your address"
        hint="Guests see this on their confirmation."
        value={values.business_address || ""}
        onChange={(e) => set({ business_address: e.target.value })}
        autoComplete="street-address"
      />

      <div>
        <label className="field" htmlFor="website">
          Your website
        </label>
        <div className="flex gap-2">
          <input
            id="website"
            className="input flex-1"
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="yourbusiness.co.za"
            aria-describedby="website-hint"
            value={values.website || ""}
            onChange={(e) => set({ website: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void readWebsite(values.website || "");
              }
            }}
          />
          <button
            type="button"
            className="btn-ghost shrink-0"
            onClick={() => void readWebsite(values.website || "")}
            disabled={reading === "reading" || !values.website?.trim()}
          >
            {reading === "reading" ? "Reading" : site ? "Read again" : "Read it"}
          </button>
        </div>
        <p id="website-hint" className="hint mt-1.5" aria-live="polite">
          {reading === "reading" ? (
            <span className="inline-flex items-center gap-2 text-accent-dark">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              Reading your website. Carry on, this happens in the background.
            </span>
          ) : reading === "failed" ? (
            "We couldn't read that website. No problem, you'll add your logo and photos yourself in stage 2."
          ) : site ? (
            siteLine(site)
          ) : (
            "Optional. We read it to draft your logo, colours, photos and headline, so stage 2 is mostly checking."
          )}
        </p>
      </div>

      <details className="group rounded-xl border border-line" open={!values.timezone}>
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm">
          <span>
            <span className="font-medium">Time zone and currency</span>
            <span className="hint ml-2">
              {(values.timezone || "Not set").replace(/_/g, " ")} · {values.currency || "ZAR"}
            </span>
          </span>
          <span className="text-muted transition group-open:rotate-180" aria-hidden="true">⌄</span>
        </summary>
        <div className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
          <div>
            <label className="field" htmlFor="timezone">
              Time zone
            </label>
            <select
              id="timezone"
              className="input"
              value={values.timezone || ""}
              onChange={(e) => set({ timezone: e.target.value })}
            >
              <option value="">Choose your time zone</option>
              {TIMEZONE_OPTIONS.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field" htmlFor="currency">
              Currency
            </label>
            <select
              id="currency"
              className="input"
              value={values.currency || "ZAR"}
              onChange={(e) => set({ currency: e.target.value })}
            >
              {CURRENCY_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>
      </details>
    </div>
  );
}
