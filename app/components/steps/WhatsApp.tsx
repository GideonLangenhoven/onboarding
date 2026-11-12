"use client";

import { useEffect, useRef, useState } from "react";
import { TextArea, TextField } from "../Field";
import Mark from "../Mark";
import { ScreenHead } from "../Wizard";
import { Tick } from "./Welcome";
import { callWizard } from "../../lib/api";
import type { StepContext } from "../../lib/onboarding";

/** Must match GRAPH_VERSION in the onboarding-wizard edge function. */
const GRAPH_VERSION = "v25.0";
/** Where Meta's Embedded Signup window posts its progress from: any https facebook.com host, as Meta's own sample checks. */
const META_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*facebook\.com$/;
/** BookingTours' Meta business, which an operator shares their WhatsApp account with by hand. */
const PARTNER_BUSINESS_ID = "2304217393358934";

type Phone = {
  phone_number_id: string;
  display_phone_number: string | null;
  verified_name: string | null;
  status: string | null;
};

type LoginResponse = { authResponse?: { code?: string } | null };

type MetaSdk = {
  init: (options: Record<string, unknown>) => void;
  login: (callback: (response: LoginResponse) => void, options: Record<string, unknown>) => void;
};

declare global {
  interface Window {
    FB?: MetaSdk;
    fbAsyncInit?: () => void;
  }
}

let sdk: Promise<MetaSdk> | null = null;

/** Meta's sign-in script, loaded once and ahead of the click: the popup has to open from the click itself. */
function loadSdk(appId: string) {
  if (!sdk) {
    sdk = new Promise((resolve, reject) => {
      if (window.FB) {
        resolve(window.FB);
        return;
      }
      window.fbAsyncInit = () => {
        window.FB?.init({ appId, version: GRAPH_VERSION, cookie: false, xfbml: false, autoLogAppEvents: false });
        if (window.FB) resolve(window.FB);
      };
      const script = document.createElement("script");
      script.src = "https://connect.facebook.net/en_US/sdk.js";
      script.async = true;
      script.crossOrigin = "anonymous";
      script.onerror = () => {
        sdk = null;
        reject(new Error("Meta's sign-in script could not load. If you use an ad blocker, pause it for this page and reload."));
      };
      document.body.appendChild(script);
    });
  }
  return sdk;
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-2.5">
      {items.map((text, i) => (
        <li key={text} className="flex gap-3 text-sm">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-semibold text-accent-dark">
            {i + 1}
          </span>
          <span className="pt-0.5">{text}</span>
        </li>
      ))}
    </ol>
  );
}

const WHERE = [
  { value: true, name: "Yes, in the WhatsApp Business app", detail: "Your chats and contacts stay on your phone." },
  { value: false, name: "No, it's new or not on WhatsApp", detail: "Meta checks it with an SMS or a phone call." },
];

const HAVE = [
  ["Your phone", ", with your business number in it"],
  ["Your Facebook login", ", the one for your business page. No page yet? Meta creates one."],
];

type Screen = "start" | "number" | "connect";

const HEAD: Record<Screen, { label: string; title: string; intro?: string; explain?: string }> = {
  start: {
    label: "",
    title: "Connect your WhatsApp number.",
    intro: "Guests message this number and your assistant replies, day and night. Have these ready:",
  },
  number: {
    label: "Your number",
    title: "Is this number on WhatsApp already?",
    explain:
      "If the number is in the WhatsApp Business app, the app must be version 2.24.17 or newer. Coming from the regular WhatsApp app? Installing WhatsApp Business moves your number and chats across. A new number gets a PIN that protects it. You get ten tries in three days, so check it before you continue.",
  },
  connect: {
    label: "Connect",
    title: "Connect with Facebook.",
    intro: "Meta's window opens. Your Facebook password stays with Meta. We never see it.",
  },
};

/** The pine half: the chat as a guest sees it. */
function Chat({ businessName }: { businessName: string }) {
  return (
    <figure aria-label="How guests see your WhatsApp chat" className="mx-auto max-w-[360px] select-none">
      <div className="overflow-hidden rounded-[14px] bg-white">
        <div className="flex items-center gap-2.5 bg-bg px-3.5 py-3">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white"
            aria-hidden="true"
          >
            {businessName.trim().charAt(0).toUpperCase() || "B"}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink">{businessName}</span>
            <span className="block text-xs text-muted">WhatsApp</span>
          </span>
        </div>
        <div className="space-y-2 p-3.5 text-[13px] text-ink">
          <p className="ml-auto w-fit max-w-[80%] rounded-xl bg-mint px-3.5 py-2.5">
            Hi, do you have space for two on Saturday?
          </p>
          <p className="w-fit max-w-[80%] rounded-xl border border-line px-3.5 py-2.5">
            Hi! Yes, we do. Shall I book it for you?
          </p>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-[13px] text-white/75">
        Guests see your business name at the top of the chat.
      </figcaption>
    </figure>
  );
}

/** The pine half of the last screen: what Meta's window asks for, in order. */
function MetaWindow({ onBusinessApp, businessName }: { onBusinessApp: boolean; businessName: string }) {
  return (
    <div className="mx-auto w-full max-w-[480px] rounded-[18px] bg-white p-6 [overflow-wrap:anywhere]">
      <h2 className="mb-4 font-display text-xl font-bold leading-tight">In Meta&apos;s window</h2>
      <Steps
        items={[
          "Log in to Facebook.",
          "Choose your business, or create one.",
          ...(onBusinessApp
            ? [
                "Choose your existing WhatsApp Business app account and enter your number. Meta shows you a code.",
                "On your phone, open Facebook's message in WhatsApp Business. Tap Connect, then Connect to the Business Platform, and choose whether to share your chat history.",
                "Back in Meta's window, enter the code and press Finish.",
              ]
            : [
                `Create your WhatsApp Business account. Use ${businessName} as the display name.`,
                "Add your number and enter the code Meta sends you.",
                "Press Finish. This page tells you when the number is live.",
              ]),
        ]}
      />
    </div>
  );
}

/**
 * The whole WhatsApp connection, in the setup wizard's two-half look: what to have
 * ready, where the number is now, then Meta's window.
 */
export function WhatsApp({
  token,
  creds,
  businessName,
  refresh,
  notice,
}: Pick<StepContext, "token" | "creds" | "businessName" | "refresh"> & {
  /** Something the page above could not do, such as reload after connecting. */
  notice?: string;
}) {
  const signup = creds.wa_signup || null;
  const [phone, setPhone] = useState<Phone | null>(null);
  const [reconnect, setReconnect] = useState(false);
  const [screen, setScreen] = useState<Screen>("start");
  // Which way the next screen slides in.
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const [onBusinessApp, setOnBusinessApp] = useState<boolean | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState<"" | "meta" | "saving">("");
  const [message, setMessage] = useState("");
  const [sdkReady, setSdkReady] = useState(false);
  const [manualToken, setManualToken] = useState("");
  const [manualPhoneId, setManualPhoneId] = useState("");
  /** Ids Meta's window reports on Finish, picked up before the login callback fires. */
  const reported = useRef<{ phone_number_id?: string; waba_id?: string }>({});
  const heading = useRef<HTMLHeadingElement>(null);

  const connected = creds.wa_status === "connected" && !reconnect;
  // Without Meta's sign-in there is nothing to ask about the number.
  const order: Screen[] = signup ? ["start", "number", "connect"] : ["start", "connect"];
  const at = order.indexOf(screen);

  useEffect(() => {
    if (!signup) return;
    let cancelled = false;
    loadSdk(signup.app_id)
      .then(() => {
        if (!cancelled) setSdkReady(true);
      })
      .catch((caught) => {
        if (!cancelled) setMessage((caught as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, [signup]);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!META_ORIGIN.test(event.origin)) return;
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (String(data.event || "").startsWith("FINISH")) {
          reported.current = { phone_number_id: data.data?.phone_number_id, waba_id: data.data?.waba_id };
        } else if (data.event === "ERROR" && data.data?.error_message) {
          setMessage(String(data.data.error_message));
        }
      } catch {
        // Not one of Meta's signup messages.
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [screen, connected]);

  function go(to: Screen) {
    setMessage("");
    setDir(order.indexOf(to) < at ? "back" : "forward");
    setScreen(to);
  }

  function next() {
    if (screen !== "number") return;
    if (onBusinessApp === null) return setMessage("Choose one to continue.");
    if (!onBusinessApp && !/^\d{6}$/.test(pin)) return setMessage("Choose a 6-digit PIN first.");
    go("connect");
  }

  async function connect(payload: Record<string, unknown>) {
    setBusy("saving");
    setMessage("");
    try {
      const data = await callWizard<{ phone: Phone }>("wa-connect", token, payload);
      setPhone(data.phone);
      setReconnect(false);
      await refresh();
    } catch (caught) {
      setMessage((caught as Error).message);
    } finally {
      setBusy("");
    }
  }

  function openMeta() {
    if (!signup || !window.FB || onBusinessApp === null) return;
    setMessage("");
    setBusy("meta");
    reported.current = {};
    window.FB.login(
      (response) => {
        const code = response?.authResponse?.code;
        if (!code) {
          setBusy("");
          setMessage("Meta's window closed before the number was connected. Nothing has changed. Try again whenever you're ready.");
          return;
        }
        void connect({ code, on_business_app: onBusinessApp, ...(onBusinessApp ? {} : { pin }), ...reported.current });
      },
      {
        config_id: signup.config_id,
        response_type: "code",
        override_default_response_type: true,
        extras: {
          setup: { business: { name: businessName }, phone: { displayName: businessName } },
          featureType: onBusinessApp ? "whatsapp_business_app_onboarding" : "",
          sessionInfoVersion: "3",
        },
      },
    );
  }

  const live = !phone?.status || phone.status === "CONNECTED";
  const head = connected
    ? {
        label: "",
        title: "WhatsApp is connected.",
        intro: `${
          phone?.display_phone_number
            ? `${phone.display_phone_number}${phone.verified_name ? `, shown to guests as ${phone.verified_name}` : ""}. `
            : ""
        }Guests who message this number get your assistant's reply.`,
        explain: undefined,
      }
    : screen === "connect" && !signup
      ? {
          label: "Connect",
          title: "Enter your WhatsApp details.",
          intro:
            "Connecting through Facebook isn't switched on for this page yet. Your BookingTours contact connects your number with you on the call. If they have sent you an access token, enter it below.",
          explain: undefined,
        }
      : HEAD[screen];
  const waiting = busy === "meta" ? "Finish in Meta's window" : busy === "saving" ? "Connecting your number" : "";
  const alert = message || notice;

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2.5 border-b border-line bg-white px-4 text-sm sm:px-8 lg:px-14">
        <Mark />
        <strong className="font-display text-[15px]">BookingTours</strong>
        <span className="hidden min-w-0 truncate text-muted sm:inline">Connecting WhatsApp for {businessName}</span>
      </header>

      <div className="grid flex-1 min-[900px]:grid-cols-2">
        <main className="flex min-w-0 flex-col justify-center px-4 py-8 sm:px-8 sm:py-10 lg:px-14 lg:py-14">
          <form
            key={connected ? "connected" : screen}
            data-dir={dir}
            className="step-in flex flex-col gap-6"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              next();
            }}
          >
            {!connected && at > 0 && (
              <div className="max-w-[520px] space-y-2 text-sm text-muted">
                <p>
                  <b className="font-semibold text-ink">{head.label}</b> · step {at} of {order.length - 1}
                </p>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-mint"
                  role="progressbar"
                  aria-label="WhatsApp setup progress"
                  aria-valuemin={0}
                  aria-valuemax={order.length - 1}
                  aria-valuenow={at}
                  aria-valuetext={`${head.label}, step ${at} of ${order.length - 1}`}
                >
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-500 motion-reduce:transition-none"
                    style={{ width: `${(at / (order.length - 1)) * 100}%` }}
                  />
                </div>
              </div>
            )}

            <h1
              ref={heading}
              tabIndex={-1}
              className="max-w-[16ch] font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.06] tracking-[-0.025em] outline-none"
            >
              {head.title}
            </h1>
            {head.intro && <p className="max-w-[46ch] text-[17px] leading-relaxed">{head.intro}</p>}
            {head.explain && (
              <ScreenHead step={{ id: screen, explain: head.explain }} mode="type" onMode={() => {}} onExplain={() => {}} />
            )}

            {connected ? (
              <>
                {!live && (
                  <p className="max-w-[46ch] text-sm text-warm">
                    WhatsApp still lists this number as {String(phone?.status).toLowerCase()}. Your BookingTours contact
                    will check it.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <button
                    type="button"
                    className="btn-small"
                    onClick={() => {
                      setReconnect(true);
                      setDir("forward");
                      setScreen(order[1]);
                    }}
                  >
                    Connect a different number
                  </button>
                  <span className="hint">Close this tab to go back to your dashboard.</span>
                </div>
              </>
            ) : screen === "start" ? (
              <>
                <ul className="max-w-xl divide-y divide-line">
                  {HAVE.map(([title, rest]) => (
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
                  <button type="button" className="btn-primary" onClick={() => go(order[1])}>
                    Start
                  </button>
                  <span className="hint">It takes about five minutes.</span>
                </div>
              </>
            ) : screen === "number" ? (
              <>
                <div className="max-w-[560px] space-y-2" role="radiogroup" aria-label="Where the number is now">
                  {WHERE.map((option) => (
                    <button
                      key={option.name}
                      type="button"
                      role="radio"
                      aria-checked={onBusinessApp === option.value}
                      onClick={() => {
                        setOnBusinessApp(option.value);
                        setMessage("");
                      }}
                      className="opt"
                    >
                      <span className="block text-[15px] font-semibold">{option.name}</span>
                      <span className="hint">{option.detail}</span>
                    </button>
                  ))}
                  <p className="hint pt-1">
                    On the regular WhatsApp app? Install the free WhatsApp Business app first, then choose Yes.
                  </p>
                </div>
                {onBusinessApp === false && (
                  <div className="fade-in max-w-[560px]">
                    <TextField
                      id="wa_pin"
                      label="Choose a 6-digit PIN"
                      hint="Write it down. If this number already has a two-step verification PIN in WhatsApp, enter that one."
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={6}
                      value={pin}
                      onChange={(e) => {
                        setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
                        setMessage("");
                      }}
                    />
                  </div>
                )}
              </>
            ) : null}

            {alert && (
              <p className="max-w-[560px] rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger" role="alert">
                {alert}
              </p>
            )}

            {!connected && at > 0 && (
              <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
                <button type="button" className="btn-ghost" onClick={() => go(order[at - 1])} disabled={Boolean(busy)}>
                  Back
                </button>
                {screen === "number" ? (
                  <button type="submit" className="btn-primary">
                    Continue
                  </button>
                ) : (
                  signup && (
                    <button type="button" className="btn-primary" onClick={openMeta} disabled={Boolean(busy) || !sdkReady}>
                      {waiting || (sdkReady ? "Connect with Facebook" : "Loading Meta sign-in")}
                    </button>
                  )
                )}
              </div>
            )}

            {!connected && screen === "connect" && (
              <details className="group max-w-[560px] rounded-xl border border-line" open={!signup}>
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm">
                  <span className="font-medium">Have an access token? Enter it by hand</span>
                  <span className="ml-3 text-muted transition group-open:rotate-180" aria-hidden="true">
                    ⌄
                  </span>
                </summary>
                <div className="space-y-5 border-t border-line p-4">
                  <Steps
                    items={[
                      `Share your WhatsApp account with BookingTours. In business.facebook.com open Settings, then Business settings. Under Users choose Partners, press Add and pick "Give a partner access to your assets". Enter partner business ID ${PARTNER_BUSINESS_ID} (it shows as CapeWeb), tick your WhatsApp account, switch on Full control and save.`,
                      "Tell your BookingTours contact. They create the access token for you and send it to you securely.",
                      'Find your Phone Number ID. In business.facebook.com open WhatsApp Manager, then Phone numbers, and click your number. Copy "Phone number ID". It is a long number, not your phone number.',
                      "Paste both below. We check them with Meta before saving.",
                    ]}
                  />
                  <TextArea
                    id="wa_token"
                    label="Access token"
                    rows={3}
                    autoComplete="off"
                    spellCheck={false}
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                  />
                  <TextField
                    id="wa_phone_id"
                    label="Phone Number ID"
                    hint="Digits only, for example 123456789012345."
                    inputMode="numeric"
                    autoComplete="off"
                    value={manualPhoneId}
                    onChange={(e) => setManualPhoneId(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-ghost"
                    disabled={Boolean(busy) || !manualToken.trim() || !manualPhoneId.trim()}
                    onClick={() => void connect({ wa_token: manualToken.trim(), wa_phone_id: manualPhoneId.trim() })}
                  >
                    {busy === "saving" ? "Checking with Meta" : "Save and check with Meta"}
                  </button>
                </div>
              </details>
            )}
          </form>
        </main>

        <aside className="min-w-0 bg-pine">
          <div className="sticky top-14 flex items-center justify-center px-4 py-8 sm:p-10 min-[900px]:min-h-[calc(100dvh-3.5rem)] lg:p-14">
            <div className="w-full min-w-0 max-w-[560px]">
              {!connected && screen === "connect" && signup && onBusinessApp !== null ? (
                <MetaWindow onBusinessApp={onBusinessApp} businessName={businessName} />
              ) : (
                <Chat businessName={businessName} />
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
