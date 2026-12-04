// AIO kauft – Cloud-Teil (Cloudflare Worker + Durable Object)
// Jeder Haushalt ist ein eigenes Durable Object. Geräte verbinden sich per WebSocket,
// Änderungen (Ops) werden gespeichert und sofort an alle anderen Geräte verteilt.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...CORS } });

const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const COLLS = ["meta", "devs", "lists", "items", "cats", "freq", "shop"];
const PERSON_COLORS = ["#f9a73b", "#00b5a6", "#4fd08a", "#5b9cf0", "#f0647a", "#b38cf0", "#f5d547", "#f08cc8"];
const DAY = 86400000;

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const hid = url.searchParams.get("hid") || "";
    if (url.pathname === "/" ) return json({ app: "AIO kauft", ok: true });
    if (url.pathname === "/angebot") return angebot(url.searchParams.get("q") || "", url.searchParams.has("test"), url.searchParams.get("h") || "");
    if (!ID_RE.test(hid)) return json({ error: "hid" }, 400);
    const stub = env.HAUSHALT.get(env.HAUSHALT.idFromName(hid));
    if (["/ws", "/info", "/join"].includes(url.pathname)) return stub.fetch(req);
    return json({ error: "not found" }, 404);
  },
};

// ---------- Angebotssuche: passende kaufDA-Seite finden ----------
// kaufDA hat Seiten je Produkt: kaufda.de/Angebote/Rote-Paprika (Wörter groß, Bindestrich, Umlaute ausgeschrieben).
// Bairische Begriffe werden ins Hochdeutsche übersetzt; findet sich nichts, geht's zur marktguru-Suche.
const HOCHDEUTSCH = {
  leberkas: "Leberkäse", leberkase: "Leberkäse", semmel: "Brötchen", semmeln: "Brötchen", semmerl: "Brötchen", brezn: "Brezel", brezen: "Brezel", breze: "Brezel",
  topfen: "Quark", schwammerl: "Pilze", reherl: "Pfifferlinge", erdapfel: "Kartoffeln", radi: "Rettich", weisswurscht: "Weißwurst", weisswurste: "Weißwurst",
  wammerl: "Bauchfleisch", fleischpflanzerl: "Frikadellen", obatzda: "Obatzter", obazda: "Obatzter", paradeiser: "Tomaten", karfiol: "Blumenkohl", fisolen: "Grüne Bohnen",
  kren: "Meerrettich", marillen: "Aprikosen", zwetschgn: "Zwetschgen", haxn: "Schweinshaxe", spezi: "Cola-Mix", russn: "Russ", tragerl: "Bier", knofi: "Knoblauch",
};
const plain = (s) => s.toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss");
function kaufdaSlug(s) {
  return String(s)
    .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^A-Za-z0-9\s-]+/g, " ").trim().split(/[\s-]+/).filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join("-");
}
async function angebot(q, test, shop) {
  q = String(q).trim().slice(0, 80);
  shop = /^[A-Za-z][A-Za-z-]{1,40}$/.test(shop) ? shop : "";   // Laden (z. B. Lidl, Aldi-Sued): nur dessen Angebote
  const fallback = "https://www.marktguru.de/search/" + encodeURIComponent(q);
  if (!q) return Response.redirect("https://www.kaufda.de/", 302);
  const words = q.split(/\s+/).filter((w) => w.length > 1 && !/^\d/.test(w));
  const cands = [q];
  if (HOCHDEUTSCH[plain(q)]) cands.push(HOCHDEUTSCH[plain(q)]);
  for (const w of [...words].reverse()) { cands.push(w); if (HOCHDEUTSCH[plain(w)]) cands.push(HOCHDEUTSCH[plain(w)]); }
  const slugs = [...new Set(cands.map(kaufdaSlug).filter(Boolean))].slice(0, 6);
  const tried = [];
  for (const slug of slugs) {
    const target = shop ? `https://www.kaufda.de/${shop}/Sortiment/${slug}` : "https://www.kaufda.de/Angebote/" + slug;
    try {
      const r = await fetch(target, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; AIO-kauft/1.0)", "Accept": "text/html" }, cf: { cacheTtl: 3600, cacheEverything: true } });
      tried.push([slug, r.status]);
      if (r.body) r.body.cancel();
      if (r.status === 200) return test ? json({ hit: target, tried }) : Response.redirect(target, 302);
    } catch (e) { tried.push([slug, "err"]); }
  }
  const out = shop ? "https://www.kaufda.de/Geschaefte/" + shop : fallback;   // mit Laden: dessen Angebotsseite statt marktguru
  return test ? json({ hit: out, tried }) : Response.redirect(out, 302);
}

export class Haushalt {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.s = null; // Zustand im Speicher: { meta:{m:{}}, devs:{}, lists:{}, items:{}, cats:{}, freq:{}, shop:{} }
    this.oids = [];
  }

  async load() {
    if (this.s) return;
    const s = {};
    for (const c of COLLS) s[c] = {};
    const all = await this.ctx.storage.list();
    for (const [k, v] of all) {
      if (k === "_oids") { this.oids = v; continue; }
      const i = k.indexOf(":");
      const c = k.slice(0, i), id = k.slice(i + 1);
      if (s[c]) s[c][id] = v;
    }
    this.s = s;
    // Aufräumen: gelöschte Einträge nach 30 Tagen endgültig entfernen
    const now = Date.now(), dels = [];
    for (const c of ["items", "lists", "cats", "freq"]) {
      for (const [id, r] of Object.entries(s[c])) {
        if (r.del && now - (r.delAt || 0) > 30 * DAY) { delete s[c][id]; dels.push(c + ":" + id); }
      }
    }
    for (let i = 0; i < dels.length; i += 128) await this.ctx.storage.delete(dels.slice(i, i + 128));
  }

  exists() { return !!this.s.meta.m; }

  async save(c, id) {
    await this.ctx.storage.put(c + ":" + id, this.s[c][id]);
  }

  publicSnapshot() {
    const snap = {};
    for (const c of COLLS) snap[c] = this.s[c];
    const devs = {};
    for (const [id, d] of Object.entries(this.s.devs)) {
      const { tok, ...rest } = d;
      devs[id] = rest;
    }
    snap.devs = devs;
    return snap;
  }

  nextColor() {
    const used = new Set(Object.values(this.s.devs).filter((d) => !d.removed).map((d) => d.color));
    return PERSON_COLORS.find((c) => !used.has(c)) || PERSON_COLORS[Object.keys(this.s.devs).length % PERSON_COLORS.length];
  }

  async fetch(req) {
    await this.load();
    const url = new URL(req.url);

    if (url.pathname === "/info") {
      const m = this.s.meta.m;
      if (!m || m.invite !== url.searchParams.get("invite")) return json({ ok: false });
      const founder = this.s.devs[m.founder];
      return json({ ok: true, name: m.name, founder: founder ? founder.name : "" });
    }

    if (url.pathname === "/join" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const m = this.s.meta.m;
      if (!m || m.invite !== b.invite) return json({ ok: false, error: "invite" }, 403);
      if (!ID_RE.test(b.dev || "") || !ID_RE.test(b.tok || "")) return json({ ok: false, error: "ids" }, 400);
      const name = String(b.name || "").trim().slice(0, 30) || "Gast";
      const color = this.nextColor();
      this.s.devs[b.dev] = { name, color, tok: b.tok, joined: Date.now() };
      await this.save("devs", b.dev);
      const { tok, ...pub } = this.s.devs[b.dev];
      this.broadcast({ t: "ops", ops: [{ t: "put", c: "devs", id: b.dev, f: pub, by: b.dev }] });
      return json({ ok: true, color });
    }

    if (url.pathname === "/ws") {
      if (req.headers.get("Upgrade") !== "websocket") return json({ error: "websocket" }, 426);
      const dev = url.searchParams.get("dev") || "";
      const tok = url.searchParams.get("tok") || "";
      if (!ID_RE.test(dev) || !ID_RE.test(tok)) return json({ error: "ids" }, 400);
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ dev, tok, ok: false });
      return new Response(null, { status: 101, webSocket: client });
    }
    return json({ error: "not found" }, 404);
  }

  authOk(dev, tok) {
    const d = this.s.devs[dev];
    return d && !d.removed && d.tok === tok;
  }

  send(ws, msg) {
    try { ws.send(JSON.stringify(msg)); } catch (e) {}
  }

  broadcast(msg, except) {
    const txt = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      const a = ws.deserializeAttachment();
      if (!a || !a.ok) continue;
      try { ws.send(txt); } catch (e) {}
    }
  }

  async webSocketMessage(ws, raw) {
    await this.load();
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    const a = ws.deserializeAttachment() || {};

    if (msg.t === "hello") {
      // Neuer Haushalt: das erste Gerät legt ihn an
      if (!this.exists() && msg.create) {
        const c = msg.create;
        if (!ID_RE.test(c.invite || "")) return this.send(ws, { t: "err", error: "invite" });
        const now = Date.now();
        this.s.meta.m = { name: String(c.name || "aio").slice(0, 40), invite: c.invite, founder: a.dev, created: now };
        this.s.devs[a.dev] = { name: String(c.devName || "Ich").slice(0, 30), color: PERSON_COLORS[0], tok: a.tok, joined: now };
        await this.save("meta", "m");
        await this.save("devs", a.dev);
        for (const l of c.lists || []) {
          if (!ID_RE.test(l.id || "")) continue;
          this.s.lists[l.id] = sanitize(l.f);
          await this.save("lists", l.id);
        }
      }
      if (!this.exists()) return this.send(ws, { t: "gone" });
      if (!this.authOk(a.dev, a.tok)) return this.send(ws, { t: "kicked" });
      a.ok = true;
      ws.serializeAttachment(a);
      const d = this.s.devs[a.dev];
      d.seen = Date.now();
      await this.save("devs", a.dev);
      return this.send(ws, { t: "snap", s: this.publicSnapshot(), now: Date.now() });
    }

    if (!a.ok) return;
    if (!this.authOk(a.dev, a.tok)) { a.ok = false; ws.serializeAttachment(a); return this.send(ws, { t: "kicked" }); }

    if (msg.t === "ops" && Array.isArray(msg.ops)) {
      const out = [];
      for (const op of msg.ops.slice(0, 500)) {
        if (op.oid && this.oids.includes(op.oid)) { out.push({ t: "ack", oid: op.oid }); continue; }
        const res = await this.apply(op, a.dev);
        if (op.oid) { this.oids.push(op.oid); }
        out.push(...res);
      }
      if (this.oids.length > 600) this.oids = this.oids.slice(-400);
      await this.ctx.storage.put("_oids", this.oids);
      const acks = out.filter((o) => o.t === "ack");
      const real = out.filter((o) => o.t !== "ack");
      if (real.length) this.broadcast({ t: "ops", ops: real });
      if (acks.length) this.send(ws, { t: "ops", ops: acks });
      return;
    }

    if (msg.t === "ev") {
      // reine Meldung (z. B. „Alfred hat eingekauft“), wird nicht gespeichert
      return this.broadcast({ t: "ev", ev: { ...msg.ev, by: a.dev, at: Date.now() } }, ws);
    }
    if (msg.t === "ping") return this.send(ws, { t: "pong" });
  }

  async apply(op, by) {
    const now = Date.now();
    const out = [];
    const base = { oid: op.oid, by };

    if (op.t === "put") {
      const c = op.c, id = String(op.id || "");
      if (!COLLS.includes(c) || !id || id.length > 80) return [{ t: "ack", oid: op.oid }];
      let f = sanitize(op.f);
      if (c === "devs") {
        // Geräte: eigener Name/Farbe; „removed“ darf jedes Mitglied setzen (Gerät entfernen)
        if (!this.s.devs[id]) return [{ t: "ack", oid: op.oid }];
        const allowed = id === by ? ["name", "color", "removed"] : ["removed"];
        f = pick(f, allowed);
        if (f.name !== undefined) f.name = String(f.name).slice(0, 30);
      }
      if (c === "meta") {
        if (id !== "m") return [{ t: "ack", oid: op.oid }];
        f = pick(f, ["name", "catOrder"]);
      }
      if (c === "shop" && id !== by) return [{ t: "ack", oid: op.oid }];
      const rec = (this.s[c][id] = { ...(this.s[c][id] || {}), ...f });
      if (f.del === true && !rec.delAt) rec.delAt = now;
      if (f.del === false) delete rec.delAt;
      await this.save(c, id);
      out.push({ ...base, t: "put", c, id, f: c === "devs" ? f : { ...f, ...(rec.delAt && f.del ? { delAt: rec.delAt } : {}) }, nw: !!op.nw });
      // Geräte entfernen: Verbindung des Geräts trennen
      if (c === "devs" && f.removed) {
        for (const ws of this.ctx.getWebSockets()) {
          const a = ws.deserializeAttachment();
          if (a && a.dev === id) { this.send(ws, { t: "kicked" }); a.ok = false; ws.serializeAttachment(a); }
        }
      }
      // „zuletzt geändert“ der Liste mitführen
      if (c === "items" && rec.list && this.s.lists[rec.list]) {
        const lf = { chgAt: now, chgBy: by };
        Object.assign(this.s.lists[rec.list], lf);
        await this.save("lists", rec.list);
        out.push({ t: "put", c: "lists", id: rec.list, f: lf, by });
      }
      return out;
    }

    if (op.t === "bump") {
      // Häufig gekauft: Zeitpunkt merken (nur letzte 90 Tage zählen)
      const id = String(op.id || "").slice(0, 80);
      if (!id) return [{ t: "ack", oid: op.oid }];
      const r = this.s.freq[id] || { uses: [] };
      r.uses = (r.uses || []).filter((t) => now - t < 90 * DAY).concat(now).slice(-60);
      if (op.name) r.name = String(op.name).slice(0, 60);
      delete r.del; delete r.delAt;
      this.s.freq[id] = r;
      await this.save("freq", id);
      return [{ ...base, t: "put", c: "freq", id, f: { uses: r.uses, name: r.name, del: false } }];
    }

    if (op.t === "regen") {
      const inv = String(op.invite || "");
      if (!ID_RE.test(inv)) return [{ t: "ack", oid: op.oid }];
      this.s.meta.m.invite = inv;
      await this.save("meta", "m");
      return [{ ...base, t: "put", c: "meta", id: "m", f: { invite: inv } }];
    }
    return [{ t: "ack", oid: op.oid }];
  }

  async webSocketClose(ws) { try { ws.close(); } catch (e) {} }
  async webSocketError(ws) { try { ws.close(); } catch (e) {} }
}

function sanitize(f) {
  const o = {};
  if (!f || typeof f !== "object") return o;
  for (const [k, v] of Object.entries(f)) {
    if (k === "tok" || k.startsWith("__")) continue;
    if (typeof v === "string") o[k] = v.slice(0, 500);
    else if (typeof v === "number" || typeof v === "boolean" || v === null) o[k] = v;
    else if (Array.isArray(v)) o[k] = v.slice(0, 100).map((x) => (typeof x === "string" ? x.slice(0, 100) : x));
    else if (typeof v === "object") { const s = JSON.stringify(v); if (s.length <= 2000) o[k] = JSON.parse(s); }
  }
  return o;
}
function pick(f, keys) {
  const o = {};
  for (const k of keys) if (f[k] !== undefined) o[k] = f[k];
  return o;
}
