export const TIMEZONE_OPTIONS = [
  "Africa/Johannesburg",
  "UTC",
  "Africa/Cairo",
  "Africa/Lagos",
  "America/Anchorage",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/New_York",
  "America/Phoenix",
  "Asia/Bangkok",
  "Asia/Dubai",
  "Asia/Hong_Kong",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Perth",
  "Australia/Sydney",
  "Europe/Amsterdam",
  "Europe/Berlin",
  "Europe/London",
  "Europe/Paris",
] as const;

const VALID_TIMEZONES = new Set<string>(TIMEZONE_OPTIONS);

export const CURRENCY_OPTIONS = ["ZAR", "USD", "EUR", "GBP", "AUD", "NAD"] as const;

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function isValidTimezone(value: string) {
  return VALID_TIMEZONES.has(String(value || "").trim());
}

export function slugify(value: string) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export type ScheduleRange = {
  start_date: string;
  end_date: string;
  times: string[];
  days_of_week: number[];
};

export type TourDraft = {
  id?: string;
  name: string;
  base_price_per_person: string;
  duration_minutes: string;
  default_capacity: string;
  description: string;
  /** Where guests meet for this tour. Blank falls back to a business-wide point, if one was saved. */
  meeting_point: string;
  ranges: ScheduleRange[];
  slot_count?: number;
};

export type RefundTier = { hours_before: number; refund_percent: number };

/** Mirrors hasOwnWaiver in the edge function: shorter than this and guests get the standard wording. */
export function hasOwnWaiver(html: string | undefined) {
  return waiverLines(html).join(" ").length >= 100;
}

/** The saved waiver as plain lines, to read back. The server escapes what was typed; undo that here. */
export function waiverLines(html: string | undefined) {
  return (html || "")
    .replace(/<br\s*\/?>|<\/p>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .split("\n").map((line) => line.trim()).filter(Boolean);
}

export type Faq = { question: string; answer: string };

/** Every business-column answer, held as a string and coerced by the server. */
export type Values = Record<string, string>;

export type Credentials = {
  yoco_configured?: boolean;
  yoco_webhook_status?: string;
  wa_status?: "connected" | "pending";
  /** The Meta app and Embedded Signup configuration, when the edge function has them. */
  wa_signup?: { app_id: string; config_id: string } | null;
};

export type Readiness = Record<string, boolean | string | number | null>;

const ADMIN_DOMAIN = "admin.bookingtours.co.za";

/** Mirrors adminOriginFor in the onboarding-wizard edge function. */
export function adminUrlFor(subdomain?: string) {
  return subdomain ? `https://${subdomain}.${ADMIN_DOMAIN}` : `https://${ADMIN_DOMAIN}`;
}

export function money(currency: string | undefined, amount: string | number) {
  const value = Number(amount);
  if (!(value > 0)) return "";
  try {
    return new Intl.NumberFormat("en-ZA", {
      style: "currency",
      currency: currency || "ZAR",
      maximumFractionDigits: value % 1 ? 2 : 0,
    }).format(value);
  } catch {
    return `${currency || "ZAR"} ${value}`;
  }
}

export function duration(minutes: string | number) {
  const m = Number(minutes) || 0;
  if (m <= 0) return "";
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return [h ? `${h}h` : "", rest ? `${rest}m` : ""].filter(Boolean).join(" ");
}

/** Talk it through, or fill in the forms. Chosen on the first screen, switchable any time. */
export type SetupMode = "talk" | "type";

/** What draft-site found on their website, for the "we read your website" line. */
export type SiteSummary = { url: string; logos: number; photos: number; headline: boolean };

/** A field the assistant may fill. Mirrors AssistField in the edge function's _shared/setup-assist.ts. */
export type AssistField = {
  key: string;
  label: string;
  kind: "text" | "long" | "number" | "money" | "choice" | "list" | "tiers";
  hint?: string;
  options?: string[];
  /** Ask for a tap before using what the assistant filled in. Money always does. */
  confirm?: boolean;
};

export type FillValue = string | number | string[] | RefundTier[];

/** One setup_events row, minus what the server adds. */
export type TrackEvent = {
  stage: 1;
  screen: string;
  event: "open" | "done" | "skip" | "explain" | "ask" | "mode" | "finish";
  detail?: string;
  ms?: number;
};

const DAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/**
 * The assistant's "tour.*" fills applied to the tour being talked about: always
 * the last one, so "Add another tour" then talking fills the new card. Dates open
 * from today for the months they asked for, so the departures show up on
 * Continue like a typed schedule.
 */
export function applyTourFills(tours: TourDraft[], fills: Record<string, FillValue>): TourDraft[] {
  const list = tours.length ? [...tours] : [emptyTour()];
  const index = list.length - 1;
  const tour = { ...list[index], ranges: list[index].ranges.map((r) => ({ ...r })) };
  const text = (v: FillValue | undefined) => (v === undefined ? undefined : String(v));
  if (fills["tour.name"] !== undefined) tour.name = text(fills["tour.name"])!;
  if (fills["tour.price"] !== undefined) tour.base_price_per_person = text(fills["tour.price"])!;
  if (fills["tour.duration_minutes"] !== undefined) tour.duration_minutes = text(fills["tour.duration_minutes"])!;
  if (fills["tour.capacity"] !== undefined) tour.default_capacity = text(fills["tour.capacity"])!;
  if (fills["tour.description"] !== undefined) tour.description = text(fills["tour.description"])!;

  const times = fills["tour.times"];
  const days = fills["tour.days"];
  const months = Number(fills["tour.months"]);
  if (Array.isArray(times) || Array.isArray(days) || months > 0) {
    if (!tour.ranges.length) tour.ranges = [emptyRange()];
    const range = tour.ranges[0];
    if (Array.isArray(times) && times.length) range.times = times.map(String);
    if (Array.isArray(days) && days.length) {
      const mapped = days.map((d) => DAY_INDEX[String(d)]).filter((d) => d !== undefined);
      if (mapped.length) range.days_of_week = [...new Set(mapped)].sort();
    }
    if (months > 0) {
      const end = new Date(`${range.start_date || today()}T00:00:00Z`);
      end.setUTCMonth(end.getUTCMonth() + Math.min(Math.round(months), 24));
      range.end_date = end.toISOString().slice(0, 10);
    }
  }
  list[index] = tour;
  return list;
}

/** What check-test-booking returns. It does not say which tour was booked. */
export type TestBooking = {
  id: string;
  ref_code: string;
  customer_name: string;
  total_amount: number;
  status: string;
};

/** Everything a step screen is given by the wizard. */
export type StepContext = {
  token: string;
  values: Values;
  set: (patch: Values) => void;
  tours: TourDraft[];
  setTours: (next: TourDraft[]) => void;
  creds: Credentials;
  refresh: () => Promise<void>;
  bookingSiteUrl: string;
  /** The tenant's own admin console, {subdomain}.admin.bookingtours.co.za. */
  adminUrl: string;
  businessName: string;
  goNext: () => void;
  goTo: (stepId: string) => void;
  readiness: Readiness | null;
  /** The first paid booking after the site opened, once check-test-booking finds it. */
  firstBooking: TestBooking | null;
  setFirstBooking: (booking: TestBooking) => void;
  /** Called once save-credentials has accepted the Yoco key. */
  markYocoConnected: () => void;
  mode: SetupMode | null;
  setMode: (mode: SetupMode) => void;
  /** What we found on their website, once draft-site has read it. */
  site: SiteSummary | null;
  setSite: (site: SiteSummary | null) => void;
  /** Fire-and-forget setup tracking. */
  track: (event: TrackEvent) => void;
};

export function emptyRange(): ScheduleRange {
  return { start_date: today(), end_date: "", times: ["09:00"], days_of_week: [1, 2, 3, 4, 5, 6, 0] };
}

export function emptyTour(): TourDraft {
  return {
    name: "",
    base_price_per_person: "",
    duration_minutes: "120",
    default_capacity: "10",
    description: "",
    meeting_point: "",
    ranges: [emptyRange()],
  };
}

/**
 * Client-side preview only. The server does the real slot generation, this just
 * tells the operator roughly how many time slots they are about to create.
 */
export function countSlots(ranges: ScheduleRange[]) {
  let total = 0;
  for (const range of ranges) {
    const times = range.times.filter(Boolean);
    if (!range.start_date || !range.end_date || times.length === 0) continue;
    if (range.days_of_week.length === 0) continue;

    const start = new Date(`${range.start_date}T00:00:00`);
    const end = new Date(`${range.end_date}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) continue;

    for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
      if (range.days_of_week.includes(day.getDay())) total += times.length;
    }
  }
  return total;
}
