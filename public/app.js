// ---------- Neige ----------
(() => {
  const c = document.getElementById("snow");
  const ctx = c.getContext("2d");
  let flakes = [];
  function resize() {
    c.width = innerWidth * devicePixelRatio;
    c.height = innerHeight * devicePixelRatio;
    const n = Math.min(160, Math.floor(innerWidth / 9));
    flakes = Array.from({ length: n }, () => ({
      x: Math.random() * c.width,
      y: Math.random() * c.height,
      r: (Math.random() * 2.2 + 0.6) * devicePixelRatio,
      s: Math.random() * 0.6 + 0.3,
      d: Math.random() * Math.PI * 2,
    }));
  }
  function tick() {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (const f of flakes) {
      f.y += f.s * devicePixelRatio;
      f.d += 0.01;
      f.x += Math.sin(f.d) * 0.4 * devicePixelRatio;
      if (f.y > c.height) { f.y = -5; f.x = Math.random() * c.width; }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(tick);
  }
  addEventListener("resize", resize);
  resize();
  tick();
})();

// ---------- Helpers ----------
const $ = (id) => document.getElementById(id);
function showMsg(el, type, html) {
  el.className = `msg show ${type}`;
  el.innerHTML = html;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function post(url, body) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Erreur serveur.");
  return data;
}

// ---------- Statut + compte à rebours ----------
let target = null;
function pad(n) { return String(n).padStart(2, "0"); }
function updateCountdown() {
  if (!target) return;
  let diff = Math.max(0, target - Date.now());
  const d = Math.floor(diff / 864e5); diff -= d * 864e5;
  const h = Math.floor(diff / 36e5); diff -= h * 36e5;
  const m = Math.floor(diff / 6e4); diff -= m * 6e4;
  const s = Math.floor(diff / 1e3);
  $("cd-d").textContent = pad(d); $("cd-h").textContent = pad(h);
  $("cd-m").textContent = pad(m); $("cd-s").textContent = pad(s);
}

async function loadStatus() {
  try {
    const st = await (await fetch("/api/status")).json();
    $("count").textContent = st.count;
    $("budget").textContent = st.budget;
    $("domain").textContent = "@" + st.emailDomain;
    $("email").placeholder = $("r-email").placeholder = "prenom.nom@" + st.emailDomain;

    if (st.drawn) {
      target = new Date(st.giftDate).getTime();
      $("cd-label").textContent = "// avant la remise des cadeaux";
      $("closed").style.display = "block";
      $("register-form").style.display = "none";
      $("cta").textContent = "🔓 Découvrir ma cible";
      $("cta").href = "#cible";
      $("step-2").classList.add("active");
    } else if (st.preparing) {
      target = new Date(st.drawDate).getTime();
      $("closed").textContent = "🎲 Le tirage est en préparation : les inscriptions sont fermées. Ta cible sera bientôt disponible ici !";
      $("closed").style.display = "block";
      $("register-form").style.display = "none";
      $("step-2").classList.add("active");
    } else {
      target = new Date(st.drawDate).getTime();
      $("step-1").classList.add("active");
    }
    if (Date.now() > new Date(st.giftDate).getTime()) {
      $("step-2").classList.remove("active");
      $("step-3").classList.add("active");
    }
    updateCountdown();
  } catch {
    // Serveur injoignable (ex. fichier ouvert directement) : on garde la date par défaut.
    target = new Date("2026-12-14T12:00:00+01:00").getTime();
    $("step-1").classList.add("active");
    updateCountdown();
  }
}
setInterval(updateCountdown, 1000);
loadStatus();

// ---------- Inscription ----------
$("register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("register-btn");
  btn.disabled = true;
  try {
    const data = await post("/api/register", {
      firstName: $("firstName").value,
      lastName: $("lastName").value,
      email: $("email").value,
      wishes: $("wishes").value,
    });
    showMsg($("register-msg"), "ok",
      `🎉 Bienvenue dans l'aventure, <b>${esc(data.firstName)}</b> !<br>
       Voici ton <b>code secret</b>, note-le bien (capture d'écran, notes…) : il te servira à découvrir ta cible après le tirage.
       <div class="code-box">${esc(data.code)}</div>`);
    $("r-email").value = $("email").value;
    $("r-code").value = data.code;
    try { localStorage.setItem("santa-code", JSON.stringify({ email: $("email").value, code: data.code })); } catch {}
    e.target.reset();
    loadStatus();
  } catch (err) {
    showMsg($("register-msg"), "err", "❌ " + esc(err.message));
  } finally {
    btn.disabled = false;
  }
});

// Préremplit le formulaire « ma cible » si on s'est inscrit depuis ce navigateur.
try {
  const saved = JSON.parse(localStorage.getItem("santa-code") || "null");
  if (saved) { $("r-email").value = saved.email; $("r-code").value = saved.code; }
} catch {}

// ---------- Révélation ----------
$("reveal-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("target").classList.remove("show");
  try {
    const data = await post("/api/reveal", { email: $("r-email").value, code: $("r-code").value });
    if (!data.drawn) {
      showMsg($("reveal-msg"), "ok", `⏳ Patience ${esc(data.firstName)} ! Le tirage n'a pas encore eu lieu. Reviens le <b>lundi 14 décembre</b>.`);
      return;
    }
    $("reveal-msg").className = "msg";
    $("target-name").textContent = `${data.target.firstName} ${data.target.lastName}`;
    $("target-wishes").textContent = data.target.wishes || "Aucune idée donnée… à toi d'être créatif·ve 🎨";
    $("target").classList.add("show");
  } catch (err) {
    showMsg($("reveal-msg"), "err", "❌ " + esc(err.message));
  }
});

// ---------- Easter egg ----------
console.log(
  "%c🎅 Secret Santa Epitech%c\nmade with ❤️ by les délégués… et un petit coup de main de Claude 🤖",
  "font: bold 16px sans-serif; color: #e5232f;",
  "font: 12px monospace; color: #4d6dff;"
);

// Sur téléphone (pas de survol) : un tap sur le cœur affiche la bulle
document.querySelectorAll(".heart").forEach((h) =>
  h.addEventListener("click", () => {
    h.classList.add("show");
    clearTimeout(h._t);
    h._t = setTimeout(() => h.classList.remove("show"), 2500);
  })
);
