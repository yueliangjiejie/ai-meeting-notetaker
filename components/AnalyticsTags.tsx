"use client";

// The owner's analytics tags from lib/site-config.json (analyticsTags),
// loaded on the production build only. Renders nothing: the effect appends
// each configured tag's script to document.head after hydration. Every
// address here is one of the vendor bootstraps the CSP manifest
// (scripts/csp-script-hosts.mjs) already allows, plus the owner-configured
// Plausible src read from the config — never a hard-coded one.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type AnalyticsTagsConfig = NonNullable<typeof siteConfig.analyticsTags>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

const isProductionBuild = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

/** One script element, skipped when the same src is already in the head
 *  (hydration double-run, StrictMode) so working tags are never duplicated. */
function appendScript(src: string, attributes: Record<string, string> = {}) {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attributes)) {
    script.setAttribute(name, value);
  }
  document.head.appendChild(script);
}

export default function AnalyticsTags() {
  useEffect(() => {
    if (!isProductionBuild) return;
    const tags = siteConfig.analyticsTags as AnalyticsTagsConfig | undefined;
    if (!tags) return;

    // Google Analytics 4
    if (tags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function (...args: unknown[]) {
        window.dataLayer?.push(args);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Google Tag Manager
    if (tags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Microsoft Clarity
    if (tags.clarity) {
      window.clarity =
        window.clarity ||
        function (...args: unknown[]) {
          const fn = window.clarity as unknown as { q?: unknown[] };
          fn.q = fn.q || [];
          fn.q.push(args);
        };
      appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Cloudflare Web Analytics
    if (tags.cloudflare) {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible (the src is the config's, never written here)
    const plausible = tags.plausible;
    if (plausible?.src) {
      try {
        if (new URL(plausible.src).protocol === "https:") {
          appendScript(plausible.src, plausible.domain ? { "data-domain": plausible.domain } : {});
        }
      } catch {
        // An invalid address is skipped, not loaded.
      }
    }
  }, []);

  return null;
}
