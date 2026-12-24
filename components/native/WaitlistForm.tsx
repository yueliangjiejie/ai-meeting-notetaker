"use client";

// The pricing page's waitlist form. Pro is planned, not live (no checkout
// anywhere while publicSalesAllowed is false) — "leave your email and you will
// hear first" is a promise, so the address is stored through the same Worker
// endpoint as the contact form, and the status line says it was stored.

import { useState, type FormEvent } from "react";
import { format, type UiStrings } from "@/lib/ui-strings";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function WaitlistForm({
  strings: s,
  inputId = "waitlist-email",
}: {
  strings: UiStrings;
  /** Each paid card carries its own form; give each a distinct id. */
  inputId?: string;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "fail"; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError(s.contactErrEmailFormat);
      setStatus(null);
      return;
    }
    setError(null);
    setSending(true);
    try {
      const reply = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "",
          email: email.trim(),
          topic: "waitlist",
          message: "Waitlist: please tell me when Pro opens.",
          path: "/pricing/",
        }),
      });
      const body = (await reply.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (reply.ok && body?.ok) {
        setStatus({ kind: "ok", text: format(s, "waitlistOk", { email: email.trim() }) });
        setEmail("");
      } else {
        setStatus({ kind: "fail", text: format(s, "contactFail", { detail: body?.error ?? `HTTP ${reply.status}` }) });
      }
    } catch {
      setStatus({ kind: "fail", text: format(s, "contactFail", { detail: "network" }) });
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="waitlist-form" data-shipsite-waitlist onSubmit={submit} noValidate>
      <div className="waitlist-row">
        <label className="label" htmlFor={inputId}>{s.contactEmail}</label>
        <div className="waitlist-controls">
          <input
            id={inputId}
            className="field"
            type="email"
            name="email"
            autoComplete="email"
            required
            placeholder="you@work.com"
            value={email}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${inputId}-error` : `${inputId}-status`}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button className="btn btn-primary" type="submit" data-busy={sending ? "true" : undefined} aria-busy={sending}>
            {sending ? s.contactSending : s.waitlistButton}
          </button>
        </div>
        {error ? (
          <p className="error-line" id={`${inputId}-error`}>{error}</p>
        ) : null}
        <p className={status?.kind === "ok" ? "hint form-status-ok" : "error-line"} id={`${inputId}-status`} data-shipsite-status role="status" aria-live="polite">
          {status?.text ?? ""}
        </p>
      </div>
    </form>
  );
}
