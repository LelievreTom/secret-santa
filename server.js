// Secret Santa Epitech — serveur Node.js sans dépendance.
// Lancer : node server.js   (ou ADMIN_KEY=monsecret PORT=3000 node server.js)

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || "change-moi";
const EMAIL_DOMAIN = (process.env.EMAIL_DOMAIN || "epitech.eu").toLowerCase();
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "data.json");
const PUBLIC_DIR = path.join(__dirname, "public");

const CONFIG = {
  budget: process.env.BUDGET || "10 €",
  drawDate: process.env.DRAW_DATE || "2026-12-14T12:00:00+01:00",
  giftDate: process.env.GIFT_DATE || "2026-12-21T12:00:00+01:00",
  emailDomain: EMAIL_DOMAIN,
};

if (ADMIN_KEY === "change-moi") {
  console.warn("⚠️  ADMIN_KEY non défini : la clé admin par défaut est « change-moi ». Change-la avant de mettre en ligne !");
}

// ---------- Stockage ----------
function load() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return { participants: [], drawn: false, drawnAt: null };
  }
}
let db = load();
function save() {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

// ---------- Utilitaires ----------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 20_000) {
        reject(new Error("too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error("bad json")); }
    });
  });
}

const clean = (v, max) => String(v ?? "").trim().slice(0, max);
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
function newCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I
  let s = "";
  for (const b of crypto.randomBytes(6)) s += alphabet[b % alphabet.length];
  return "XMAS-" + s;
}
function isAdmin(req) {
  return safeEqual(req.headers["x-admin-key"] || "", ADMIN_KEY);
}

// Tirage : on mélange puis chacun offre au suivant (un seul grand cercle, personne ne se tire soi-même).
// Le tirage se fait en 2 temps : un brouillon (db.draft, visible seulement dans l'admin et modifiable),
// puis la publication qui le rend visible aux participants.
function randomDraft() {
  const list = db.participants.slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  const draft = {};
  list.forEach((p, i) => (draft[p.id] = list[(i + 1) % list.length].id));
  return draft;
}

// Vérifie qu'un tirage est valide : chaque inscrit offre à exactement une personne,
// reçoit exactement un cadeau, et personne ne s'offre à soi-même.
function validateDraft(draft) {
  const ids = new Set(db.participants.map((p) => p.id));
  const name = (id) => { const p = db.participants.find((q) => q.id === id); return p ? `${p.firstName} ${p.lastName}` : "?"; };
  if (!draft || typeof draft !== "object") return "Tirage invalide.";
  const givers = Object.keys(draft);
  if (givers.length !== ids.size || givers.some((g) => !ids.has(g))) return "Le tirage ne correspond plus à la liste des inscrits.";
  const received = new Map();
  for (const g of givers) {
    const t = draft[g];
    if (!ids.has(t)) return `Cible inconnue pour ${name(g)}.`;
    if (t === g) return `${name(g)} ne peut pas s'offrir un cadeau à soi-même.`;
    if (received.has(t)) return `${name(t)} reçoit 2 cadeaux (de ${name(received.get(t))} et de ${name(g)}).`;
    received.set(t, g);
  }
  return null;
}

// ---------- API ----------
async function api(req, res, url) {
  const route = `${req.method} ${url.pathname}`;

  if (route === "GET /api/status") {
    return send(res, 200, { count: db.participants.length, drawn: db.drawn, preparing: !db.drawn && !!db.draft, ...CONFIG });
  }

  if (route === "POST /api/register") {
    if (db.drawn) return send(res, 409, { error: "Le tirage a déjà eu lieu, les inscriptions sont fermées." });
    if (db.draft) return send(res, 409, { error: "Le tirage est en préparation, les inscriptions sont fermées." });
    const b = await readBody(req);
    const firstName = clean(b.firstName, 40);
    const lastName = clean(b.lastName, 40);
    const email = clean(b.email, 120).toLowerCase();
    const wishes = clean(b.wishes, 600);
    if (!firstName || !lastName) return send(res, 400, { error: "Prénom et nom obligatoires." });
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || !email.endsWith("@" + EMAIL_DOMAIN)) {
      return send(res, 400, { error: `Utilise ton adresse @${EMAIL_DOMAIN}.` });
    }
    if (db.participants.some((p) => p.email === email)) {
      return send(res, 409, { error: "Cette adresse est déjà inscrite." });
    }
    const p = {
      id: crypto.randomUUID(),
      firstName, lastName, email, wishes,
      code: newCode(),
      createdAt: new Date().toISOString(),
      giftTo: null,
    };
    db.participants.push(p);
    save();
    return send(res, 201, { code: p.code, firstName });
  }

  if (route === "POST /api/reveal") {
    const b = await readBody(req);
    const email = clean(b.email, 120).toLowerCase();
    const code = clean(b.code, 20).toUpperCase();
    const me = db.participants.find((p) => p.email === email);
    if (!me || !safeEqual(me.code, code)) return send(res, 403, { error: "Adresse ou code secret incorrect." });
    if (!db.drawn || !me.giftTo) return send(res, 200, { drawn: false, firstName: me.firstName });
    const t = db.participants.find((p) => p.id === me.giftTo);
    return send(res, 200, {
      drawn: true,
      firstName: me.firstName,
      target: { firstName: t.firstName, lastName: t.lastName, wishes: t.wishes },
    });
  }

  // ----- Admin -----
  if (url.pathname.startsWith("/api/admin/")) {
    if (!isAdmin(req)) return send(res, 401, { error: "Clé admin invalide." });

    if (route === "GET /api/admin/participants") {
      let pairs = null;
      if (db.drawn) pairs = Object.fromEntries(db.participants.map((p) => [p.id, p.giftTo]));
      else if (db.draft) pairs = db.draft;
      return send(res, 200, {
        drawn: db.drawn,
        drawnAt: db.drawnAt,
        preparing: !db.drawn && !!db.draft,
        pairs,
        participants: db.participants.map(({ id, firstName, lastName, email, wishes, code, createdAt }) =>
          ({ id, firstName, lastName, email, wishes, code, createdAt })),
      });
    }
    // Génère (ou régénère) un brouillon de tirage, invisible pour les participants.
    if (route === "POST /api/admin/draw") {
      if (db.drawn) return send(res, 409, { error: "Tirage déjà publié. Annule-le d'abord pour le refaire." });
      if (db.participants.length < 3) return send(res, 400, { error: "Il faut au moins 3 participants." });
      db.draft = randomDraft();
      save();
      return send(res, 200, { ok: true, count: db.participants.length });
    }
    // Enregistre un brouillon modifié à la main.
    if (route === "POST /api/admin/draft") {
      if (db.drawn) return send(res, 409, { error: "Tirage déjà publié. Annule-le d'abord pour le modifier." });
      if (!db.draft) return send(res, 409, { error: "Aucun tirage en préparation." });
      const b = await readBody(req);
      const err = validateDraft(b.pairs);
      if (err) return send(res, 400, { error: err });
      db.draft = b.pairs;
      save();
      return send(res, 200, { ok: true });
    }
    // Publie le brouillon : les participants peuvent alors découvrir leur cible.
    if (route === "POST /api/admin/publish") {
      if (db.drawn) return send(res, 409, { error: "Tirage déjà publié." });
      const err = validateDraft(db.draft);
      if (err) return send(res, 400, { error: err });
      db.participants.forEach((p) => (p.giftTo = db.draft[p.id]));
      db.drawn = true;
      db.drawnAt = new Date().toISOString();
      db.draft = null;
      save();
      return send(res, 200, { ok: true, count: db.participants.length });
    }
    // Annule le tirage (brouillon ou publié) et rouvre les inscriptions.
    if (route === "POST /api/admin/reset-draw") {
      db.participants.forEach((p) => (p.giftTo = null));
      db.drawn = false;
      db.drawnAt = null;
      db.draft = null;
      save();
      return send(res, 200, { ok: true });
    }
    if (route === "POST /api/admin/remove") {
      if (db.drawn) return send(res, 409, { error: "Impossible de retirer quelqu'un après le tirage (annule le tirage d'abord)." });
      const b = await readBody(req);
      const before = db.participants.length;
      db.participants = db.participants.filter((p) => p.id !== b.id);
      if (db.participants.length === before) return send(res, 404, { error: "Participant introuvable." });
      if (db.draft) db.draft = db.participants.length >= 3 ? randomDraft() : null; // la liste a changé : on refait le brouillon
      save();
      return send(res, 200, { ok: true, redrafted: !!db.draft });
    }
  }

  return send(res, 404, { error: "Route inconnue." });
}

// ---------- Fichiers statiques ----------
function serveStatic(res, pathname) {
  if (pathname === "/") pathname = "/index.html";
  if (pathname === "/admin") pathname = "/admin.html";
  const file = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("404"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    try {
      if (url.pathname.startsWith("/api/")) return await api(req, res, url);
      serveStatic(res, decodeURIComponent(url.pathname));
    } catch (e) {
      send(res, 400, { error: "Requête invalide." });
    }
  })
  .listen(PORT, () => console.log(`🎅 Secret Santa Epitech sur http://localhost:${PORT}  (admin : /admin)`));
