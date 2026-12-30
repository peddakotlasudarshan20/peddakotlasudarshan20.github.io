"use strict";

// Contact form delivery (EmailJS). These are public identifiers, not secrets.
const MAIL = { service_id: "service_m41286a", template_id: "template_1idwrdx", user_id: "pEMZnKQd0GYVXJw3V" };
const INBOX = "sudarshanpeddakotla@gmail.com";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/* World switch */
const worldInputs = $$('input[name="world"]');
function setWorld(w) {
  root.dataset.world = w;
  worldInputs.forEach(i => { i.checked = i.value === w; });
  try { localStorage.setItem("world", w); } catch {}
  if (window.portfolioScene) window.portfolioScene.world(w); else root.dataset.sky = w;
}
worldInputs.forEach(i => i.addEventListener("change", () => setWorld(i.value)));
setWorld(root.dataset.world);

/* Menu on small screens */
const menuBtn = $("#menuBtn"), nav = $("#nav");
const setMenu = open => { menuBtn.setAttribute("aria-expanded", open); nav.classList.toggle("open", open); };
menuBtn.addEventListener("click", () => setMenu(menuBtn.getAttribute("aria-expanded") !== "true"));
nav.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
addEventListener("keydown", e => { if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); menuBtn.focus(); } });

/* Scroll: drives the 3D camera, the folding screen and the skill tags */
const intro = $("#stage"), beats = $$(".beat");
const hero = $("#top"), contact = $("#contact"), screen = $("#screen"), ropes = $$(".rope");
let ticking = false, lastY = scrollY, swing = 0;
function onScroll() {
  ticking = false;
  const vh = innerHeight, h = hero.getBoundingClientRect(), c = contact.getBoundingClientRect();
  const heroSeen = h.bottom > 0, contactSeen = c.top < vh;
  const s = window.portfolioScene;
  if (s) {
    s.live(heroSeen || contactSeen);
    const p = contactSeen && !heroSeen ? 1 : Math.min(1, Math.max(0, -h.top / Math.max(1, h.height - vh * 0.4)));
    s.scroll(p);
  }
  const j = Math.min(1, Math.max(0, -h.top / Math.max(1, h.height - vh)));
  intro.classList.toggle("away", j > 0.1);
  beats.forEach(x => x.classList.toggle("on", j >= +x.dataset.from && j < +x.dataset.to));
  const b = screen.getBoundingClientRect();
  const open = calm.matches ? 1 : Math.min(1, Math.max(0, (vh - b.top) / (vh * 0.75)));
  screen.style.setProperty("--fold", (72 - 50 * open).toFixed(1) + "deg");
  swing = Math.max(-16, Math.min(16, (scrollY - lastY) * 0.35)); lastY = scrollY;
  if (!calm.matches) ropes.forEach(r => r.style.setProperty("--swing", swing.toFixed(1) + "deg"));
  clearTimeout(onScroll.t); onScroll.t = setTimeout(() => ropes.forEach(r => r.style.setProperty("--swing", "0deg")), 90);
}
const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } };
addEventListener("scroll", queue, { passive: true });
addEventListener("resize", queue);
addEventListener("sceneready", () => { window.portfolioScene.world(root.dataset.world); queue(); });
queue();

/* Click the scenery */
for (const s of [hero, contact]) s.addEventListener("click", e => {
  if (!e.target.closest("a, button, .facts, .beat, .card")) window.portfolioScene?.touch(e.clientX, e.clientY);
});

/* Sections come in as they are reached */
if (!calm.matches) {
  const groups = [["h2", 0], [".lead-project > div > *", 70], [".path li", 90], [".row", 80], [".three li", 45], [".ways li", 60], ["#form > label", 50]];
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
  }), { rootMargin: "0px 0px -8% 0px" });
  groups.forEach(([sel, step]) => $$("main .sheet " + sel + ", main .card " + sel).forEach(el => {
    const i = [...el.parentElement.children].indexOf(el);
    el.classList.add("rv"); el.style.setProperty("--wait", Math.min(i * step, 500) + "ms"); seen.observe(el);
  }));
}

/* Current section in the menu */
const links = $$('#nav a[href^="#"]');
const spy = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) links.forEach(a => a.toggleAttribute("aria-current", a.hash === "#" + e.target.id));
}), { rootMargin: "-45% 0px -50% 0px" });
$$("main > section").forEach(s => spy.observe(s));

/* Folding screen of projects */
const panels = $$(".panel");
function openPanel(p) {
  panels.forEach(x => { const on = x === p; x.classList.toggle("open", on); $("button", x).setAttribute("aria-expanded", on); });
}
panels.forEach(p => p.addEventListener("click", e => { if (!e.target.closest("a")) openPanel(p); }));
openPanel(panels[0]);

/* Tilt on the featured project */
const tilt = $("#tilt");
if (matchMedia("(hover: hover)").matches) {
  tilt.addEventListener("pointermove", e => {
    if (calm.matches) return;
    const r = tilt.getBoundingClientRect();
    tilt.style.setProperty("--ry", ((e.clientX - r.left) / r.width - 0.5) * 16 + "deg");
    tilt.style.setProperty("--rx", (0.5 - (e.clientY - r.top) / r.height) * 12 + "deg");
  });
  tilt.addEventListener("pointerleave", () => { tilt.style.removeProperty("--rx"); tilt.style.removeProperty("--ry"); });
}

/* Contact form */
const form = $("#form"), status = $("#status"), send = $("#send");
const say = (kind, text) => { status.className = kind; status.textContent = text; };
form.addEventListener("submit", async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  if (d.website) return; // filled in only by bots
  delete d.website;
  d.subject = d.subject || "Message from your portfolio";
  send.disabled = true; send.textContent = "Sending…"; say("", "");
  try {
    const r = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...MAIL, template_params: { ...d, from_name: d.name, from_email: d.email, reply_to: d.email } }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(await r.text());
    form.reset(); say("ok", "Message sent. Thank you, I will reply by email.");
  } catch (err) {
    console.warn("Contact form:", err);
    say("bad", "The message could not be sent from this page. ");
    const a = document.createElement("a");
    a.href = `mailto:${INBOX}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(`${d.message}\n\n${d.name}\n${d.email}`)}`;
    a.textContent = "Send it from your email app instead";
    status.append(a, ". Your text is kept.");
  }
  send.disabled = false; send.textContent = "Send message";
});
$("#copy").addEventListener("click", async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(INBOX); b.textContent = "Copied"; } catch { b.textContent = "Press Ctrl+C on the address"; }
  setTimeout(() => { b.textContent = "Copy address"; }, 2000);
});

/* Quick answers: replies come from the facts on this page, no server needed */
const ANSWERS = [
  [/resonance/i, "Resonance is a team project: a research collaboration platform with skill matching, project workspaces and chat. It has a Next.js website, a Java and Spring Boot REST API, PostgreSQL, and automated tests with JUnit and Playwright.", "#projects"],
  [/project|built|build|portfolio|github|work sample/i, "Sudarshan is building Resonance with a team, and has built a student attendance and grading system, an online voting system, a RAG chatbot, Mind Bloom, FLAMES and Bandi.", "#projects"],
  [/intern|experience|work|job|l&t|codeon|company/i, "Diploma Engineer Trainee at L&T (Aug to Oct 2026), an AWS DevOps internship (May to Jun 2026), Web Development and UI/UX Intern at Codeon Technologies (May to Nov 2025), and Python Programming Intern at AP Skill Development (May to Jun 2025).", "#experience"],
  [/skill|stack|tech|language|java|python|react|aws|docker|database/i, "Java, Python, C, JavaScript, TypeScript and SQL. On the web: React, Next.js, Node.js, Express and Spring Boot. Databases: MongoDB, PostgreSQL, Firebase, Supabase and SQLite. Tools include Docker, AWS and CI/CD.", "#skills"],
  [/stud|educat|college|degree|diploma|mark|score|percent|rank|cgpa|b\.?tech/i, "Second-year B.Tech in Computer Science and Engineering at MITS, Madanapalle (2026 to 2029), after a Diploma in Computer Engineering with 95.45% and first rank in the 4th and 6th semesters.", "#experience"],
  [/certif|course|award|activit|nss|club/i, "Certificates cover full stack development, responsive web design, Python, AWS DevOps, AWS Cloud Practitioner, cloud computing and AI. Sudarshan also coordinates the MITS Web Club.", "#certificates"],
  [/resume|cv/i, "The resume is a one-page PDF, dated December 2026.", "assets/Peddakotla_Sudarshan_Resume.pdf"],
  [/contact|email|hire|reach|message|available|linkedin|call|phone/i, `Write to ${INBOX} or use the contact form.`, "#contact"],
  [/where|location|live|based|city/i, "Dharmavaram, Andhra Pradesh, India.", "#contact"],
  [/^(hi|hello|hey|namaste)\b/i, "Hello! Ask about projects, experience, skills, education or how to get in touch.", null],
];
const chat = $("#chat"), log = $("#log"), ask = $("#ask");
function bubble(cls, text, href) {
  const p = document.createElement("p"); p.className = cls; p.textContent = text;
  if (href) {
    const a = document.createElement("a"); a.href = href; a.textContent = href.endsWith(".pdf") ? "Open the resume" : "Show me";
    if (href.endsWith(".pdf")) { a.target = "_blank"; a.rel = "noopener"; } else a.addEventListener("click", () => chat.close());
    p.append(" ", a);
  }
  log.append(p); log.scrollTop = log.scrollHeight;
}
function answer(q) {
  bubble("me", q);
  const hit = ANSWERS.find(([re]) => re.test(q));
  hit ? bubble("it", hit[1], hit[2]) : bubble("it", "That is not covered here. Sudarshan can answer it directly.", "#contact");
}
$$("[data-chat]").forEach(b => b.addEventListener("click", () => { chat.showModal(); $("input", ask).focus(); }));
$("#chatClose").addEventListener("click", () => chat.close());
chat.addEventListener("click", e => { if (e.target === chat) chat.close(); });
$$("[data-q]").forEach(b => b.addEventListener("click", () => answer(b.dataset.q)));
ask.addEventListener("submit", e => { e.preventDefault(); const i = $("input", ask), q = i.value.trim(); if (q) { answer(q); i.value = ""; } });

$("#year").textContent = new Date().getFullYear();
