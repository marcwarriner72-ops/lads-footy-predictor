export type PushResult =
  | { status: "registered"; token: string }
  | { status: "not-configured" | "unsupported" | "open-in-new-tab" | "home-screen-required" | "denied" | "registration-failed" };

// Call from a click handler.
export async function enablePush(): Promise<PushResult> {
  // Check browser restrictions before Firebase or any permission request.
  if (window.top !== window.self) return { status: "open-in-new-tab" };
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (isIOS && !standalone) return { status: "home-screen-required" };
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    return { status: "unsupported" };
  }
  if (Notification.permission === "denied") return { status: "denied" };
  const appId = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID"] as string | undefined;
  const vapidKey = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY"] as string | undefined;
  const config = {
    apiKey: (import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY"] as string) ?? "",
    projectId: (import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID"] as string) ?? "",
    appId: appId ?? "",
    messagingSenderId: appId?.split(":")[1] ?? "",
  };
  if (!config.apiKey || !config.projectId || !appId || !vapidKey || !config.messagingSenderId) {
    return { status: "not-configured" };
  }
  // Keep this in the original tap gesture (especially important on iOS).
  const permission =
    Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return { status: "denied" };

  const { isSupported, getMessaging, getToken } = await import("firebase/messaging");
  if (!(await isSupported())) return { status: "unsupported" };
  const { initializeApp, getApps } = await import("firebase/app");
  const app = getApps()[0] ?? initializeApp(config);
  const reg = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?${new URLSearchParams(config).toString()}`,
  );
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: reg });
  return token ? { status: "registered", token } : { status: "registration-failed" };
}

export function pushErrorMessage(error: unknown): string {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (/permission-blocked|permission-default/.test(code)) return pushMessages.denied;
  if (/unsupported-browser|indexed-db-unsupported/.test(code)) return pushMessages.unsupported;
  if (/invalid-vapid-key|invalid-api-key|project-not-found/.test(code)) return pushMessages["not-configured"];
  return pushMessages["registration-failed"];
}

export const pushMessages: Record<Exclude<PushResult["status"], "registered">, string> = {
  "not-configured": "Reminders aren't set up yet — ask the admin.",
  unsupported:
    "This browser can't receive alerts. On iPhone, add the app to your Home Screen first.",
  "open-in-new-tab": "Open the app in its own tab to switch on reminders.",
  "home-screen-required": "On iPhone, open this site in Safari, tap Share → Add to Home Screen, then open that icon to enable Match reminders.",
  denied: "Alerts are blocked — allow notifications in your browser's site settings.",
  "registration-failed": "This device couldn't register for Match reminders. Check your connection and try again in Safari or Chrome; on iPhone, use the Home Screen app.",
};
