// AIO kauft – gemeinsamer Einkaufszettel mit Live-Abgleich
"use strict";

const VERSION = "1.0.5";
const LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const API = LOCAL ? `http://${location.hostname}:8787` : "https://aio-kauft.alfred-oder.workers.dev";
const APP_URL = location.origin + location.pathname;
const H2 = 2 * 3600 * 1000;

const PERSON_COLORS = ["#f9a73b", "#00b5a6", "#4fd08a", "#5b9cf0", "#f0647a", "#b38cf0", "#f5d547", "#f08cc8"];
const LIST_COLORS = [
  ["#f9a73b", "Orange"], ["#00b5a6", "Türkis"], ["#4fd08a", "Grün"], ["#5b9cf0", "Blau"], ["#f0647a", "Rot"], ["#a9aebb", "Grau"],
];
const LIST_ICONS = "🛒 🥦 🥖 🥩 🧀 🍺 🍷 🧻 💊 🔨 🌱 🐾 👶 🎁 🥳 🎄 🏡 🍝 ☕ 🍰 🧴 👕 ✏️ 🏕️".split(" ");
const UNITS = ["", "Stk", "g", "kg", "ml", "l", "Pkg", "Fl", "Dose", "Bund", "Kasten", "Becher", "Glas"];

const SPRUECHE = {
  gruss: ["Servus", "Grüß di", "Habedere", "Griaß Gott", "Servus beinand"],
  fertig: ["Bassd!", "Sauber!", "Passt scho!", "Des hamma!", "Guad gmacht!"],
  leer: ["Bassd – nix zum Kaufen! 🎉", "Alles dahoam – nix zum Kaufen! 🎉", "Sauber, die Liste is leer! 🎉", "Nix mehr zum Holen – passt scho! 🎉"],
  hoppala: ["Hoppala", "Ups", "Obacht"],
};
const zufall = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------- Speicher ----------
const ls = {
  get(k, d) { try { const v = localStorage.getItem("aio." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("aio." + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { localStorage.removeItem("aio." + k); },
};
const emptyState = () => ({ meta: {}, devs: {}, lists: {}, items: {}, cats: {}, freq: {}, shop: {} });

let ME = ls.get("me", null);          // { hid, dev, tok, create? }
let S = ls.get("state", emptyState()); // gemeinsamer Zustand
let pending = ls.get("pending", []);   // noch nicht bestätigte Änderungen
let L = Object.assign({ fs: "gross", sound: true, vib: true, cur: null, intro: false, doneOpen: false, shops: [] }, ls.get("local", {}));
// Läden für die Angebotssuche (id = Schreibweise in der kaufDA-Adresse)
const SHOPS = [["Edeka", "Edeka"], ["REWE", "REWE"], ["Lidl", "Lidl"], ["Aldi-Sued", "Aldi Süd"], ["Aldi-Nord", "Aldi Nord"], ["Penny-Markt", "Penny"], ["Netto-Marken-Discount", "Netto Marken-Discount"], ["Netto-Supermarkt", "Netto (gelb)"], ["Kaufland", "Kaufland"]];
const shopName = (id) => (SHOPS.find((x) => x[0] === id) || [id, id])[1];
const saveState = () => ls.set("state", S);
const savePending = () => ls.set("pending", pending);
const saveLocal = () => ls.set("local", L);

const uid = () => {
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => normWort(s);

// ---------- Änderungen (Ops) ----------
function applyOp(op) {
  if (op.t === "put") {
    if (!S[op.c]) S[op.c] = {};
    const rec = (S[op.c][op.id] = Object.assign({}, S[op.c][op.id] || {}, op.f));
    if (op.f.del === true && !rec.delAt) rec.delAt = Date.now();
  } else if (op.t === "bump") {
    const r = S.freq[op.id] || { uses: [] };
    r.uses = (r.uses || []).concat(Date.now()).slice(-60);
    if (op.name) r.name = op.name;
    r.del = false;
    S.freq[op.id] = r;
  } else if (op.t === "regen") {
    S.meta.m = Object.assign({}, S.meta.m, { invite: op.invite });
  }
}
function send(...ops) {
  for (const op of ops) {
    op.oid = uid();
    pending.push(op);
    applyOp(op);
  }
  savePending(); saveState(); flush(); render();
}
const put = (c, id, f, extra = {}) => Object.assign({ t: "put", c, id, f }, extra);

// ---------- Verbindung ----------
let ws = null, authed = false, retry = 0, retryTimer = null, inflight = new Set(), firstSnap = true;
function connect() {
  if (!ME || (ws && ws.readyState <= 1)) return;
  clearTimeout(retryTimer);
  authed = false;
  try {
    ws = new WebSocket(API.replace(/^http/, "ws") + `/ws?hid=${encodeURIComponent(ME.hid)}&dev=${encodeURIComponent(ME.dev)}&tok=${encodeURIComponent(ME.tok)}`);
  } catch (e) { return scheduleRetry(); }
  ws.onopen = () => { retry = 0; lastMsgAt = Date.now(); ws.send(JSON.stringify({ t: "hello", create: ME.create || null })); };
  ws.onmessage = (e) => { lastMsgAt = Date.now(); let m; try { m = JSON.parse(e.data); } catch (x) { return; } onMessage(m); };
  ws.onclose = () => { authed = false; inflight.clear(); renderConn(); scheduleRetry(); };
  ws.onerror = () => {};
}
function scheduleRetry() {
  clearTimeout(retryTimer);
  if (!ME) return;
  const wait = [1000, 2000, 4000, 8000, 15000][Math.min(retry++, 4)];
  retryTimer = setTimeout(connect, wait);
}
function flush() {
  if (!authed || !ws || ws.readyState !== 1) return;
  const ops = pending.filter((o) => !inflight.has(o.oid));
  if (!ops.length) return;
  ops.forEach((o) => inflight.add(o.oid));
  ws.send(JSON.stringify({ t: "ops", ops }));
}
// Lebenszeichen: alle 15 s ein Ping; kommt 40 s lang nichts zurück, Verbindung neu aufbauen
let lastMsgAt = 0;
function dropConnection() {
  if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch (e) {} }
  ws = null; authed = false; inflight.clear(); renderConn(); scheduleRetry();
}
setInterval(() => {
  if (!ws || ws.readyState !== 1) return;
  if (authed && Date.now() - lastMsgAt > 40000) return dropConnection();
  try { ws.send('{"t":"ping"}'); } catch (e) {}
}, 15000);
window.addEventListener("online", () => { retry = 0; connect(); });
window.addEventListener("offline", dropConnection);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") { connect(); if (myShop()) wakeOn(); render(); }
});

function onMessage(m) {
  if (m.t === "snap") {
    const prev = S;
    S = Object.assign(emptyState(), m.s);
    if (ME.create) { delete ME.create; ls.set("me", ME); }
    // eigene, noch offene Änderungen wieder obendrauf
    for (const op of pending) applyOp(op);
    // neue Einträge anderer, während man weg war
    if (!firstSnap || Object.keys(prev.items || {}).length) {
      const fresh = Object.entries(S.items).filter(([id, it]) => !prev.items?.[id] && it.by !== ME.dev && !it.del && !it.done);
      if (fresh.length) {
        fresh.forEach(([id]) => (newMarks[id] = null));
        announceAdds(fresh.map(([, it]) => it));
      }
    }
    firstSnap = false;
    authed = true;
    saveState(); render(); flush();
    return;
  }
  if (m.t === "ops") {
    const added = [];
    for (const op of m.ops) {
      if (op.oid) {
        const i = pending.findIndex((p) => p.oid === op.oid);
        if (i >= 0) { pending.splice(i, 1); inflight.delete(op.oid); }
      }
      if (op.t === "ack") continue;
      applyOp(op);
      if (op.by && op.by !== ME.dev) {
        if (op.c === "items" && op.nw) { newMarks[op.id] = null; added.push(S.items[op.id]); }
        if (op.c === "shop" && op.f.on) {
          const l = S.lists[op.f.list];
          toast(`🛒 ${nameHtml(op.by)} kauft jetzt ein${l ? " · " + esc(l.icon + " " + l.name) : ""}`);
          buzz(30);
        }
      }
    }
    for (const op of pending) applyOp(op);
    if (added.length) announceAdds(added);
    savePending(); saveState(); render();
    return;
  }
  if (m.t === "ev" && m.ev.kind === "fertig") {
    const l = S.lists[m.ev.list];
    toast(`${zufall(SPRUECHE.fertig)} ${nameHtml(m.ev.by)} hat eingekauft${l ? " (" + esc(l.name) + ")" : ""}: ${m.ev.n} Artikel${m.ev.open ? `, ${m.ev.open} offen` : ""}`, { ms: 8000 });
    buzz(30);
    return;
  }
  if (m.t === "kicked" || m.t === "gone") {
    resetDevice();
    startIntro({ msg: m.t === "kicked" ? "Dieses Gerät wurde aus dem Haushalt entfernt." : "Den Haushalt gibt's nicht mehr." });
  }
}

let addTimer = null, addBuf = [];
function announceAdds(items) {
  addBuf.push(...items.filter(Boolean));
  clearTimeout(addTimer);
  addTimer = setTimeout(() => {
    const byWho = {};
    for (const it of addBuf) (byWho[it.by] = byWho[it.by] || []).push(it);
    for (const [by, its] of Object.entries(byWho)) {
      const txt = its.length === 1 ? `<b>${esc(its[0].name)}</b>` : `${its.length} Artikel`;
      toast(`${nameHtml(by)} hat ${txt} dazugeschrieben`);
    }
    addBuf = [];
    buzz([30, 60, 30]);
  }, 700);
}

// ---------- Hilfsfunktionen für Daten ----------
const devName = (id) => (id === ME?.dev ? "dir" : S.devs[id]?.name || "jemand");
const devColor = (id) => S.devs[id]?.color || "#a9aebb";
const nameHtml = (id) => `<b style="color:${esc(devColor(id))}">${esc(S.devs[id]?.name || "Jemand")}</b>`;
const listsSorted = () => Object.entries(S.lists).filter(([, l]) => !l.del).sort((a, b) => (a[1].ord ?? 0) - (b[1].ord ?? 0) || (a[1].created ?? 0) - (b[1].created ?? 0));
const curList = () => {
  const ls_ = listsSorted();
  if (!L.cur || !S.lists[L.cur] || S.lists[L.cur].del) { L.cur = ls_[0]?.[0] || null; saveLocal(); }
  return L.cur;
};
const itemsOf = (lid) => Object.entries(S.items).filter(([, it]) => it.list === lid && !it.del);
const openCount = (lid) => itemsOf(lid).filter(([, it]) => !it.done).length;

function catList() {
  const all = new Map();
  KATEGORIEN.forEach((k) => all.set(k.id, k));
  Object.entries(S.cats || {}).forEach(([id, c]) => { if (!c.del) all.set(id, { id, name: c.name, icon: c.icon || "🏷️", custom: true }); });
  const order = (S.meta.m && S.meta.m.catOrder) || [];
  const out = [];
  order.forEach((id) => { if (all.has(id)) { out.push(all.get(id)); all.delete(id); } });
  // fehlende anhängen (eigene vor „Sonstiges“)
  const sonst = all.get("sonst"); all.delete("sonst");
  out.push(...all.values());
  if (sonst) out.push(sonst);
  return out;
}
const catOf = (id) => catList().find((c) => c.id === id) || KATEGORIEN.find((k) => k.id === "sonst");
function guessCat(name) {
  const f = S.freq[norm(name)];
  if (f && f.lcat && catList().some((c) => c.id === f.lcat)) return f.lcat;
  return rateKategorie(name);
}
const fmtNum = (q) => String(Math.round(q * 100) / 100).replace(".", ",");
const qtyStr = (it) => (it.qty == null && !it.unit ? "" : `${it.qty != null ? fmtNum(it.qty) : "1"}${it.unit ? " " + it.unit : ""}`);
function fmtTime(t) {
  const d = new Date(t), now = new Date();
  const hm = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return hm;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "gestern " + hm;
  return `${d.getDate()}.${d.getMonth() + 1}. ${hm}`;
}
function frequent(excludeOpen = true) {
  const now = Date.now();
  const open = new Set(itemsOf(curList()).filter(([, it]) => !it.done).map(([, it]) => norm(it.name)));
  return Object.entries(S.freq)
    .filter(([id, f]) => !f.del && f.name && !(excludeOpen && open.has(id)))
    .map(([id, f]) => ({ id, name: f.name, n: (f.uses || []).filter((t) => now - t < 90 * 864e5).length }))
    .filter((f) => f.n > 0)
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "de"))
    .slice(0, 20);
}

// ---------- Eingabe verstehen: Mengen, Einheiten, mehrere Artikel ----------
const ZAHLWORT = {
  ein: 1, eine: 1, einen: 1, eins: 1, einer: 1, zwei: 2, drei: 3, vier: 4, "fünf": 5, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, "zwölf": 12, zwolf: 12,
  halb: 0.5, halbe: 0.5, halbes: 0.5, halben: 0.5, eineinhalb: 1.5, anderthalb: 1.5, zweieinhalb: 2.5, dreieinhalb: 3.5, dutzend: 12,
};
const EINHEIT = {};
[["Stk", "stück stk st stueck stck"], ["g", "g gr gramm"], ["kg", "kg kilo kilos kilogramm"], ["ml", "ml milliliter"], ["l", "l ltr liter litern"],
 ["Pkg", "pkg packung packungen pack packerl päckchen packerln pck"], ["Fl", "fl flasche flaschen"], ["Dose", "dose dosen büchse büchsen"],
 ["Bund", "bund bündel"], ["Kasten", "kasten kästen kiste kisten tragerl träger"], ["Becher", "becher"], ["Glas", "glas gläser"]]
  .forEach(([u, ws_]) => ws_.split(" ").forEach((w) => (EINHEIT[w] = u)));
const STARKE_EINHEIT = new Set(["Pkg", "Fl", "Dose", "Bund", "Kasten", "Becher", "Glas"]);
const isNumTok = (t) => /^\d+([.,]\d+)?(x|[a-z]+)?$/i.test(t) || ZAHLWORT[t.toLowerCase()] !== undefined;

function parseItem(raw) {
  let s = String(raw || "").replace(/^\s*\d+[.)]\s+/, "").replace(/^[\s\-–•*·☐□✓✔]+/, "").trim();
  let qty = null, unit = "";
  let tok = s.split(/\s+/).filter(Boolean);
  const takeNum = (t) => {
    const lw = t.toLowerCase();
    if (ZAHLWORT[lw] !== undefined) return { n: ZAHLWORT[lw], u: "" };
    const m = t.match(/^(\d+(?:[.,]\d+)?)(x|[a-zäöü]+)?$/i);
    if (!m) return null;
    const n = parseFloat(m[1].replace(",", "."));
    let u = "";
    if (m[2]) { if (m[2].toLowerCase() === "x") u = ""; else if (EINHEIT[m[2].toLowerCase()]) u = EINHEIT[m[2].toLowerCase()]; else return null; }
    return { n, u };
  };
  // vorne: Zahl / Zahlwort (+ Einheit), z. B. „2 kg Äpfel“, „ein Dutzend Eier“, „2x Milch“
  if (tok.length > 1) {
    const a = takeNum(tok[0]);
    if (a) {
      qty = a.n; unit = a.u; tok.shift();
      if (tok.length > 1 && tok[0].toLowerCase() === "dutzend") { qty = qty * 12; tok.shift(); }
      if (tok.length > 1 && /^halb(e|es|en)?$/i.test(tok[0])) { qty = qty === 1 ? 0.5 : qty + 0.5; tok.shift(); }
      if (tok.length > 1 && tok[0].toLowerCase() === "x") tok.shift();
      if (!unit && tok.length > 1 && EINHEIT[tok[0].toLowerCase()]) { unit = EINHEIT[tok[0].toLowerCase()]; tok.shift(); }
    } else if (EINHEIT[tok[0].toLowerCase()] && STARKE_EINHEIT.has(EINHEIT[tok[0].toLowerCase()])) {
      unit = EINHEIT[tok[0].toLowerCase()]; qty = 1; tok.shift();
    }
  }
  // hinten: „Milch 2 l“, „Äpfel 2kg“, „Milch x2“
  if (qty == null && tok.length > 1) {
    const last = tok[tok.length - 1];
    const xm = last.match(/^x(\d+)$/i) || last.match(/^(\d+)x$/i);
    if (xm) { qty = +xm[1]; tok.pop(); }
    else if (tok.length > 2 && EINHEIT[last.toLowerCase()] && takeNum(tok[tok.length - 2])) {
      const a = takeNum(tok[tok.length - 2]); qty = a.n; unit = EINHEIT[last.toLowerCase()]; tok.splice(-2);
    } else {
      const a = takeNum(last);
      if (a && /\d/.test(last)) { qty = a.n; unit = a.u; tok.pop(); }
    }
  }
  if (tok[0] && /^(von|vom|an|der|die|das|den)$/i.test(tok[0]) && tok.length > 1 && unit) tok.shift();
  let name = tok.join(" ").trim();
  if (!name) return { name: "", qty, unit };
  name = name.charAt(0).toUpperCase() + name.slice(1);
  if (qty === 1 && !unit) qty = null; // „eine Gurke“ = einfach „Gurke“
  return { name: name.slice(0, 80), qty, unit };
}

function splitInput(text, mode) {
  let parts = String(text || "").split(/[\n\r,;]+/);
  if (mode === "voice" || mode === "paste") parts = parts.flatMap((p) => p.split(/\s+(?:und|sowie|plus)\s+/i));
  parts = parts.map((p) => p.trim()).filter(Boolean);
  if (mode !== "voice") return parts;
  // Sprache kommt oft ohne Komma: „Milch 2 kg Äpfel Brot“ → bei Zahlen trennen
  const out = [];
  for (const p of parts) {
    const tok = p.split(/\s+/);
    let cur = [];
    for (const t of tok) {
      const hasWord = cur.some((c) => !isNumTok(c) && !EINHEIT[c.toLowerCase()] && c.toLowerCase() !== "dutzend");
      if (isNumTok(t) && hasWord) { out.push(cur.join(" ")); cur = []; }
      cur.push(t);
    }
    if (cur.length) out.push(cur.join(" "));
  }
  return out;
}

// ---------- Artikel hinzufügen ----------
function newItemOps(p, lid) {
  const id = uid();
  return [
    put("items", id, { list: lid, name: p.name, qty: p.qty, unit: p.unit, note: "", cat: guessCat(p.name), done: false, by: ME.dev, at: Date.now() }, { nw: true }),
    { t: "bump", id: norm(p.name), name: p.name },
  ];
}
function findOpenDup(name, lid) {
  const n = norm(name);
  return itemsOf(lid).find(([, it]) => !it.done && norm(it.name) === n);
}
function addedQty(it, p) {
  if (p.qty != null && (p.unit || "") === (it.unit || "")) return (it.qty ?? 1) + p.qty;
  return (it.qty ?? 1) + 1;
}
function addText(text, mode = "typed") {
  const lid = curList();
  if (!lid) return;
  const parsed = splitInput(text, mode).map(parseItem).filter((p) => p.name || p.qty != null);
  // reine Mengen („ein Liter“) an den vorherigen Artikel hängen
  const items = [];
  for (const p of parsed) {
    if (!p.name) { const prev = items[items.length - 1]; if (prev && prev.qty == null) { prev.qty = p.qty; prev.unit = p.unit; } continue; }
    items.push(p);
  }
  if (!items.length) return;
  if (items.length === 1 && mode === "typed") {
    const p = items[0];
    const dup = findOpenDup(p.name, lid);
    if (dup) {
      const [did, dit] = dup;
      toast(`<b>${esc(dit.name)}</b> steht schon drauf.`, {
        ms: 9000,
        actions: [
          { label: "Menge +1", fn: () => send(put("items", did, { qty: addedQty(dit, p), unit: dit.unit || p.unit || "" })) },
          { label: "Trotzdem extra eintragen", alt: true, fn: () => send(...newItemOps(p, lid)) },
        ],
      });
      return;
    }
    send(...newItemOps(p, lid));
    flashNew = norm(p.name);
    return;
  }
  const ops = [], undo = [];
  let bumped = 0;
  const seen = new Map();
  for (const p of items) {
    const key = norm(p.name);
    const dup = findOpenDup(p.name, lid);
    if (dup || seen.has(key)) {
      const [did, dit] = dup || seen.get(key);
      undo.push(put("items", did, { qty: dit.qty ?? null }));
      const q = addedQty(dit, p);
      ops.push(put("items", did, { qty: q, unit: dit.unit || p.unit || "" }));
      dit.qty = q; // für weitere Doppelte in derselben Eingabe
      bumped++;
      continue;
    }
    const o = newItemOps(p, lid);
    ops.push(...o);
    undo.push(put("items", o[0].id, { del: true }));
    seen.set(key, [o[0].id, Object.assign({}, o[0].f)]);
  }
  send(...ops);
  const n = items.length - bumped;
  toast(`${n} Artikel hinzugefügt${bumped ? `, ${bumped}× Menge erhöht` : ""}`, { actions: [{ label: "Rückgängig", fn: () => send(...undo) }] });
}

// ---------- Darstellung ----------
const newMarks = {}; // itemId → null (ungesehen) | Zeitpunkt, ab dem gesehen
const justDone = {}; // itemId → Zeitpunkt des Abhakens (bleibt 1,5 s an seinem Platz)
let flashNew = null;

function render() {
  if (!ME) return;
  document.documentElement.className = "fs-" + L.fs;
  renderConn(); renderTop(); renderTabs(); renderInfo(); renderMain();
  if (document.activeElement === $("#addInput")) renderSugg();
}
function renderConn() {
  const c = $("#conn");
  c.className = "conn" + (authed ? " on" : "");
  c.title = authed ? "Verbunden – alles abgeglichen" : "Offline – Änderungen werden später abgeglichen";
}
function myShop() {
  const s = S.shop[ME?.dev];
  return s && s.on && Date.now() - (s.since || 0) < H2 ? s : null;
}
function renderTop() {
  const on = !!myShop();
  const b = $("#shopBtn");
  b.classList.toggle("on", on);
  b.textContent = on ? "✓ Einkauf fertig" : "🛒 Ich geh einkaufen";
  document.body.classList.toggle("shopping", on);
}
let tabsHtml = "";
function renderTabs() {
  const cur = curList();
  const html = listsSorted().map(([id, l]) => {
    const hasNew = id !== cur && itemsOf(id).some(([iid]) => newMarks[iid] === null);
    return `<button class="tab${id === cur ? " on" : ""}" data-tab="${id}" style="--tc:${esc(l.color || "#f9a73b")}">
      <span>${esc(l.icon || "🛒")}</span><span>${esc(l.name)}</span><span class="n">${openCount(id)}</span>${hasNew ? '<span class="dot"></span>' : ""}</button>`;
  }).join("") + `<button class="tab add" data-newlist aria-label="Neue Liste">＋</button>`;
  const t = $("#tabs");
  if (tabsHtml !== html) { tabsHtml = html; t.innerHTML = html; const on = $(".tab.on", t); if (on) on.scrollIntoView({ inline: "nearest", block: "nearest" }); }
}
function renderInfo() {
  const cur = curList(), l = S.lists[cur];
  let h = "";
  const shoppers = Object.entries(S.shop).filter(([dev, s]) => dev !== ME.dev && s.on && Date.now() - (s.since || 0) < H2 && S.devs[dev] && !S.devs[dev].removed);
  for (const [dev, s] of shoppers) {
    const sl = S.lists[s.list];
    h += `<div class="info-shop">🛒 ${nameHtml(dev)} kauft gerade ein${sl ? " · " + esc(sl.icon + " " + sl.name) : ""} – jetzt noch schnell dazuschreiben!</div>`;
  }
  if (l && l.note) h += `<div class="info-note">📌 ${esc(l.note)}</div>`;
  if (l && l.chgAt) h += `<div class="info-chg">zuletzt geändert ${fmtTime(l.chgAt)} von ${l.chgBy === ME.dev ? "dir" : esc(devName(l.chgBy))}</div>`;
  $("#infobar").innerHTML = h;
}
function itemHtml(id, it) {
  const q = qtyStr(it);
  const isNew = newMarks[id] !== undefined && (newMarks[id] === null || Date.now() - newMarks[id] < 60000);
  let meta = "";
  if (it.done && it.doneBy && it.doneBy !== ME.dev) meta += `<span class="who" style="color:${esc(devColor(it.doneBy))}">✓ ${esc(devName(it.doneBy))}</span>`;
  else if (!it.done && it.by && it.by !== ME.dev) meta += `<span class="who" style="color:${esc(devColor(it.by))}">${esc(devName(it.by))}</span>`;
  if (!it.done && it.nf) meta += `<span class="nf">gab's nicht${it.nf.list ? " · " + esc(it.nf.list) : ""} ${fmtTime(it.nf.at)}</span>`;
  return `<div class="item${it.done ? " done" : ""}" data-id="${id}" role="button" tabindex="0">
    <span class="check"></span>
    <div class="item-body">
      <div class="item-name">${q ? `<span class="q">${esc(q)}</span>` : ""}${esc(it.name)}</div>
      ${it.note ? `<div class="item-note">${esc(it.note)}</div>` : ""}
      ${meta ? `<div class="item-meta">${meta}</div>` : ""}
    </div>${isNew ? '<span class="new-dot">NEU</span>' : ""}</div>`;
}
function renderMain() {
  const cur = curList();
  const main = $("#main");
  if (!cur) { main.innerHTML = ""; return; }
  const now = Date.now();
  const all = itemsOf(cur);
  const visible = document.visibilityState === "visible";
  if (visible) for (const [id] of all) if (newMarks[id] === null) newMarks[id] = now;
  const open = all.filter(([id, it]) => !it.done || (justDone[id] && now - justDone[id] < 1500));
  const done = all.filter(([id, it]) => it.done && !(justDone[id] && now - justDone[id] < 1500));
  let h = "";
  if (!open.length) {
    const fr = frequent();
    h += `<div class="empty"><div class="big">${esc(leerSpruch())}</div>
      ${fr.length ? `<div>Oft gekauft – antippen zum Dazuschreiben:</div><div class="chips">${fr.map((f) => `<button class="chip" data-add="${esc(f.name)}">${esc(f.name)}</button>`).join("")}</div>`
        : `<div>Unten eintippen oder 🎤 antippen und sagen, was fehlt.</div>`}</div>`;
  } else {
    const groups = new Map();
    for (const [id, it] of open) {
      const c = catList().some((k) => k.id === it.cat) ? it.cat : "sonst";
      if (!groups.has(c)) groups.set(c, []);
      groups.get(c).push([id, it]);
    }
    for (const k of catList()) {
      const g = groups.get(k.id);
      if (!g) continue;
      g.sort((a, b) => a[1].name.localeCompare(b[1].name, "de"));
      h += `<div class="cat-h"><span class="e">${esc(k.icon)}</span>${esc(k.name)}</div>` + g.map(([id, it]) => itemHtml(id, it)).join("");
    }
  }
  if (done.length) {
    h += `<button class="done-h${L.doneOpen ? " open" : ""}" data-toggledone>✓ Erledigt (${done.length})<span class="arr">▾</span></button>`;
    if (L.doneOpen) {
      done.sort((a, b) => (b[1].doneAt || 0) - (a[1].doneAt || 0));
      h += done.map(([id, it]) => itemHtml(id, it)).join("") + `<button class="done-clear" data-cleardone>Erledigte löschen</button>`;
    }
  }
  main.innerHTML = h;
  if (flashNew) {
    const el = [...main.querySelectorAll(".item")].find((e) => norm(S.items[e.dataset.id]?.name) === flashNew && !e.classList.contains("done"));
    if (el) { el.scrollIntoView({ block: "nearest" }); el.animate([{ background: "#3d3420" }, { background: "" }], { duration: 900 }); }
    flashNew = null;
  }
}
let leerCache = null;
const leerSpruch = () => (leerCache = leerCache || zufall(SPRUECHE.leer));

// Neu-Markierungen nach einer Minute ausblenden
setInterval(() => {
  const now = Date.now();
  let change = false;
  for (const [id, t] of Object.entries(newMarks)) if (t !== null && now - t > 60000) { delete newMarks[id]; change = true; }
  if (change) render();
}, 5000);

// ---------- Vorschläge beim Tippen ----------
function lev(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 9;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function renderSugg() {
  const box = $("#sugg");
  const val = $("#addInput").value;
  if (!ME || !curList()) { box.hidden = true; return; }
  if (!val.trim()) {
    const fr = frequent();
    if (!fr.length) { box.hidden = true; return; }
    box.innerHTML = `<div class="sugg-h">HÄUFIG GEKAUFT</div><div class="chips">${fr.map((f) =>
      `<button class="chip" data-add="${esc(f.name)}">${esc(f.name)}<span class="tag" data-deal="${esc(f.name)}" title="Angebot suchen">🏷️</span></button>`).join("")}</div>`;
    box.hidden = false;
    return;
  }
  if (/[,\n;]/.test(val)) { box.hidden = true; return; }
  const p = parseItem(val);
  const q = norm(p.name || val);
  if (q.length < 2) { box.hidden = true; return; }
  const cand = new Map(); // norm → { name, score }
  const now = Date.now();
  const consider = (n, name, boost) => {
    let sc = null;
    if (n.startsWith(q)) sc = 0;
    else if (n.split(" ").some((w) => w.startsWith(q))) sc = 1;
    else if (q.length >= 3 && n.includes(q)) sc = 2;
    else if (q.length >= 4 && lev(q, n.slice(0, q.length)) <= (q.length >= 7 ? 2 : 1)) sc = 3;
    if (sc === null) return;
    sc -= boost;
    const old = cand.get(n);
    if (!old || old.score > sc) cand.set(n, { name, score: sc });
  };
  for (const [id, f] of Object.entries(S.freq)) if (!f.del && f.name) consider(id, f.name, 0.5 + Math.min((f.uses || []).filter((t) => now - t < 90 * 864e5).length, 10) / 20);
  for (const [n, pretty] of BEKANNTE_WOERTER) consider(n, pretty, 0);
  const list = [...cand.entries()].sort((a, b) => a[1].score - b[1].score || a[1].name.length - b[1].name.length).slice(0, 8);
  const dup = findOpenDup(p.name || val, curList());
  const prefix = p.qty != null || p.unit ? qtyStr(p) + " " : "";
  let h = "";
  if (dup) h += `<div class="sugg-h">⚠️ „${esc(dup[1].name)}“ STEHT SCHON DRAUF</div>`;
  if (list.length) h += `<div class="chips">${list.map(([n, c]) => `<button class="chip${n === q ? " hit" : ""}" data-add="${esc(prefix + c.name)}">${esc(prefix + c.name)}</button>`).join("")}</div>`;
  box.innerHTML = h;
  box.hidden = !h;
}

// ---------- Hinweise (Toasts) ----------
function toast(html, opt = {}) {
  const box = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast" + ((opt.actions || []).length > 1 ? " multi" : "");
  el.innerHTML = `<span class="tx">${html}</span>`;
  for (const a of opt.actions || []) {
    const b = document.createElement("button");
    b.textContent = a.label;
    if (a.alt) b.className = "alt";
    b.onclick = () => { el.remove(); a.fn(); };
    el.appendChild(b);
  }
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), opt.ms || (opt.actions ? 6000 : 4000));
}

// ---------- Ton & Vibration ----------
let actx = null;
function klick() {
  if (!L.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = "triangle"; o.frequency.value = 1700;
    g.gain.setValueAtTime(0.12, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.05);
    o.connect(g).connect(actx.destination);
    o.start(); o.stop(actx.currentTime + 0.06);
  } catch (e) {}
}
const buzz = (p) => { if (L.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };

// ---------- Bildschirm wach halten ----------
let wake = null;
async function wakeOn() { try { if ("wakeLock" in navigator && !wake) { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => (wake = null)); } } catch (e) {} }
function wakeOff() { try { wake && wake.release(); } catch (e) {} wake = null; }

// ---------- Abhaken / Einkaufen ----------
function toggleDone(id) {
  const it = S.items[id];
  if (!it) return;
  if (!it.done) {
    justDone[id] = Date.now();
    klick(); buzz(15);
    send(put("items", id, { done: true, doneBy: ME.dev, doneAt: Date.now(), nf: null }));
    setTimeout(render, 1550);
  } else {
    delete justDone[id];
    send(put("items", id, { done: false, doneBy: null, doneAt: null }));
  }
}
function toggleShopping() {
  const cur = curList();
  if (!myShop()) {
    send(put("shop", ME.dev, { on: true, list: cur, since: Date.now() }));
    wakeOn();
    toast("🛒 Viel Erfolg! Die anderen sehen jetzt, dass du einkaufst. Der Bildschirm bleibt an.");
    return;
  }
  const done = itemsOf(cur).filter(([, it]) => it.done);
  const open = openCount(cur);
  const ops = done.map(([id]) => put("items", id, { del: true }));
  ops.push(put("shop", ME.dev, { on: false }));
  send(...ops);
  if (ws && authed) ws.send(JSON.stringify({ t: "ev", ev: { kind: "fertig", list: cur, n: done.length, open } }));
  wakeOff();
  toast(`${zufall(SPRUECHE.fertig)} ${done.length} Artikel erledigt${open ? `, ${open} noch offen` : ""}.`, {
    actions: done.length ? [{ label: "Rückgängig", fn: () => send(...done.map(([id]) => put("items", id, { del: false }))) }] : [],
  });
}
function clearDone() {
  const done = itemsOf(curList()).filter(([, it]) => it.done);
  if (!done.length) return;
  send(...done.map(([id]) => put("items", id, { del: true })));
  toast(`${done.length} erledigte gelöscht`, { actions: [{ label: "Rückgängig", fn: () => send(...done.map(([id]) => put("items", id, { del: false }))) }] });
}

// ---------- Fenster (Sheets) ----------
let sheetOnClose = null, sheetOpen = false, ignorePop = false;
let sheetSeq = 0;
function openSheet(html, onClose) {
  if (sheetOpen && sheetOnClose) { const f = sheetOnClose; sheetOnClose = null; f(); }
  sheetSeq++;
  delete $("#sheet").dataset.edit;
  $("#sheet").innerHTML = `<div class="grip"></div>` + html;
  sheetOnClose = onClose || null;
  if (!sheetOpen) { sheetOpen = true; $("#sheetWrap").hidden = false; history.pushState({ sheet: 1 }, ""); }
  $("#sheet").scrollTop = 0;
}
function closeSheet(fromPop) {
  if (!sheetOpen) return;
  sheetOpen = false;
  $("#sheetWrap").hidden = true;
  const f = sheetOnClose; sheetOnClose = null;
  if (f) f();
  if (!fromPop && history.state && history.state.sheet) { ignorePop = true; history.back(); }
  render();
}
window.addEventListener("popstate", () => { if (ignorePop) { ignorePop = false; return; } if (sheetOpen) closeSheet(true); });
$("#sheetWrap").addEventListener("click", (e) => { if (e.target.matches("[data-close]")) closeSheet(); });

function confirmSheet(title, text, okLabel, onOk, danger = true) {
  openSheet(`<h2>${title}</h2><p class="hint">${text}</p>
    <div class="btn-row"><button class="btn ghost" data-act="no">Abbrechen</button><button class="btn ${danger ? "danger" : "primary"}" data-act="ok">${okLabel}</button></div>`);
  $("#sheet").querySelector('[data-act="no"]').onclick = () => closeSheet();
  $("#sheet").querySelector('[data-act="ok"]').onclick = () => { const n = sheetSeq; onOk(); if (n === sheetSeq) closeSheet(); };
}

// ---------- Eintrag bearbeiten ----------
function qtyStep(u) { return u === "g" || u === "ml" ? 100 : u === "kg" || u === "l" ? 0.5 : 1; }
function openEdit(id) {
  const it = S.items[id];
  if (!it || (sheetOpen && $("#sheet").dataset.edit === id)) return;
  const d = { name: it.name, qty: it.qty ?? null, unit: it.unit || "", note: it.note || "", cat: it.cat, list: it.list, nf: it.nf || null };
  const draw = () => {
    sheetOnClose = null;
    openSheet(`
      <h2>✏️ Bearbeiten</h2>
      <div class="btn-row" style="margin-top:0"><button class="btn primary full" id="eDeal">🏷️ Angebot suchen</button></div>
      <input class="field" id="eName" value="${esc(d.name)}" aria-label="Name" maxlength="80">
      <h3>Menge</h3>
      <div class="qty-row"><button class="qty-btn" id="eMinus" aria-label="weniger">−</button>
        <input class="field qty-val" id="eQty" inputmode="decimal" value="${d.qty != null ? fmtNum(d.qty) : ""}" placeholder="–" aria-label="Menge">
        <button class="qty-btn" id="ePlus" aria-label="mehr">+</button></div>
      <div class="sel-chips" style="margin-top:10px">${UNITS.map((u) => `<button class="sel${d.unit === u ? " on" : ""}" data-unit="${u}">${u || "ohne"}</button>`).join("")}</div>
      <h3>Notiz</h3>
      <input class="field" id="eNote" value="${esc(d.note)}" placeholder="z. B. Bio, die große Packung" maxlength="120">
      <h3>Kategorie</h3>
      <div class="sel-chips">${catList().map((k) => `<button class="sel${d.cat === k.id ? " on" : ""}" data-cat="${k.id}">${esc(k.icon + " " + k.name)}</button>`).join("")}</div>
      ${listsSorted().length > 1 ? `<h3>Liste (verschieben)</h3><div class="sel-chips">${listsSorted().map(([lid, l]) => `<button class="sel${d.list === lid ? " on" : ""}" data-list="${lid}">${esc(l.icon + " " + l.name)}</button>`).join("")}</div>` : ""}
      <div class="btn-row">
        <button class="btn ghost" id="eNf">${d.nf ? "↩︎ „gab's nicht“ weg" : "🚫 Gab's nicht"}</button>
      </div>
      <div class="btn-row"><button class="btn danger" id="eDel">🗑 Löschen</button><button class="btn primary" id="eOk">Fertig</button></div>
      <p class="hint" style="text-align:center">eingetragen von ${it.by === ME.dev ? "dir" : esc(devName(it.by))}${it.at ? " · " + fmtTime(it.at) : ""}</p>`, save);
    const sh = $("#sheet");
    sh.dataset.edit = id;
    const readFields = () => {
      d.name = $("#eName").value.trim() || d.name;
      const qv = $("#eQty").value.trim().replace(",", ".");
      d.qty = qv === "" || isNaN(+qv) ? null : Math.max(0, +qv) || null;
      d.note = $("#eNote").value.trim();
    };
    sh.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      readFields();
      if (b.id === "ePlus") { d.qty = (d.qty ?? (d.unit ? 0 : 1)) + qtyStep(d.unit); return draw(); }
      if (b.id === "eMinus") { const s = qtyStep(d.unit); d.qty = d.qty != null && d.qty - s >= s ? d.qty - s : null; return draw(); }
      if (b.dataset.unit !== undefined) { d.unit = b.dataset.unit; return draw(); }
      if (b.dataset.cat) { d.cat = b.dataset.cat; return draw(); }
      if (b.dataset.list) { d.list = b.dataset.list; return draw(); }
      if (b.id === "eDeal") return openDeal(d.name);
      if (b.id === "eNf") { d.nf = d.nf ? null : { at: Date.now(), by: ME.dev, list: S.lists[curList()]?.name || "" }; return draw(); }
      if (b.id === "eDel") {
        sheetOnClose = null; closeSheet();
        send(put("items", id, { del: true }));
        toast(`${zufall(SPRUECHE.hoppala)} – <b>${esc(it.name)}</b> gelöscht`, { actions: [{ label: "Rückgängig", fn: () => send(put("items", id, { del: false })) }] });
        return;
      }
      if (b.id === "eOk") closeSheet();
    };
    sh.oninput = () => readFields();
  };
  const save = () => {
    const f = {};
    if (d.name !== it.name) f.name = d.name.charAt(0).toUpperCase() + d.name.slice(1);
    if ((d.qty ?? null) !== (it.qty ?? null)) f.qty = d.qty;
    if (d.unit !== (it.unit || "")) f.unit = d.unit;
    if (d.note !== (it.note || "")) f.note = d.note;
    if (d.cat !== it.cat) f.cat = d.cat;
    if (d.list !== it.list) f.list = d.list;
    if (JSON.stringify(d.nf) !== JSON.stringify(it.nf || null)) f.nf = d.nf;
    if (!Object.keys(f).length) return;
    const ops = [put("items", id, f)];
    if (f.cat) ops.push(put("freq", norm(d.name), { lcat: d.cat, name: d.name }));
    send(...ops);
    if (f.list) toast(`<b>${esc(d.name)}</b> verschoben nach ${esc(S.lists[d.list].icon + " " + S.lists[d.list].name)}`);
  };
  draw();
}
// Angebote: der Cloud-Teil sucht die passende kaufDA-Seite (Ausweg: marktguru-Suche)
const dealUrl = (name, shop) => `${API}/angebot?q=${encodeURIComponent(name)}${shop ? "&h=" + encodeURIComponent(shop) : ""}`;
function openDeal(name) {
  const mine = (L.shops || []).filter((id) => SHOPS.some((x) => x[0] === id));
  if (!mine.length) return window.open(dealUrl(name), "_blank", "noopener");        // keine Läden festgelegt: wie bisher
  if (mine.length === 1) return window.open(dealUrl(name, mine[0]), "_blank", "noopener");
  openSheet(`<h2>🏷️ Angebot: ${esc(name)}</h2>
    <p class="hint" style="margin-top:0">In welchem deiner Läden schauen?</p>
    <div class="menu-list">${mine.map((id) => `<button class="menu-item" data-shop="${esc(id)}"><span class="e">🏪</span>${esc(shopName(id))}</button>`).join("")}</div>`);
  $("#sheet").onclick = (e) => {
    const b = e.target.closest("[data-shop]"); if (!b) return;
    window.open(dealUrl(name, b.dataset.shop), "_blank", "noopener");
  };
}

// ---------- Listen ----------
function openListEdit(id) {
  const l = id ? S.lists[id] : null;
  const d = { name: l?.name || "", color: l?.color || LIST_COLORS[listsSorted().length % 6][0], icon: l?.icon || "🛒", note: l?.note || "" };
  const draw = () => {
    openSheet(`<h2>${l ? "Liste bearbeiten" : "Neue Liste"}</h2>
      <input class="field" id="lName" value="${esc(d.name)}" placeholder="z. B. Baumarkt" maxlength="30">
      <h3>Farbe</h3><div class="color-dots">${LIST_COLORS.map(([c, n]) => `<button class="cdot${d.color === c ? " on" : ""}" data-color="${c}" style="background:${c}" aria-label="${n}"></button>`).join("")}</div>
      <h3>Symbol</h3><div class="icon-grid">${LIST_ICONS.map((i) => `<button class="${d.icon === i ? "on" : ""}" data-icon="${i}">${i}</button>`).join("")}</div>
      <h3>Notiz zur Liste (optional)</h3>
      <input class="field" id="lNote" value="${esc(d.note)}" placeholder="z. B. Pfandflaschen mitnehmen!" maxlength="120">
      <div class="btn-row">${l ? `<button class="btn danger" id="lDel">🗑 Löschen</button>` : ""}<button class="btn primary" id="lOk">${l ? "Speichern" : "Anlegen"}</button></div>`);
    const sh = $("#sheet");
    const read = () => { d.name = $("#lName").value; d.note = $("#lNote").value; };
    sh.oninput = read;
    sh.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      read();
      if (b.dataset.color) { d.color = b.dataset.color; return draw(); }
      if (b.dataset.icon) { d.icon = b.dataset.icon; return draw(); }
      if (b.id === "lDel") return deleteList(id);
      if (b.id === "lOk") {
        const name = d.name.trim();
        if (!name) { $("#lName").focus(); toast("Bitte einen Namen eingeben"); return; }
        if (l) send(put("lists", id, { name, color: d.color, icon: d.icon, note: d.note.trim() }));
        else {
          const nid = uid();
          const maxOrd = Math.max(0, ...listsSorted().map(([, x]) => x.ord ?? 0));
          send(put("lists", nid, { name, color: d.color, icon: d.icon, note: d.note.trim(), ord: maxOrd + 10, created: Date.now() }));
          L.cur = nid; saveLocal();
        }
        closeSheet();
      }
    };
  };
  draw();
  if (!l) setTimeout(() => $("#lName")?.focus(), 250);
}
function deleteList(id) {
  if (listsSorted().length <= 1) { toast("Die letzte Liste kann man nicht löschen."); return; }
  const l = S.lists[id], n = openCount(id);
  confirmSheet(`Liste löschen?`, `<b>${esc(l.icon + " " + l.name)}</b>${n ? ` mit <b>${n} offenen Einträgen</b>` : ""} wirklich löschen?`, "Löschen", () => {
    send(put("lists", id, { del: true }));
    if (L.cur === id) { L.cur = null; saveLocal(); }
    render();
    toast(`${zufall(SPRUECHE.hoppala)} – Liste ${esc(l.name)} gelöscht`, { actions: [{ label: "Rückgängig", fn: () => { send(put("lists", id, { del: false })); L.cur = id; saveLocal(); render(); } }] });
  });
}
function openListsManage() {
  const ls_ = listsSorted();
  openSheet(`<h2>📋 Listen bearbeiten</h2>
    ${ls_.map(([id, l], i) => `<div class="row"><span style="font-size:1.3rem">${esc(l.icon)}</span>
      <div class="grow"><b style="color:${esc(l.color)}">${esc(l.name)}</b><div class="small">${openCount(id)} offen${l.note ? " · 📌 " + esc(l.note) : ""}</div></div>
      <button class="mini" data-up="${i}" ${i === 0 ? "disabled" : ""} aria-label="nach oben">▲</button>
      <button class="mini" data-down="${i}" ${i === ls_.length - 1 ? "disabled" : ""} aria-label="nach unten">▼</button>
      <button class="mini" data-edit="${id}" aria-label="bearbeiten">✏️</button></div>`).join("")}
    <div class="btn-row"><button class="btn primary" data-new>＋ Neue Liste</button></div>`);
  $("#sheet").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.edit) return openListEdit(b.dataset.edit);
    if (b.dataset.new !== undefined) return openListEdit(null);
    const i = b.dataset.up !== undefined ? +b.dataset.up : b.dataset.down !== undefined ? +b.dataset.down : null;
    if (i === null) return;
    const j = b.dataset.up !== undefined ? i - 1 : i + 1;
    const arr = ls_.map(([id]) => id);
    [arr[i], arr[j]] = [arr[j], arr[i]];
    send(...arr.map((id, k) => put("lists", id, { ord: k * 10 })));
    openListsManage();
  };
}
function setCurrent(id) {
  L.cur = id; saveLocal(); leerCache = null;
  const s = myShop();
  if (s && s.list !== id) send(put("shop", ME.dev, { list: id }));
  else render();
  $("#main").scrollTop = 0;
}

// ---------- Menü ----------
function openMenu() {
  openSheet(`<div class="menu-list">
    <button class="menu-item" data-m="invite"><span class="e">👪</span>Jemanden einladen</button>
    <button class="menu-item" data-m="share"><span class="e">📤</span>Liste teilen als Text</button>
    <button class="menu-item" data-m="lists"><span class="e">📋</span>Listen bearbeiten</button>
    <button class="menu-item" data-m="settings"><span class="e">⚙️</span>Einstellungen</button>
    <button class="menu-item" data-m="help"><span class="e">❓</span>Hilfe</button></div>
    <div class="ver">AIO kauft · Version ${VERSION}</div>`);
  $("#sheet").onclick = (e) => {
    const b = e.target.closest("[data-m]"); if (!b) return;
    ({ invite: openInvite, share: shareList, lists: openListsManage, settings: openSettings, help: openHelp })[b.dataset.m]();
  };
}
const inviteLink = () => `${APP_URL}#join=${ME.hid}.${S.meta.m?.invite || ""}`;
function openInvite() {
  const link = inviteLink();
  let svg = "";
  try { const qr = qrcode(0, "M"); qr.addData(link); qr.make(); svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) {}
  openSheet(`<h2>👪 Jemanden einladen</h2>
    <p class="hint" style="margin-top:0">Haushalt <b>„${esc(S.meta.m?.name || "aio")}“</b> – wer dabei ist, sieht alle Listen und kann mitschreiben.</p>
    <div class="qr">${svg}</div>
    <p class="hint" style="text-align:center">Den Code mit der Handy-Kamera scannen <b>oder</b> den Link per WhatsApp schicken.</p>
    <div class="btn-row"><button class="btn full" id="iShare" style="background:#25d366;color:#0b1f12">💬 Link per WhatsApp schicken</button></div>
    <p class="hint">WhatsApp geht auf – dort nur noch die Person auswählen und abschicken. Den Link nur Leuten geben, die mitmachen sollen. Falls er in falsche Hände kommt: Einstellungen → Haushalt → „Neuen Einladungslink erzeugen“.</p>`);
  $("#iShare").onclick = () => {
    const text = `Servus! Schreib mit bei unserem Einkaufszettel „AIO kauft“: ${link}`;
    window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
  };
}
async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } }
async function shareList() {
  const cur = curList(), l = S.lists[cur];
  const open = itemsOf(cur).filter(([, it]) => !it.done);
  if (!open.length) { closeSheet(); toast("Auf der Liste steht nix zum Teilen."); return; }
  const order = catList().map((k) => k.id);
  open.sort((a, b) => order.indexOf(a[1].cat) - order.indexOf(b[1].cat) || a[1].name.localeCompare(b[1].name, "de"));
  const text = `${l.icon} ${l.name}\n` + open.map(([, it]) => `– ${qtyStr(it) ? qtyStr(it) + " " : ""}${it.name}${it.note ? " (" + it.note + ")" : ""}`).join("\n");
  closeSheet();
  if (navigator.share) { try { await navigator.share({ text }); } catch (e) {} }
  else if (await copy(text)) toast("Liste kopiert – jetzt einfach einfügen");
}

// ---------- Einstellungen ----------
function openSettings() {
  const me = S.devs[ME.dev] || {};
  const m = S.meta.m || {};
  const cats = catList();
  const devs = Object.entries(S.devs).filter(([, d]) => !d.removed);
  openSheet(`<h2>⚙️ Einstellungen</h2>
    <h3>MEIN NAME</h3>
    <input class="field" id="sName" value="${esc(me.name || "")}" maxlength="30">
    <div class="color-dots" style="margin-top:10px">${PERSON_COLORS.map((c) => `<button class="cdot${me.color === c ? " on" : ""}" data-pcolor="${c}" style="background:${c}" aria-label="Farbe"></button>`).join("")}</div>
    <h3>ANZEIGE</h3>
    <div class="sel-chips">${[["normal", "Normal"], ["gross", "Groß"], ["sehrgross", "Sehr groß"]].map(([k, n]) => `<button class="sel${L.fs === k ? " on" : ""}" data-fs="${k}">${n}</button>`).join("")}</div>
    <label class="switch">Klick-Ton beim Abhaken<input type="checkbox" id="sSound" ${L.sound ? "checked" : ""}></label>
    <label class="switch">Vibration<input type="checkbox" id="sVib" ${L.vib ? "checked" : ""}></label>
    <h3>MEINE LÄDEN (FÜR ANGEBOTE 🏷️)</h3>
    <p class="hint" style="margin-top:0">Nur in diesen Läden wird nach Angeboten gesucht. Nichts angetippt = alle Läden.</p>
    <div class="sel-chips">${SHOPS.map(([id, n]) => `<button class="sel${(L.shops || []).includes(id) ? " on" : ""}" data-shopsel="${id}">${esc(n)}</button>`).join("")}</div>
    <h3>KATEGORIEN (REIHENFOLGE IM LADEN)</h3>
    ${cats.map((k, i) => `<div class="row"><span style="font-size:1.2rem">${esc(k.icon)}</span><div class="grow">${esc(k.name)}</div>
      <button class="mini" data-cup="${i}" ${i === 0 ? "disabled" : ""} aria-label="nach oben">▲</button>
      <button class="mini" data-cdown="${i}" ${i === cats.length - 1 ? "disabled" : ""} aria-label="nach unten">▼</button>
      ${k.custom ? `<button class="mini x" data-cdel="${k.id}" aria-label="löschen">✕</button>` : ""}</div>`).join("")}
    <div class="qty-row" style="margin-top:10px"><input class="field" id="cIcon" style="width:4rem;text-align:center" placeholder="🏷️" maxlength="4">
      <input class="field" id="cName" placeholder="Eigene Kategorie" maxlength="30"><button class="mini" id="cAdd" style="background:var(--orange);color:var(--on-light)" aria-label="hinzufügen">＋</button></div>
    <div class="btn-row"><button class="btn ghost full" id="sLearned">🧹 Gelernte Artikel aufräumen</button></div>
    <h3>HAUSHALT</h3>
    <input class="field" id="hName" value="${esc(m.name || "aio")}" maxlength="40" aria-label="Name des Haushalts">
    <div style="margin-top:8px">${devs.map(([id, d]) => `<div class="row"><span class="pd" style="background:${esc(d.color)}"></span>
      <div class="grow">${esc(d.name)}${id === ME.dev ? ' <span class="small">(dieses Gerät)</span>' : ""}<div class="small">${d.seen ? "zuletzt da " + fmtTime(d.seen) : ""}</div></div>
      ${id !== ME.dev ? `<button class="mini x" data-kick="${id}" aria-label="entfernen">✕</button>` : ""}</div>`).join("")}</div>
    <div class="btn-row"><button class="btn ghost full" id="sRegen">🔄 Neuen Einladungslink erzeugen</button><button class="btn danger full" id="sLeave">🚪 Haushalt verlassen</button></div>
    <div class="ver">AIO kauft ${VERSION}</div>`, () => {
    const n = $("#sName")?.value.trim(), hn = $("#hName")?.value.trim();
    const ops = [];
    if (n && n !== me.name) ops.push(put("devs", ME.dev, { name: n }));
    if (hn && hn !== m.name) ops.push(put("meta", "m", { name: hn }));
    if (ops.length) send(...ops);
  });
  const sh = $("#sheet");
  $("#sSound").onchange = (e) => { L.sound = e.target.checked; saveLocal(); if (L.sound) klick(); };
  $("#sVib").onchange = (e) => { L.vib = e.target.checked; saveLocal(); buzz(30); };
  const saveNames = () => { const f = sheetOnClose; sheetOnClose = null; f && f(); };
  sh.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.pcolor) { saveNames(); send(put("devs", ME.dev, { color: b.dataset.pcolor })); return openSettings(); }
    if (b.dataset.fs) { L.fs = b.dataset.fs; saveLocal(); saveNames(); render(); return openSettings(); }
    if (b.dataset.shopsel) {
      const id = b.dataset.shopsel, a = L.shops || [];
      L.shops = a.includes(id) ? a.filter((x) => x !== id) : [...a, id]; saveLocal(); saveNames(); return openSettings();
    }
    const ci = b.dataset.cup ?? b.dataset.cdown;
    if (ci !== undefined) {
      const i = +ci, j = b.dataset.cup !== undefined ? i - 1 : i + 1;
      const arr = cats.map((k) => k.id); [arr[i], arr[j]] = [arr[j], arr[i]];
      saveNames(); send(put("meta", "m", { catOrder: arr })); return openSettings();
    }
    if (b.dataset.cdel) { saveNames(); send(put("cats", b.dataset.cdel, { del: true })); return openSettings(); }
    if (b.id === "cAdd") {
      const name = $("#cName").value.trim(); if (!name) { $("#cName").focus(); return; }
      const icon = $("#cIcon").value.trim() || "🏷️";
      const cid = "c_" + uid().slice(0, 10);
      const arr = cats.map((k) => k.id); const si = arr.indexOf("sonst"); arr.splice(si < 0 ? arr.length : si, 0, cid);
      saveNames(); send(put("cats", cid, { name, icon }), put("meta", "m", { catOrder: arr })); return openSettings();
    }
    if (b.id === "sLearned") { saveNames(); return openLearned(); }
    if (b.dataset.kick) {
      const d = S.devs[b.dataset.kick];
      saveNames();
      return confirmSheet("Gerät entfernen?", `<b>${esc(d.name)}</b> kann dann nicht mehr mitschreiben. Mit einem neuen Einladungslink kann er/sie wieder dazukommen.`, "Entfernen", () => send(put("devs", b.dataset.kick, { removed: true })));
    }
    if (b.id === "sRegen") {
      saveNames();
      return confirmSheet("Neuen Einladungslink erzeugen?", "Der alte Link funktioniert dann nicht mehr. Wer schon dabei ist, bleibt dabei.", "Neuen Link erzeugen", () => { send({ t: "regen", invite: uid() }); openInvite(); }, false);
    }
    if (b.id === "sLeave") {
      saveNames();
      return confirmSheet("Haushalt verlassen?", "Alle Listen verschwinden von <b>diesem Gerät</b>. Für die anderen bleibt alles, wie es ist.", "Verlassen", () => {
        if (ws && authed) { try { ws.send(JSON.stringify({ t: "ops", ops: [{ oid: uid(), t: "put", c: "devs", id: ME.dev, f: { removed: true } }] })); } catch (e) {} }
        setTimeout(() => { resetDevice(); startIntro({}); }, 300);
      });
    }
  };
}
function openLearned() {
  const now = Date.now();
  const arr = Object.entries(S.freq).filter(([, f]) => !f.del && f.name).sort((a, b) => a[1].name.localeCompare(b[1].name, "de"));
  openSheet(`<h2>🧹 Gelernte Artikel</h2>
    <p class="hint" style="margin-top:0">Tippfehler oder Artikel, die keiner mehr kauft, mit ✕ entfernen. Sie werden dann nicht mehr vorgeschlagen.</p>
    ${arr.length ? arr.map(([id, f]) => `<div class="row"><div class="grow">${esc(f.name)}<div class="small">${(f.uses || []).filter((t) => now - t < 90 * 864e5).length}× in 3 Monaten${f.lcat ? " · " + esc(catOf(f.lcat).icon + " " + catOf(f.lcat).name) : ""}</div></div>
      <button class="mini x" data-fdel="${esc(id)}" aria-label="entfernen">✕</button></div>`).join("") : `<p class="hint">Noch nix gelernt.</p>`}
    <div class="btn-row"><button class="btn primary" id="lBack">Zurück</button></div>`);
  $("#sheet").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.fdel) { send(put("freq", b.dataset.fdel, { del: true, uses: [], lcat: null })); return openLearned(); }
    if (b.id === "lBack") openSettings();
  };
}
function openHelp() {
  openSheet(`<h2>❓ Hilfe</h2><div class="help">
    <p><b>Eintragen:</b> Unten tippen und ↵ oder ＋. Mehrere auf einmal mit Komma: „Milch, 2 kg Äpfel, Brot“. Die Menge erkennt die App selbst.</p>
    <p><b>🎤 Sprechen:</b> Mikrofon antippen und sagen, z. B. „Milch, zwei Kilo Äpfel und ein Dutzend Eier“.</p>
    <p><b>Häufig gekauft:</b> Leeres Eingabefeld antippen – dann erscheinen die Artikel, die ihr oft kauft. 🏷️ zeigt aktuelle Angebote auf kaufDA (nur in „Meine Läden“, wenn du dort welche festgelegt hast – ⚙️ Einstellungen) (Standort stellt kaufDA selbst ein, änderbar über die Postleitzahl oben auf der kaufDA-Seite).</p>
    <p><b>Abhaken:</b> Eintrag antippen. Nochmal antippen holt ihn zurück.</p>
    <p><b>Bearbeiten:</b> Eintrag lang drücken (am PC: Rechtsklick). Dort Menge, Notiz, Kategorie, Liste, „Gab's nicht“, Angebot und Löschen.</p>
    <p><b>🛒 Ich geh einkaufen:</b> Die anderen sehen, dass du im Laden bist, und können noch schnell was dazuschreiben. Der Bildschirm bleibt an. Am Ende „✓ Einkauf fertig“ – die erledigten Einträge verschwinden.</p>
    <p><b>Listen:</b> Reiter oben antippen zum Wechseln, ＋ für eine neue Liste. Reihenfolge, Farbe, Symbol und Notiz unter ☰ → Listen bearbeiten.</p>
    <p><b>Familie:</b> ☰ → Jemanden einladen. Alles wird sofort bei allen abgeglichen – auch ohne Netz kannst du weiterarbeiten.</p>
    <p><b>Punkt neben dem Namen:</b> grün = verbunden, grau = gerade offline (wird später abgeglichen).</p>
    <p><b>Aus WhatsApp:</b> Nachricht markieren → Teilen → „AIO kauft“ – die Artikel landen auf der offenen Liste.</p></div>
    <div class="btn-row"><button class="btn ghost" id="hIntro">Einführung nochmal</button><button class="btn primary" id="hOk">Passt</button></div>`);
  $("#hOk").onclick = () => closeSheet();
  $("#hIntro").onclick = () => { closeSheet(); showIntroSteps(false, 1); };
}

// ---------- Erster Start / Einladung ----------
function resetDevice() {
  try { ws && ws.close(); } catch (e) {}
  ws = null; authed = false; ME = null; S = emptyState(); pending = []; firstSnap = true;
  ["me", "state", "pending"].forEach(ls.del);
  L.cur = null; L.intro = false; saveLocal();
}
function introScreen(html) { const el = $("#intro"); el.innerHTML = html; el.hidden = false; }
function startIntro(opt) {
  const inv = opt.invite;
  const gruss = zufall(SPRUECHE.gruss);
  introScreen(`<div class="intro-body">
      <img class="logo" src="icons/icon-192.png" alt="">
      <h1>${gruss}!<br>${inv ? `<b>${esc(inv.founder || "Jemand")}</b> hat dich zum Einkaufen eingeladen.` : `Willkommen bei <b>AIO</b> kauft.`}</h1>
      ${opt.msg ? `<p style="color:var(--red-text)">${esc(opt.msg)}</p>` : ""}
      <p>${inv ? `Haushalt „${esc(inv.name || "aio")}“. ` : "Euer gemeinsamer Einkaufszettel – live auf allen Handys. "}Wie heißt du?</p>
      <input class="field" id="iName" placeholder="Dein Vorname" maxlength="30" autocomplete="given-name">
    </div>
    <div class="dots"><span class="on"></span><span></span>${inv ? "" : "<span></span>"}</div>
    <button class="btn primary full" id="iGo">Weiter</button>`);
  const go = async () => {
    const name = $("#iName").value.trim();
    if (!name) { $("#iName").focus(); $("#iName").style.borderColor = "var(--red)"; return; }
    if (inv) {
      $("#iGo").disabled = true; $("#iGo").textContent = "Einen Moment …";
      const dev = uid(), tok = uid();
      try {
        const r = await fetch(`${API}/join?hid=${encodeURIComponent(inv.hid)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invite: inv.invite, dev, tok, name }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || "join");
        ME = { hid: inv.hid, dev, tok }; ls.set("me", ME);
        S = emptyState(); S.devs[dev] = { name, color: j.color }; saveState();
      } catch (e) {
        $("#iGo").disabled = false; $("#iGo").textContent = "Weiter";
        toast(e.message === "invite" ? "Der Einladungslink geht nicht mehr – bitte um einen neuen." : "Keine Verbindung – bitte nochmal probieren.");
        return;
      }
    } else {
      const hid = uid(), dev = uid(), tok = uid(), invite = uid(), lid = uid();
      const list = { name: "Einkauf", icon: "🛒", color: "#f9a73b", ord: 0, created: Date.now() };
      ME = { hid, dev, tok, create: { name: "aio", devName: name, invite, lists: [{ id: lid, f: list }] } };
      ls.set("me", ME);
      S = emptyState();
      S.meta.m = { name: "aio", invite, founder: dev, created: Date.now() };
      S.devs[dev] = { name, color: PERSON_COLORS[0] };
      S.lists[lid] = list;
      L.cur = lid; saveLocal(); saveState();
    }
    connect();
    showIntroSteps(!inv, 1);
  };
  $("#iGo").onclick = go;
  $("#iName").onkeydown = (e) => { if (e.key === "Enter") go(); };
  setTimeout(() => $("#iName")?.focus(), 300);
}
function showIntroSteps(founder, step) {
  if (step === 1) {
    introScreen(`<div class="intro-body">
        <h1>So geht's</h1>
        <div class="step"><span class="e">👆</span><div><b>Antippen = abhaken</b>Nochmal antippen holt's zurück.</div></div>
        <div class="step"><span class="e">✋</span><div><b>Lang drücken = bearbeiten</b>Menge, Notiz, Kategorie, Liste, löschen.</div></div>
        <div class="step"><span class="e">🎤</span><div><b>Mikrofon = sprechen</b>„Milch, zwei Kilo Äpfel und Brot“ – fertig.</div></div>
        <div class="step"><span class="e">🛒</span><div><b>„Ich geh einkaufen“</b>Die anderen sehen's und können noch schnell was dazuschreiben.</div></div>
      </div>
      <div class="dots"><span></span><span class="on"></span>${founder ? "<span></span>" : ""}</div>
      <button class="btn primary full" id="iNext">${founder ? "Weiter" : "Los geht's"}</button>`);
    $("#iNext").onclick = () => (founder ? showIntroSteps(true, 2) : finishIntro());
    return;
  }
  introScreen(`<div class="intro-body">
      <h1>Familie dazuholen</h1>
      <p>Wer mitmacht, sieht alle Listen und kann live mitschreiben – kein Konto, kein Passwort. Einfach einen Link oder QR-Code schicken.</p>
      <div class="step"><span class="e">👪</span><div><b>Jetzt oder später</b>Geht auch jederzeit über ☰ → Jemanden einladen.</div></div>
    </div>
    <div class="dots"><span></span><span></span><span class="on"></span></div>
    <div class="btn-row"><button class="btn ghost" id="iLater">Später</button><button class="btn primary" id="iInv">👪 Einladen</button></div>`);
  $("#iLater").onclick = finishIntro;
  $("#iInv").onclick = () => { finishIntro(); openInvite(); };
}
function finishIntro() {
  L.intro = true; saveLocal();
  $("#intro").hidden = true;
  render();
  handleShared();
}

async function handleJoinLink() {
  const m = location.hash.match(/^#join=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/);
  if (!m) return false;
  history.replaceState(null, "", location.pathname + location.search);
  const [, hid, invite] = m;
  if (ME && ME.hid === hid) { toast("Du bist schon dabei 👍"); return false; }
  let info = null;
  try { info = await (await fetch(`${API}/info?hid=${encodeURIComponent(hid)}&invite=${encodeURIComponent(invite)}`)).json(); } catch (e) {}
  if (!info) { toast("Keine Verbindung – den Einladungslink bitte nochmal öffnen, wenn du Netz hast."); return false; }
  if (!info.ok) {
    if (ME) { toast("Dieser Einladungslink geht nicht mehr."); return false; }
    startIntro({ msg: "Dieser Einladungslink geht nicht mehr – bitte um einen neuen. Du kannst aber auch selbst einen Haushalt anlegen." });
    return true;
  }
  const inv = { hid, invite, name: info.name, founder: info.founder };
  if (ME) {
    const founder = S.devs[S.meta.m?.founder]?.name;
    confirmSheet("Haushalt wechseln?", `Du bist schon im Haushalt „${esc(S.meta.m?.name || "aio")}“${founder ? " von " + esc(founder) : ""}. Zum Haushalt „${esc(info.name)}“ von <b>${esc(info.founder)}</b> wechseln? Deine jetzigen Listen verschwinden dann von diesem Gerät.`, "Wechseln", () => {
      resetDevice(); startIntro({ invite: inv });
    }, false);
    return false;
  }
  startIntro({ invite: inv });
  return true;
}

// Text, der über das Android-Teilen-Menü kam
function grabShared() {
  const p = new URLSearchParams(location.search);
  const t = [p.get("title"), p.get("text"), p.get("url")].filter(Boolean).join("\n").trim();
  if (t) { sessionStorage.setItem("aio.shared", t); history.replaceState(null, "", location.pathname + location.hash); }
}
function handleShared() {
  const t = sessionStorage.getItem("aio.shared");
  if (!t || !ME || !L.intro) return;
  sessionStorage.removeItem("aio.shared");
  addText(t, "paste");
}

// ---------- Bedienung: Ereignisse ----------
const input = $("#addInput");
$("#addForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = input.value;
  if (!v.trim()) return;
  input.value = "";
  addText(v, "typed");
  input.focus();
  renderSugg();
});
input.addEventListener("focus", renderSugg);
input.addEventListener("input", renderSugg);
input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) $("#sugg").hidden = true; }, 150));
input.addEventListener("paste", (e) => {
  const t = (e.clipboardData || window.clipboardData)?.getData("text") || "";
  if (/[\n,;]/.test(t.trim())) { e.preventDefault(); addText(t, "paste"); renderSugg(); }
});
$("#sugg").addEventListener("pointerdown", (e) => e.preventDefault()); // Tastatur offen lassen
$("#sugg").addEventListener("click", (e) => {
  const deal = e.target.closest("[data-deal]");
  if (deal) { e.stopPropagation(); return openDeal(deal.dataset.deal); }
  const c = e.target.closest("[data-add]");
  if (!c) return;
  input.value = "";
  addText(c.dataset.add, "typed");
  input.focus();
  renderSugg();
});
$("#tabs").addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab]");
  if (t) return setCurrent(t.dataset.tab);
  if (e.target.closest("[data-newlist]")) openListEdit(null);
});
$("#shopBtn").addEventListener("click", toggleShopping);
$("#menuBtn").addEventListener("click", openMenu);

// Einträge: antippen = abhaken, lang drücken (0,5 s) = bearbeiten
const main = $("#main");
let press = null;
main.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".item");
  if (!el || e.button > 0) return;
  press = { id: el.dataset.id, el, x: e.clientX, y: e.clientY, long: false, moved: false };
  press.timer = setTimeout(() => {
    if (!press) return;
    press.long = true; el.classList.remove("pressing");
    buzz(25);
    openEdit(press.id);
  }, 500);
  setTimeout(() => press && !press.moved && el.classList.add("pressing"), 120);
});
main.addEventListener("pointermove", (e) => {
  if (!press) return;
  if (Math.abs(e.clientX - press.x) > 10 || Math.abs(e.clientY - press.y) > 10) { press.moved = true; clearTimeout(press.timer); press.el.classList.remove("pressing"); }
});
const endPress = (e, cancel) => {
  if (!press) return;
  clearTimeout(press.timer);
  press.el.classList.remove("pressing");
  const p = press; press = null;
  if (!cancel && !p.long && !p.moved) toggleDone(p.id);
};
main.addEventListener("pointerup", (e) => endPress(e, false));
main.addEventListener("pointercancel", (e) => endPress(e, true));
main.addEventListener("pointerleave", (e) => { if (press && e.pointerType === "mouse") endPress(e, true); });
main.addEventListener("contextmenu", (e) => {
  const el = e.target.closest(".item");
  if (!el) return;
  e.preventDefault();
  if (press) { clearTimeout(press.timer); press = null; el.classList.remove("pressing"); }
  openEdit(el.dataset.id);
});
main.addEventListener("keydown", (e) => {
  const el = e.target.closest(".item");
  if (el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggleDone(el.dataset.id); }
});
main.addEventListener("click", (e) => {
  if (e.target.closest("[data-toggledone]")) { L.doneOpen = !L.doneOpen; saveLocal(); return renderMain(); }
  if (e.target.closest("[data-cleardone]")) return clearDone();
  const c = e.target.closest("[data-add]");
  if (c) addText(c.dataset.add, "typed");
});

// Spracheingabe
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
$("#micBtn").addEventListener("click", () => {
  if (!SR) { toast("Spracheingabe geht in diesem Browser leider nicht – am Handy mit Chrome klappt's."); return; }
  if (rec) { rec.stop(); return; }
  rec = new SR();
  rec.lang = "de-DE"; rec.interimResults = false; rec.maxAlternatives = 1; rec.continuous = false;
  $("#micBtn").classList.add("rec");
  buzz(20);
  rec.onresult = (e) => {
    const t = Array.from(e.results).map((r) => r[0].transcript).join(" ");
    if (t.trim()) addText(t, "voice");
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") toast("Mikrofon ist nicht erlaubt – bitte in den Browser-Einstellungen freigeben.");
    else if (e.error === "no-speech") toast("Nix gehört – nochmal 🎤 antippen und sprechen.");
    else if (e.error === "network") toast("Spracheingabe braucht Internet.");
  };
  rec.onend = () => { rec = null; $("#micBtn").classList.remove("rec"); };
  try { rec.start(); } catch (e) { rec = null; $("#micBtn").classList.remove("rec"); }
});

// ---------- Start ----------
async function boot() {
  document.documentElement.className = "fs-" + L.fs;
  const av = $("#appVer"); if (av) av.textContent = "v" + VERSION;
  grabShared();
  if ("serviceWorker" in navigator && !LOCAL) navigator.serviceWorker.register("sw.js").catch(() => {});
  const introShown = await handleJoinLink();
  if (introShown) return;
  if (!ME) { if (!sheetOpen) startIntro({}); return; }
  if (!L.intro) { showIntroSteps(!!ME.create || S.meta.m?.founder === ME.dev, 1); }
  connect();
  render();
  if (myShop()) wakeOn();
  handleShared();
}
boot();
