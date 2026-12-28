import type { AssistField, Values } from "./onboarding";
import { hasOwnWaiver, isValidTimezone } from "./onboarding";

/** The step names this wizard saves through save-step. */
export type Section = "identity" | "refunds" | "tours" | "waiver";

/** Exactly the columns each section is allowed to write. */
export const SECTION_KEYS: Record<Exclude<Section, "tours" | "waiver">, string[]> = {
  identity: [
    "name",
    "business_name",
    "business_tagline",
    "business_address",
    "timezone",
    "currency",
    "google_place_id",
    "social_google_reviews",
    "operator_email",
    "notification_email",
  ],
  refunds: ["refund_policy_tiers", "refund_policy_text"],
};

// The meeting point is asked per tour, on the tours screen. A business-wide meeting
// point saved by an earlier version stays on the business as the fallback: this
// wizard no longer asks for it and never writes it.
export type StepId = "welcome" | "find" | "business" | "tours" | "refunds" | "waiver" | "review" | "finish";

export type Step = {
  id: StepId;
  /** null means this screen has nothing to save through save-step. */
  section: Section | null;
  /** Shown in the progress line, "<label> · step N of 7". Welcome has none. */
  label: string;
  title: string;
  intro?: string;
  /** "What is this?": what the feature does for them and what their guests see. */
  explain?: string;
  /** Talk it through: the assistant's opening question on this screen. */
  ask?: string;
  /** What the assistant may fill on this screen. */
  fields?: AssistField[];
  validate?: (values: Values) => string | null;
};

const email = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const STEPS: Step[] = [
  {
    id: "welcome",
    section: null,
    label: "",
    title: "Ten minutes to your first paid booking.",
  },
  {
    id: "find",
    section: "identity",
    label: "Your business",
    title: "Find your business on Google.",
    intro: "One search fills in your address and puts your Google reviews on your booking site.",
    explain:
      "Linking Google shows your reviews on your booking site. If you give us your website we read it for your logo, colours, photos and headline. You check those later, and nothing goes on your site until you say so.",
    // No talk line here: the search box is already one line, in your own words.
    validate: (v) =>
      isValidTimezone(v.timezone || "") ? null : "Please choose the time zone you operate in.",
  },
  {
    id: "business",
    section: "identity",
    label: "Where bookings go",
    title: "Where should new bookings go?",
    intro: "You get an email the moment a guest pays, with their details.",
    explain:
      "Guests see your business name on your booking site, on their confirmation email and on their invoice. New bookings are emailed to your bookings address.",
    ask: "What should guests see as your business name, and which email address should new bookings go to?",
    fields: [
      { key: "business_name", label: "Business name", kind: "text" },
      { key: "business_tagline", label: "One line about what you do", kind: "text" },
      { key: "name", label: "Your name", kind: "text" },
      { key: "operator_email", label: "Bookings email", kind: "text" },
      { key: "notification_email", label: "Also send booking alerts to", kind: "text" },
    ],
    validate: (v) =>
      !v.business_name?.trim()
        ? "Please enter your business name."
        : !email(v.operator_email || "")
          ? "Please enter a valid email address for your bookings."
          : v.notification_email?.trim() && !email(v.notification_email)
            ? "The booking alerts address does not look right."
            : null,
  },
  {
    id: "tours",
    section: "tours",
    label: "Your tours",
    title: "What tours do you run?",
    intro:
      "Add one tour or all of them. Each tour has its own price, times and meeting point. Guests get the meeting point of the tour they booked in their confirmation, their reminder and from the chat assistant.",
    explain:
      "Each tour becomes a card on your booking site. The days and times you pick become departures on your calendar, and each departure takes bookings until its seats are full.",
    ask: "Tell me about a tour: what's it called, what does it cost per person, how long does it take, how many people can you take, and on which days and times do you run it?",
    fields: [
      { key: "tour.name", label: "Tour name", kind: "text" },
      { key: "tour.price", label: "Price per person", kind: "money" },
      { key: "tour.duration_minutes", label: "Length in minutes", kind: "number", confirm: true },
      { key: "tour.capacity", label: "Seats per trip", kind: "number", confirm: true },
      { key: "tour.times", label: "Start times", kind: "list", hint: "24-hour, e.g. 08:00, 17:00" },
      { key: "tour.days", label: "Days it runs", kind: "list", hint: "Mon to Sun" },
      { key: "tour.months", label: "How many months ahead to open dates", kind: "number" },
      { key: "tour.description", label: "Description", kind: "long" },
    ],
    validate: () => null,
  },
  {
    id: "refunds",
    section: "refunds",
    label: "Cancellations",
    title: "What if a trip doesn't go ahead?",
    explain:
      "A guest cancels from My Bookings and gets back your policy's percentage, as a refund or as a voucher. A card refund waits on your Refunds page until you press Submit refund.",
    ask: "How much do guests get back if they cancel? For example: everything up to 48 hours before, half up to 24 hours, nothing after that.",
    fields: [
      { key: "refund_policy_tiers", label: "Refund tiers", kind: "tiers" },
      { key: "refund_policy_text", label: "Anything else guests should know", kind: "long" },
    ],
  },
  {
    id: "waiver",
    section: "waiver",
    label: "Your waiver",
    title: "What do guests sign before a trip?",
    intro:
      "Every guest signs a waiver. Tell us what can go wrong on your trips and what guests must do, and we put your answers into it.",
    explain:
      "Guests get a Sign waiver button in their confirmation and their reminder. A group must have signed before you can check it in. Your two answers become the first two sections. The rest covers fitness, belongings, photos and guests under 18.",
    ask: "What could go wrong on your trips, and what rules must guests follow to stay safe?",
    fields: [
      { key: "waiver_risks", label: "What can go wrong", kind: "long", hint: "only risks they mention, one per line" },
      { key: "waiver_rules", label: "What guests must do", kind: "long", hint: "only rules they mention, one per line" },
    ],
    validate: (v) =>
      hasOwnWaiver(v.waiver_text) || (v.waiver_risks?.trim() && v.waiver_rules?.trim())
        ? null
        : "Please fill in both boxes, so guests sign a waiver that fits your trips.",
  },
  {
    id: "review",
    section: null,
    label: "Open your site",
    title: "Check it, then open your site.",
    explain:
      "Opening your site makes it public and emails you a link to set your dashboard password. Guests can't pay until Yoco is connected. That is the next screen.",
  },
  {
    id: "finish",
    section: null,
    label: "First payment",
    title: "Your site is open. Now take a payment.",
  },
];

/** Screens after this point run once the tenant is trading, so nothing before it may be edited. */
export const REVIEW_INDEX = STEPS.findIndex((s) => s.id === "review");
export const FINISH_INDEX = STEPS.length - 1;

/** Welcome is not counted: "step N of 7" starts at Find. */
export const STEP_COUNT = STEPS.length - 1;

// Sections the server may still remember from screens this wizard no longer has
// (the business-wide meeting point, logo, the assistant, WhatsApp): resume at tours.
const MOVED_SECTIONS: Record<string, Section> = {
  operations: "tours",
  branding: "tours",
  faqs: "tours",
  whatsapp: "tours",
  yoco: "tours",
};

/**
 * The server only remembers which section was last saved. Resume at the first
 * screen of that section: any screen already answered comes back pre-filled,
 * so re-confirming one or two is cheaper than skipping an unanswered one.
 */
export function stepIndexForSection(section: string | null | undefined) {
  if (!section) return 0;
  if (section === "go-live" || section === "done") return FINISH_INDEX;
  const target = MOVED_SECTIONS[section] || section;
  const index = STEPS.findIndex((step) => step.section === target);
  return index === -1 ? 0 : index;
}
