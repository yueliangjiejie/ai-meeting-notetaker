"use client";

// The contact page's form: posts to the site's own Worker (/api/_site/contact),
// which stores the message in the site's D1 database and answers whether it was
// stored. Validation lists every problem at once (P27); each error sits beside
// its own field. Every word comes from lib/ui-strings via the `strings` prop —
// this component never imports site config.

import { useState, type FormEvent } from "react";
import { format, type UiStrings } from "@/lib/ui-strings";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Errors = { email?: string; message?: string };
type Status = { kind: "ok" | "fail"; text: string };

export function ContactForm({ strings: s }: { strings: UiStrings }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const next: Errors = {};
    if (!email.trim()) next.email = s.contactErrEmail;
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = s.contactErrEmailFormat;
    if (message.trim().length < 10) next.message = s.contactErrMessage;
    setErrors(next);
    if (next.email || next.message) {
      setStatus(null);
      return;
    }
    setSending(true);
    try {
      const reply = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
          path: "/contact/",
        }),
      });
      const body = (await reply.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (reply.ok && body?.ok) {
        setStatus({ kind: "ok", text: format(s, "contactOk", { email: email.trim() }) });
        setMessage("");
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
    <form className="contact-form" data-shipsite-contact onSubmit={submit} noValidate>
      <div>
        <label className="label" htmlFor="contact-name">{s.contactName}</label>
        <input
          id="contact-name"
          className="field"
          type="text"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="contact-email">{s.contactEmail}</label>
        <input
          id="contact-email"
          className="field"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "contact-email-error" : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />
        {errors.email ? (
          <p className="error-line" id="contact-email-error">{errors.email}</p>
        ) : null}
      </div>
      <div>
        <label className="label" htmlFor="contact-message">{s.contactMessage}</label>
        <textarea
          id="contact-message"
          className="field"
          name="message"
          rows={6}
          required
          placeholder={s.contactMessagePlaceholder}
          value={message}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? "contact-message-error" : undefined}
          onChange={(event) => setMessage(event.target.value)}
        />
        {errors.message ? (
          <p className="error-line" id="contact-message-error">{errors.message}</p>
        ) : null}
      </div>
      <div>
        <button className="btn btn-primary" type="submit" data-busy={sending ? "true" : undefined} aria-busy={sending}>
          {sending ? s.contactSending : s.contactSubmit}
        </button>
        <p className={status?.kind === "ok" ? "hint form-status-ok" : "error-line"} data-shipsite-status role="status" aria-live="polite" style={status?.kind === "fail" ? undefined : { marginTop: "var(--sp-2)" }}>
          {status?.text ?? ""}
        </p>
      </div>
    </form>
  );
}
