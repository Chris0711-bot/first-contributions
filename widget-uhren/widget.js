// Zwei Uhren: Deutschland und Riad. Die Uhrzeiten laufen live, Datum, Sonne und Marken folgen timeline().
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const GROUND = { light: "#FFFFFF", dark: "#15171C" }, INK = { light: "#16181D", dark: "#F1F3F5" }, GRAY = { light: "#16181DB3", dark: "#F1F3F5B3" };
const GREEN = { light: "#0B7A4B", dark: "#3FCB8B" }, TRACK = { light: "#16181D2E", dark: "#F1F3F533" };
const HOUR = 3600000, DAY = 86400000;

// Sommerzeit in Deutschland: letzter Sonntag im Maerz bis letzter Sonntag im Oktober, je 1:00 UTC. Riad: immer UTC+3.
const lastSunday = (year, month) => { const d = new Date(Date.UTC(year, month + 1, 0, 1)); return d.getTime() - d.getUTCDay() * DAY; };
const changes = now => { const y = new Date(now).getUTCFullYear(); return [lastSunday(y, 2), lastSunday(y, 9), lastSunday(y + 1, 2)]; };
const isSummer = now => { const [a, b] = changes(now); return now >= a && now < b; };
const DE = { name: "Deutschland", zone: "Europe/Berlin", lat: 51.2, lon: 10.4, off: now => (isSummer(now) ? 2 : 1) };
const SA = { name: "Riad", zone: "Asia/Riyadh", lat: 24.71, lon: 46.68, off: () => 3 };
const ahead = now => SA.off(now) - DE.off(now);
const hours = n => n + (n === 1 ? " Stunde" : " Stunden");

const FORMATS = {};
const say = (ms, key, options, locale = "de-DE") => (FORMATS[locale + key] ??= new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" })).format(new Date(ms));
const local = (p, now) => now + p.off(now) * HOUR;   // Ortszeit, als waere sie UTC
const dateOf = (p, now) => say(local(p, now), "date", { weekday: "short", day: "numeric", month: "short" });
const clock = (ctx, ms) => (ctx.units.hours === 12 ? say(ms, "12", { hour: "numeric", minute: "2-digit", hour12: true }, "en-US") : say(ms, "24", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }));

// Sonnenaufgang und -untergang in Stunden der Ortszeit (auf wenige Minuten genau).
const sunOf = (p, now) => {
  const l = local(p, now), n = Math.floor((l - Date.UTC(new Date(l).getUTCFullYear(), 0, 1)) / DAY) + 1, r = Math.PI / 180, B = 2 * Math.PI * (n - 81) / 364;
  const tilt = -23.44 * r * Math.cos(2 * Math.PI * (n + 10) / 365), eq = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const noon = 12 - p.lon / 15 - eq / 60 + p.off(now), half = Math.acos((Math.sin(-0.833 * r) - Math.sin(p.lat * r) * Math.sin(tilt)) / (Math.cos(p.lat * r) * Math.cos(tilt))) / r / 15;
  const at = (l % DAY) / HOUR;
  return { rise: noon - half, set: noon + half, at, day: at >= noon - half && at < noon + half };
};

const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const soft = (s, font = 15, o = {}) => t(s, font, "regular", { color: GRAY, ...o });
const live = (ctx, p, font, o = {}) => t(clock(ctx, local(p, ctx.now)), font, "bold", { liveClock: p.zone, minScale: 0.7, accentable: true, ...o });
const sky = (p, now, font = 17) => { const day = sunOf(p, now).day; return Icon(day ? "sun" : "moon", { font, style: "fill", color: GREEN, label: day ? "Tag" : "Nacht" }); };

// Ein Ort: Name mit Sonne oder Mond, Uhrzeit, Datum.
const place = (ctx, p, small) => VStack({ align: "leading", spacing: small ? 0 : 4, ...LEFT },
  HStack({ spacing: 6, height: 20 }, soft(p.name, small ? 13 : 15), sky(p, ctx.now), p === SA ? t("+" + ahead(ctx.now) + " Std.", small ? 13 : 15, "semibold", { fixedSize: true }) : null),
  live(ctx, p, small || ctx.units.hours === 12 ? 28 : 34, LEFT),
  small ? null : soft(dateOf(p, ctx.now)));
const pair = ctx => HStack({ spacing: 16, height: 91 }, place(ctx, DE), Rectangle({ fill: TRACK, width: 1, maxHeight: "infinity" }), place(ctx, SA));

// Tageslicht auf 24 Stunden Ortszeit, die Marke steht auf jetzt.
const bar = (ctx, p, w, h = 10) => {
  const s = sunOf(p, ctx.now), x = n => n / 24 * w;
  return ZStack({ align: "leading", width: w, height: h + 8, label: "Tageslicht in " + p.name },
    Capsule({ fill: TRACK, width: w, height: h }),
    Capsule({ fill: GREEN, width: x(s.set - s.rise), height: h, offset: { x: x(s.rise) } }),
    Capsule({ fill: INK, width: 4, height: h + 8, offset: { x: Math.min(w - 4, Math.max(0, x(s.at) - 2)) } }));
};
const lane = (ctx, p, w) => {
  const s = sunOf(p, ctx.now), hm = h => clock(ctx, Math.round(h * 60) * 60000);
  return VStack({ align: "leading", spacing: 6 },
    HStack({ spacing: 8, width: w }, t(p.name, 15, "semibold", LEFT), soft(hm(s.rise) + " – " + hm(s.set), 15, { fixedSize: true })),
    bar(ctx, p, w));
};
const daylight = (ctx, w) => VStack({ align: "leading", spacing: 10, width: w },
  t("Tageslicht", 17, "semibold"), lane(ctx, DE, w), lane(ctx, SA, w),
  HStack({ spacing: 0, width: w }, [0, 6, 12, 18, 24].map((h, i) => [i ? Spacer({ minLength: 0 }) : null, soft(h, 13)])));
const change = now => { const at = changes(now).find(c => c > now); return soft("Ab " + say(at, "change", { day: "numeric", month: "long" }) + ": " + hours(ahead(at + HOUR)) + " Unterschied", 15, LEFT); };
const main = (ctx, w) => VStack({ align: "leading", spacing: 0, width: w, height: 318 },
  pair(ctx), Spacer({ minLength: 8 }), daylight(ctx, w), Spacer({ minLength: 8 }), change(ctx.now));

// Umrechnung: volle Stunden in Deutschland und was es dann in Riad ist.
const table = (ctx, list, rowH, w) => {
  const row = (a, b, h, head) => HStack({ spacing: 16, height: h, width: w }, (head ? t(a, 15, "semibold", LEFT) : soft(a, 15, LEFT)), t(b, 15, "semibold", LEFT));
  return VStack({ spacing: 0 }, row(DE.name, SA.name, 24, true), list.map(h => row(clock(ctx, h * HOUR), clock(ctx, (h + ahead(ctx.now)) * HOUR), rowH)));
};

widget = {
  layout: 2,
  initialState: {},
  refreshMinutes: 240,
  timeline(ctx) { const step = HOUR / 2, next = Math.floor(ctx.now / step + 1) * step; return Array.from({ length: 17 }, (_, i) => ({ at: next + i * step, state: {} })); },
  render(ctx) {
    const f = ctx.family, W = ctx.width - 40, root = { containerBackground: { linear: [GROUND, GROUND] }, tint: GREEN, color: INK, design: "rounded", padding: 4, spacing: 0, align: "leading", ...FULL };
    if (f === "small") return VStack(root, place(ctx, DE, true), Spacer({ minLength: 4 }), place(ctx, SA, true));
    if (f === "medium") return VStack(root, pair(ctx), Spacer({ minLength: 4 }), HStack({ spacing: 33 }, [DE, SA].map(p => bar(ctx, p, (W - 33) / 2, 16))));
    if (f === "large") return VStack(root, main(ctx, W));
    if (f === "extraWide") { const w = (W - 32) / 2; return HStack({ ...root, align: "top", spacing: 32 }, main(ctx, w), table(ctx, [6, 8, 10, 12, 14, 16, 18, 20], 36, w)); }
    return VStack(root, main(ctx, W), Spacer({ minLength: 12 }), table(ctx, [8, 11, 14, 17, 20], 32, W));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => VStack({ spacing: 0 }, Text("Riad", { font: 13 }), Text(clock(ctx, local(SA, ctx.now)), { liveClock: SA.zone, font: 17, weight: "semibold", lineLimit: 1, minScale: 0.6 })),
    rectangular: ctx => VStack({ align: "leading", spacing: 4, ...LEFT }, [DE, SA].map(p => HStack({ spacing: 6, ...LEFT },
      Text(p.name, { font: 15, lineLimit: 1, fixedSize: true }), Text(clock(ctx, local(p, ctx.now)), { liveClock: p.zone, font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 })))),
    inline: ctx => Text("Riad: " + hours(ahead(ctx.now)) + " voraus"),
  },
};
