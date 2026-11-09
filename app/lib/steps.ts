import type { AssistField, Values } from "./onboarding";
import { isValidTimezone } from "./onboarding";

/** The step names the edge function accepts for save-step. */
export type Section = "identity" | "operations" | "refunds" | "tours";

/** Exactly the columns each section is allowed to write. */
export const SECTION_KEYS: Record<Exclude<Section, "tours">, string[]> = {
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
  operations: ["meeting_point", "meeting_point_address", "directions", "arrival_instructions"],
  refunds: ["refund_policy_tiers", "refund_policy_text"],
};

// Stage 1 of four: take a paid booking. Logo, colours and headline moved to stage 2
// (drafted from their website), what to bring and the assistant's answers to stage 3,
// and WhatsApp to a session of its own. Those all live in the dashboard's Setup area.
export type StepId = "welcome" | "find" | "business" | "meeting" | "refunds" | "tours" | "review" | "finish";

export type Step = {
  id: StepId;
  /** null means this screen has nothing to save through save-step. */
  section: Section | null;
  /** Shown in the progress rail. */
  chapter: string;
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
    chapter: "Welcome",
    title: "Let's get you taking bookings",
  },
  {
    id: "find",
    section: "identity",
    chapter: "Your business",
    title: "Find your business on Google",
    intro: "One tap fills in your address and links your Google reviews. We also read your website, so your booking site is drafted for you.",
    explain:
      "Linking Google puts your star rating and reviews on your booking site, which is what makes a first-time guest trust you. Reading your website lets us draft your logo, colours, photos and headline, so you only check them later instead of building them.",
    // No talk line here: the search box is already one line, in your own words.
    validate: (v) =>
      isValidTimezone(v.timezone || "") ? null : "Please choose the time zone you operate in.",
  },
  {
    id: "business",
    section: "identity",
    chapter: "Your business",
    title: "Where should bookings go?",
    intro: "This is the name guests see on your booking site and on every confirmation.",
    explain:
      "Every new booking is emailed to your bookings address the moment it's paid, with the guest's details. Guests see your business name on the booking site, on their confirmation email and on their invoice.",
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
    id: "meeting",
    section: "operations",
    chapter: "On the day",
    title: "Where do guests meet you?",
    intro: "Your main meeting point, used for every tour unless you give a tour its own. It goes into every confirmation and reminder, so be specific.",
    explain:
      "Guests get this in their confirmation email and again in the reminder the day before, with a map link. A clear meeting point is the difference between a calm start and ten phone calls asking where you are.",
    ask: "Where do guests meet you? Tell me the spot, its address, and anything that helps them find it, like parking.",
    fields: [
      { key: "meeting_point", label: "Meeting point", kind: "text", hint: "The name of the spot" },
      { key: "meeting_point_address", label: "Its address", kind: "text" },
      { key: "directions", label: "How to find it", kind: "long" },
      { key: "arrival_instructions", label: "What to do on arrival", kind: "long" },
    ],
  },
  {
    id: "refunds",
    section: "refunds",
    chapter: "Policies",
    title: "Your cancellation policy",
    intro: "How much a guest gets back depending on how early they cancel. Most operators keep our default.",
    explain:
      "When a guest cancels, the refund is worked out from this policy automatically, so you never have to decide case by case. Guests see it before they pay, which cuts arguments later. You can still be kinder by hand at any time.",
    ask: "How much do guests get back if they cancel? For example: everything up to 48 hours before, half up to 24 hours, nothing after that.",
    fields: [
      { key: "refund_policy_tiers", label: "Refund tiers", kind: "tiers" },
      { key: "refund_policy_text", label: "Anything else guests should know", kind: "long" },
    ],
  },
  {
    id: "tours",
    section: "tours",
    chapter: "Your tours",
    title: "What do you sell?",
    intro: "Start with your main tour. Add the price and the times you run it, and you can add the rest later.",
    explain:
      "Each tour becomes a card on your booking site. The days and times you pick become departures on your calendar, and each departure takes bookings until its seats are full, so you can never be overbooked.",
    ask: "Tell me about your main tour: what's it called, what does it cost per person, how long does it take, how many people can you take, and on which days and times do you run it?",
    fields: [
      { key: "tour.name", label: "Tour name", kind: "text" },
      { key: "tour.price", label: "Price per person", kind: "money" },
      { key: "tour.duration_minutes", label: "Length in minutes", kind: "number", confirm: true },
      { key: "tour.capacity", label: "Seats per departure", kind: "number", confirm: true },
      { key: "tour.times", label: "Start times", kind: "list", hint: "24-hour, e.g. 08:00, 17:00" },
      { key: "tour.days", label: "Days it runs", kind: "list", hint: "Mon to Sun" },
      { key: "tour.months", label: "How many months ahead to open dates", kind: "number" },
      { key: "tour.description", label: "Description", kind: "long" },
    ],
    validate: () => null,
  },
  {
    id: "review",
    section: null,
    chapter: "Go live",
    title: "Check everything, then go live",
    intro: "Your booking site opens the moment you press the button. You can change anything later.",
    explain:
      "Going live opens your booking site and emails you your dashboard login. Guests can't pay until you connect Yoco in your dashboard, so do that next, before you share your link anywhere.",
  },
  {
    id: "finish",
    section: null,
    chapter: "Go live",
    title: "You're live",
  },
];

/** Screens after this point run once the tenant is trading, so nothing before it may be edited. */
export const REVIEW_INDEX = STEPS.findIndex((s) => s.id === "review");
export const FINISH_INDEX = STEPS.length - 1;

export const CHAPTERS = [...new Set(STEPS.map((s) => s.chapter))];

// Sections the server may still remember from before logo, the assistant and
// WhatsApp moved out of this wizard: resume at the screen that now follows them.
const MOVED_SECTIONS: Record<string, Section> = {
  branding: "operations",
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
