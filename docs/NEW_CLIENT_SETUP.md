# New client setup

## What this app is

A one-question-per-screen wizard the client fills in on their own machine while a support agent
walks them through it on a call. It holds no secrets and has no server routes of its own. Every
action goes through a single token-gated edge function, `onboarding-wizard`, called with the
Supabase anon key.

## Environment variables

Only two, and both are public:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

There is no service-role key, no encryption key and no mail provider key on this deployment. If you
find yourself adding one, something has gone wrong. All privileged work happens inside the
`onboarding-wizard` edge function in the platform repo.

## The flow

1. A super admin generates an invite token in the platform admin. That creates a skeleton tenant and
   returns a link of the form `https://onboarding.bookingtours.co.za?token=<uuid>`.
2. Send the client that link and get them on a call.
3. This wizard is stage 1 of four: take a paid booking. The first screen shows all four stages and
   asks "Talk it through, or fill in the forms?". Talk mode puts an assistant on every screen that
   fills the boxes from what the client types or says out loud; prices, seats and lengths wait for a
   tap. They can switch at any time. Then six short screens: find on Google, where bookings go,
   meeting point, cancellation policy, first tour, review. Each has a "What is this?" explainer.
   Every answer autosaves onto the real tenant as they advance, so a refresh or a dropped call
   resumes where they left off.
4. The review screen summarises everything with an Edit link per section. Pressing Go live turns the
   tenant on and emails the client a password link for `{subdomain}.admin.bookingtours.co.za`.
   After that the wizard is read-only, because the server refuses edits to a live business.
5. The finish screen links to the booking site and the client's own dashboard, and lists what is
   left: set a password, connect Yoco in dashboard Settings (the wizard no longer takes the key,
   the edge function refuses it), and make a paid test booking. The wizard polls for that booking
   and closes the invite once it lands.
6. Logo, colours, photos and headline (stage 2), what to bring, waivers and FAQs (stage 3) and
   marketing (stage 4) live in the dashboard under Setup. The website the client gives on the Google
   screen is read in the background (`draft-site`), so stage 2 opens already drafted.
7. WhatsApp is its own session. The wizard never asks for a token; it is connected later from the
   dashboard.
8. Every screen open, finish, "What is this?" tap, mode switch and assistant question is recorded
   in `setup_events`. Super admins see who is stuck where under Super Admin, Setup progress.

## What the agent should watch for on the call

- The Google screen fills the address, the reviews link and the time zone. If that comes back empty
  or unavailable, the client types their address in by hand and nothing is lost.
- If Google knows their website, it is read straight away. A site that can't be read only means
  stage 2 starts empty.
- The tours screen shows a live count of the departures about to be created. Sanity check it with
  the client before pressing Next, especially the end date.
- A tour that already has departures starts with no new date ranges, so pressing Next again does not
  pile duplicate slots onto the calendar.

## After the call

The token is single use and expires. If a client needs to change something later, they do it in the
admin dashboard, not here.
