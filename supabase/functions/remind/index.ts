// Level up reminders. Runs every 15 minutes (see supabase/cron.sql).
// For each subscribed device it checks your local time and that day's log, and only nudges when needed:
//   wake  - at your wake goal, if you haven't tapped "I'm up" or logged sleep
//   eve   - evening check-in, if eating / mood / clean streak aren't logged
//   risk  - late evening, if today doesn't count toward your streak yet
// The notification keys are created here on first run and kept in the private push_keys table.
import webpush from "npm:web-push@3.6.7";

const SB = Deno.env.get("SUPABASE_URL")!;
const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: SR, Authorization: `Bearer ${SR}`, "Content-Type": "application/json" };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

type Keys = { public: string; private: string };
async function keys(): Promise<Keys> {
  const k = await rest("push_keys?id=eq.1&select=public,private");
  if (k.length) return k[0];
  const v = webpush.generateVAPIDKeys();
  await rest("push_keys", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ id: 1, public: v.publicKey, private: v.privateKey }) });
  return (await rest("push_keys?id=eq.1&select=public,private"))[0];
}

function local(tz: string) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(new Date());
  } catch { return local("America/New_York"); }
  const p: Record<string, string> = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, weekend: p.weekday === "Sat" || p.weekday === "Sun" };
}
const toMin = (t: string) => { const [h, m] = String(t || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
const DEF = { wake: { on: true, t: "09:00" }, eve: { on: true, t: "20:00" }, risk: { on: true, t: "22:00" } };
const TRK = ["sleep", "eat", "mood", "clean"];

// deno-lint-ignore no-explicit-any
function habitsOf(cfg: any) {
  // deno-lint-ignore no-explicit-any
  let hs: any[] = cfg?.habits || [];
  if ((cfg?.v || 1) < 2) hs = [...hs, ...TRK.filter((id) => !hs.some((h) => h.id === id)).map((id) => ({ id, sched: "daily" }))];
  return hs;
}

// deno-lint-ignore no-explicit-any
// Same rule as the app: photo day every 14 days, or after a new weight milestone.
// deno-lint-ignore no-explicit-any
function photoDue(ph: any, date: string) {
  if (!ph) return false;
  if (ph.snooze && date < ph.snooze) return false;
  if (ph.milestone) return true;
  const last = (ph.sessions || []).map((x: { date: string }) => x.date).sort().pop();
  if (!last) return false; // Day 1 is shown in the app, no push for it
  return (Date.parse(date) - Date.parse(last)) / 864e5 >= 14;
}

// Same rules as the app. "sick" = marked sick that day; "ease" = first day back.
// deno-lint-ignore no-explicit-any
function sickState(doc: any, date: string) {
  // deno-lint-ignore no-explicit-any
  const eps: any[] = doc?.eps || [];
  if (eps.some((e) => e.from <= date && (!e.to || e.to >= date))) return "sick";
  const y = new Date(Date.parse(date) - 864e5).toISOString().slice(0, 10);
  return eps.some((e) => e.to === y) ? "ease" : "";
}

// deno-lint-ignore no-explicit-any
function decide(type: string, day: any, cfg: any, weekend: boolean, photo = false, sick = "") {
  const done = day?.done || {};
  // Sick: one gentle check-in at the evening time, nothing else.
  if (sick === "sick") return type === "eve" ? { title: "Quick check-in", body: "Take a few sips of something. Feeling any better? Tap to update.", url: "#today" } : null;
  const hs = habitsOf(cfg);
  if (type === "wake") {
    const up = day?.wake || day?.sleep;
    if (up && !photo) return null;
    if (photo) return { title: "It's photo day", body: up ? "3 quick progress photos today. +30 XP." : "Tap \"I'm up\", then 3 quick progress photos. +30 XP.", url: up ? "#body" : "#today" };
    return { title: "Good morning", body: "Tap \"I'm up\" and log your sleep. An early win sets up the day.", url: "#today" };
  }
  if (type === "eve") {
    const need = ["eat", "mood", "clean"].filter((id) => hs.some((h) => h.id === id) && !done[id]);
    if (!need.length) return null;
    return { title: "Evening check-in", body: `${need.length} quick tap${need.length > 1 ? "s" : ""} left. Every answer earns XP, even on a rough day.`, url: "#today" };
  }
  if (type === "risk") {
    const req = hs.filter((h) => h.sched === "daily" || (h.sched === "weekdays" && !weekend));
    const got = req.filter((h) => done[h.id]).length, need = Math.ceil(req.length * (sick === "ease" ? 0.3 : 0.6)) - got;
    if (!req.length || need <= 0) return null;
    return { title: "Keep your streak alive", body: `${need} more check-off${need > 1 ? "s" : ""} tonight keeps your streak going.`, url: "#today" };
  }
  return null;
}

// deno-lint-ignore no-explicit-any
// deno-lint-ignore no-explicit-any
async function sendResult(sub: any, payload: unknown, k: Keys) {
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { vapidDetails: { subject: "https://midzayai.github.io/levelup/", publicKey: k.public, privateKey: k.private }, TTL: 3600 },
    );
    return { ok: true, status: 201, msg: "" };
  // deno-lint-ignore no-explicit-any
  } catch (e: any) {
    if (e?.statusCode === 404 || e?.statusCode === 410) await rest(`push_subs?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, { method: "DELETE" });
    return { ok: false, status: e?.statusCode || 0, msg: String(e?.body || e?.message || e).slice(0, 200) };
  }
}

async function send(sub: any, payload: unknown, k: Keys) {
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { vapidDetails: { subject: "https://midzayai.github.io/levelup/", publicKey: k.public, privateKey: k.private }, TTL: 3600 },
    );
    return true;
    // deno-lint-ignore no-explicit-any
  } catch (e: any) {
    if (e?.statusCode === 404 || e?.statusCode === 410) await rest(`push_subs?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, { method: "DELETE" });
    else console.error("push failed", e?.statusCode, e?.body || e?.message);
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const k = await keys();
    if (new URL(req.url).searchParams.has("key")) return json({ publicKey: k.public });
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};

    // Test button in Settings: send to the signed-in person's devices only.
    if (body.test) {
      const tok = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
      const ur = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: SR, Authorization: `Bearer ${tok}` } });
      if (!ur.ok) return json({ error: "Sign in first." }, 401);
      const user = await ur.json();
      const subs = await rest(`push_subs?user_id=eq.${user.id}&select=*`);
      let sent = 0;
      const results = [];
      for (const s of subs) {
        const r = await sendResult(s, { title: "Level up", body: "Reminders are on. You'll only get a nudge when you need one.", url: "#today" }, k);
        results.push({ endpoint: s.endpoint, ...r }); if (r.ok) sent++;
      }
      return json({ sent, devices: subs.length, results });
    }

    // Scheduled run.
    const subs = await rest("push_subs?select=*");
    // deno-lint-ignore no-explicit-any
    const cfgs: Record<string, any> = {}, days: Record<string, any> = {};
    let sent = 0;
    for (const s of subs) {
      if (!(s.user_id in cfgs)) cfgs[s.user_id] = (await rest(`docs?user_id=eq.${s.user_id}&path=eq.config/main&select=data`))[0]?.data || null;
      const cfg = cfgs[s.user_id], prefs = { ...DEF, ...(cfg?.remind || {}) }, L = local(s.tz), last = { ...(s.last || {}) };
      let changed = false;
      for (const type of ["wake", "eve", "risk"] as const) {
        const p = prefs[type];
        if (!p?.on || last[type] === L.date) continue;
        const t = toMin(type === "wake" ? (cfg?.wake?.goal || p.t) : p.t);
        if (L.min < t || L.min > t + 120) continue;
        const dk = `${s.user_id}/${L.date}`;
        if (!(dk in days)) days[dk] = (await rest(`docs?user_id=eq.${s.user_id}&path=eq.days/${L.date}&select=data`))[0]?.data || null;
        let photo = false;
        if (type === "wake") {
          const pk = `${s.user_id}/photos`;
          if (!(pk in days)) days[pk] = (await rest(`docs?user_id=eq.${s.user_id}&path=eq.photos/main&select=data`))[0]?.data || null;
          photo = photoDue(days[pk], L.date);
        }
        const sk = `${s.user_id}/sick`;
        if (!(sk in days)) days[sk] = (await rest(`docs?user_id=eq.${s.user_id}&path=eq.sick/main&deleted=eq.false&select=data`))[0]?.data || null;
        const msg = decide(type, days[dk], cfg, L.weekend, photo, sickState(days[sk], L.date));
        last[type] = L.date; changed = true;
        if (msg && await send(s, msg, k)) sent++;
      }
      if (changed) await rest(`push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "PATCH", body: JSON.stringify({ last }) });
    }
    return json({ ok: true, devices: subs.length, sent });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
