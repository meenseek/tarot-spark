type GtagArguments =
  | [command: "js", startedAt: Date]
  | [command: "set", settings: Record<string, string>]
  | [
      command: "config",
      targetId: string,
      config?: Record<string, string | boolean>,
    ]
  | [
      command: "consent",
      action: "update",
      settings: Partial<
        Record<
          | "ad_personalization"
          | "ad_storage"
          | "ad_user_data"
          | "analytics_storage",
          "denied" | "granted"
        >
      >,
    ]
  | [
      command: "event",
      eventName: string,
      eventParams?: Record<string, string | number | boolean>,
    ];

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: GtagArguments) => void;
  }
}

export function sendGoogleTag(...args: GtagArguments) {
  window.dataLayer ??= [];
  window.gtag ??= function () {
    // The Google tag consumes Arguments entries rather than arrays.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
  window.gtag(...args);
}
