// backend/contact.mjs — POST /api/_site/contact: store a contact message in
// the site's own D1 database (table shipsite_contact_messages). The form on
// /contact/ posts here and its status line states whether the message was
// stored. A visitor opening the address with GET is redirected to the form.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function clipped(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function hexId(prefix) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

export async function handleContact(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_body" }, 400);
  }
  const payload = {
    name: clipped(body?.name, 200),
    email: clipped(body?.email, 200),
    topic: clipped(body?.topic, 80),
    message: clipped(body?.message, 5000),
  };
  if (!payload.email && !payload.message) return json({ ok: false, error: "missing_fields" }, 400);
  if (!payload.email) return json({ ok: false, error: "missing_email" }, 400);
  if (!payload.message) return json({ ok: false, error: "missing_message" }, 400);
  if (!EMAIL_PATTERN.test(payload.email)) return json({ ok: false, error: "invalid_email" }, 400);
  const db = env.DB;
  if (!db) return json({ ok: false, error: "storage_unavailable" }, 503);
  const id = hexId("msg");
  const createdAt = new Date().toISOString();
  try {
    await db
      .prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)")
      .bind(id, clipped(body?.path, 200), JSON.stringify(payload), createdAt)
      .run();
  } catch (error) {
    console.warn("contact-store-failed:", error?.message ?? error);
    return json({ ok: false, error: "storage_unavailable" }, 503);
  }
  return json({ ok: true, id, created_at: createdAt }, 200);
}
