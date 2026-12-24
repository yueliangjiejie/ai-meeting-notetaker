// backend/events.mjs — POST /api/_site/events: the measurement kit's browser
// endpoint. The site runs in aggregate mode, so the endpoint stores the event
// without any identifier: sid is dropped even when a caller sends one, and
// props keep short scalar values only (attempt ids and checkout references
// are stripped). Names that only the Worker itself may record
// (checkout_started, purchase, refunds, paid tasks) are refused with 400 and
// stored nowhere.

const NAME_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;
const WORKER_ONLY_NAMES = new Set(["checkout_started", "checkout_completed", "purchase", "refund", "paid_task"]);

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function hexId(prefix) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

function cleanProps(props) {
  if (!props || typeof props !== "object" || Array.isArray(props)) return {};
  const clean = {};
  let size = 0;
  for (const [key, value] of Object.entries(props)) {
    if (!/^[a-z0-9_.]{1,40}$/i.test(key)) continue;
    if (/attempt|checkout|sid|session|token|email|user/i.test(key)) continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      const text = String(value).slice(0, 120);
      size += key.length + text.length;
      if (size > 1600) break;
      clean[key] = value;
    }
  }
  return clean;
}

export async function handleEventPost(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_body" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name : "";
  if (!NAME_PATTERN.test(name)) return json({ ok: false, error: "invalid_name" }, 400);
  if (WORKER_ONLY_NAMES.has(name)) return json({ ok: false, error: "forbidden_name" }, 400);
  const db = env.DB;
  if (!db) return json({ ok: false, error: "storage_unavailable" }, 503);
  const id = hexId("evt");
  const occurredAt = new Date().toISOString();
  const path = typeof body?.path === "string" ? body.path.slice(0, 200) : "";
  const props = JSON.stringify(cleanProps(body?.props));
  try {
    await db
      .prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
      // Aggregate mode: no session identifier is ever stored, whatever was sent.
      .bind(id, name, path, props, occurredAt, "")
      .run();
  } catch (error) {
    console.warn("event-store-failed:", error?.message ?? error);
    return json({ ok: false, error: "storage_unavailable" }, 503);
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
