"use client";

import { money, type TourDraft, type Values } from "../lib/onboarding";

export const DEFAULT_COLOURS = {
  color_main: "#125e40",
  color_secondary: "#d9822f",
  color_cta: "#125e40",
};

/** A miniature of the guest-facing booking site in a browser frame, built from the answers so far. */
export default function Preview({
  values,
  tours,
  bookingSiteUrl,
  businessName,
  caption,
  policy,
}: {
  values: Values;
  tours: TourDraft[];
  bookingSiteUrl: string;
  businessName: string;
  /** The line under the frame. It sits on the dark pine half. */
  caption: string;
  /** The cancellation policy in words, on the screens where it is the subject. */
  policy?: string;
}) {
  const main = values.color_main || DEFAULT_COLOURS.color_main;
  const cta = values.color_cta || DEFAULT_COLOURS.color_cta;
  const named = tours.filter((t) => t.name.trim()).slice(0, 3);
  const host = bookingSiteUrl.replace(/^https?:\/\//, "") || "your booking site";
  const photo = /^https?:/.test(values.hero_image || "") ? values.hero_image : "";
  const sub = values.hero_subtitle || values.business_tagline || values.business_address || "";

  return (
    <figure aria-label="Live preview of your booking site" className="select-none">
      <div className="overflow-hidden rounded-[14px] bg-white">
        <p className="truncate bg-bg px-3 py-2 text-xs text-muted">{host}</p>

        <div
          className="relative flex h-44 flex-col justify-between bg-cover bg-center p-4 sm:h-56 sm:p-5"
          style={{ backgroundColor: main, backgroundImage: photo ? `url("${photo}")` : undefined }}
        >
          {photo && <span className="absolute inset-0 bg-[rgba(8,22,16,0.34)]" aria-hidden="true" />}
          <div className="relative flex items-center gap-2">
            {/^(https?:|data:)/.test(values.logo_url || "") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={values.logo_url} alt="" className="h-6 w-6 rounded bg-white/90 object-contain p-0.5" />
            ) : (
              <span
                className="flex h-6 w-6 items-center justify-center rounded bg-white/20 text-xs font-bold text-white"
                aria-hidden="true"
              >
                {businessName.trim().charAt(0).toUpperCase() || "B"}
              </span>
            )}
            <span className="truncate text-[13px] font-semibold text-white">{businessName}</span>
          </div>
          <div className="relative text-white">
            <p className="font-display text-[26px] font-bold leading-[1.05] tracking-tight sm:text-[30px]">
              {values.hero_title || businessName}
            </p>
            {sub && <p className="mt-1 line-clamp-2 text-[13px] text-white/90">{sub}</p>}
          </div>
        </div>

        <div className="space-y-2 p-3.5">
          {values.google_place_id && (
            <p className="rounded-xl bg-mint/50 px-3.5 py-2.5 text-[13px] text-ink">
              <span className="block text-xs text-muted">Google reviews</span>
              Your rating and reviews show here.
            </p>
          )}
          {named.length ? (
            named.map((tour, i) => {
              const meet = tour.meeting_point.trim() || values.meeting_point || "";
              return (
                <div key={tour.id || i} className="rounded-xl border border-line px-3.5 py-2.5">
                  <p className="truncate text-sm font-semibold text-ink">{tour.name}</p>
                  <p className="line-clamp-2 text-[13px] text-muted">
                    {[
                      money(values.currency, tour.base_price_per_person) &&
                        `${money(values.currency, tour.base_price_per_person)} per person`,
                      meet && `meets at ${meet}`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Price"}
                  </p>
                </div>
              );
            })
          ) : (
            <>
              <p className="flex justify-between rounded-xl border-[1.5px] border-dashed border-line-strong px-3.5 py-3 text-[13px] text-muted">
                <span>Your tours</span>
                <span>Price</span>
              </p>
              <p className="flex justify-between rounded-xl border-[1.5px] border-dashed border-line-strong px-3.5 py-3 text-[13px] text-muted">
                <span>Dates and times</span>
                <span>Book now</span>
              </p>
            </>
          )}
          {policy && (
            <p className="rounded-xl bg-mint/50 px-3.5 py-2.5 text-[13px] text-ink">
              <span className="block text-xs text-muted">Cancellation policy</span>
              {policy}. Or take a voucher for the full amount.
            </p>
          )}
          {named.length > 0 && (
            <span className="block rounded-full py-2 text-center text-sm font-semibold text-white" style={{ background: cta }}>
              Book now
            </span>
          )}
        </div>
      </div>
      <figcaption className="mt-3 text-center text-[13px] text-white/75">{caption}</figcaption>
    </figure>
  );
}
