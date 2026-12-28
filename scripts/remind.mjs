// Ithaca reminders, run by .github/workflows/remind.yml every 15 minutes.
// Habits with "Remind me" ping at their reminder time (their own time, or 9 AM, if not changed) on the days
// they're due, unless done today. Tasks ping at their reminder time (9 AM if not changed) on their due date. Times use the phone's saved time zone.
// The service account comes from the FIREBASE_SERVICE_ACCOUNT repository secret; nothing secret is in this file.
// This repo is public, so the log prints counts only, never anyone's tasks.
import admin from "firebase-admin";

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) { console.log("No FIREBASE_SERVICE_ACCOUNT secret yet, so nothing was sent."); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
const db = admin.firestore(), fcm = admin.messaging();

const MORNING = 9 * 60;   // 9 AM
const WINDOW = 60;        // still send up to an hour late, since scheduled runs can start late
const LINK = "https://rainboots11.github.io/ithaca/";

export function localNow(tz, now = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
  const p = Object.fromEntries(f.formatToParts(now).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, mins: +p.hour * 60 + +p.minute, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
const toMin = s => { const m = /^(\d\d):(\d\d)/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; };
const daysOf = t => { const w = t.wday, a = Array.isArray(w) ? w : (w === undefined || w === null || w === "") ? [] : [w]; return [...new Set(a.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < 7))]; };

// Minute of the day this item's reminder is due today, or null if it has none today.
export function dueAt(t, L) {
  if (!t || !t.remind || t.archived) return null;
  if (t.repeat) {
    if (t.lastDate === L.date) return null;
    if (t.repeat === "weekly") { const ds = daysOf(t); if (ds.length ? !ds.includes(L.dow) : L.dow !== 1) return null; }
    return toMin(t.remindAt) ?? toMin(t.time) ?? MORNING;
  }
  if (t.done || t.due !== L.date) return null;
  return toMin(t.remindAt) ?? MORNING;
}

async function main() {
  const tokens = await db.collectionGroup("push").get();
  const byUser = new Map();
  tokens.forEach(d => { const u = d.ref.parent.parent; if (!u || u.parent.id !== "users" || !d.data().token) return; if (!byUser.has(u.id)) byUser.set(u.id, []); byUser.get(u.id).push({ ref: d.ref, ...d.data() }); });
  let sentCount = 0, dropped = 0;
  for (const [uid, toks] of byUser) {
    const L = localNow(toks[0].tz || "America/Los_Angeles");
    const sentRef = db.doc(`users/${uid}/push_state/sent`);
    const sent = (await sentRef.get()).data()?.sent || {};
    const items = await db.collection(`users/${uid}/tasks`).get();
    const due = [];
    items.forEach(d => { const t = d.data(), m = dueAt(t, L); if (m !== null && L.mins >= m && L.mins < m + WINDOW && sent[d.id] !== L.date) due.push({ id: d.id, t }); });
    if (!due.length) continue;
    for (const { id, t } of due) {
      for (const tk of toks) {
        try {
          await fcm.send({ token: tk.token, notification: { title: t.repeat ? "Habit reminder" : "Task due today", body: String(t.title || "").slice(0, 120) }, webpush: { fcmOptions: { link: LINK }, notification: { icon: LINK + "icon-192.png" } } });
          sentCount++;
        } catch (e) {
          const c = e?.errorInfo?.code || e?.code || "";
          if (/not-registered|invalid-registration-token|invalid-argument/.test(c)) { await tk.ref.delete().catch(() => {}); dropped++; } else console.log("send failed:", c);
        }
      }
      sent[id] = L.date;
    }
    await sentRef.set({ sent: Object.fromEntries(Object.entries(sent).filter(([, v]) => v === L.date)) });
  }
  console.log(`Reminders sent: ${sentCount}. Old phone addresses removed: ${dropped}.`);
}
if (process.env.ITHACA_TEST !== "1") await main();
