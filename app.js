/* Fiches du Radar : une carte à la fois, Précédente / Suivante, sommaire.
 *
 * Les fiches arrivent dans le lien lui-même, après « #d= » : du JSON compressé (deflate brut)
 * puis encodé en base64url par le Radar sur le PC. Le navigateur n'envoie jamais cette partie
 * du lien au serveur : la page ne télécharge rien et ne stocke rien ailleurs que dans l'onglet.
 * Tout texte est inséré avec textContent ; seuls les liens http(s) sont ouverts.
 */
"use strict";

(() => {
  const tg = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData !== undefined
    ? window.Telegram.WebApp : null;
  const $ = (id) => document.getElementById(id);
  const SVG = "http://www.w3.org/2000/svg";
  const FAMILIES = ["formation", "evenement", "bourse", "emploi", "financement", "appel", "autre"];
  const ICONS = {
    calendar: "M4 6.5h16V20H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4",
    pin: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z",
    wallet: "M3.5 7.5h17v12h-17zM3.5 7.5 7 4h10l3.5 3.5M15.5 13.5h2.5",
    check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.2 12.3l2.6 2.6 5-5.6",
    info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.2M12 7.8v.1",
    org: "M4 20.5h16M6 20.5V8l6-4 6 4v12.5M10 20.5v-5h4v5",
    question: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8v.1",
    external: "M13.5 4.5h6v6M19.5 4.5l-8.5 8.5M17.5 13.5v6h-13v-13h6",
    plus: "M5 6.5h14V20H5zM5 10.5h14M9 3.5v4M15 3.5v4M12 13v5M9.5 15.5h5",
  };
  const VERDICT = { compatible: ["ok", "check"], probable: ["warn", "info"], partner_required: ["info", "org"] };

  let data = null;
  let index = 0;

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function icon(name) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", ICONS[name] || ICONS.info);
    svg.append(path);
    return svg;
  }

  function safeUrl(url) {
    return typeof url === "string" && /^https?:\/\//i.test(url) ? url : null;
  }

  function openLink(url) {
    const target = safeUrl(url);
    if (!target) return;
    if (tg && typeof tg.openLink === "function") tg.openLink(target);
    else window.open(target, "_blank", "noopener,noreferrer");
  }

  function familyClass(name) {
    return "fam-" + (FAMILIES.includes(name) ? name : "autre");
  }

  function notice(text) {
    $("view").replaceChildren(el("p", "notice", text));
    $("pager").hidden = true;
  }

  // -- lecture du lien

  function rawParam() {
    const parts = [location.hash.replace(/^#/, ""), location.search.replace(/^\?/, "")];
    for (const block of parts) {
      for (const part of block.split(/[&?]/)) {
        if (part.startsWith("d=")) return decodeURIComponent(part.slice(2));
      }
    }
    try { return sessionStorage.getItem("radar-fiches"); } catch (error) { return null; }
  }

  async function decode(text) {
    let b64 = text.replace(/-/g, "+").replace(/_/g, "/");
    b64 += "=".repeat((4 - (b64.length % 4)) % 4);
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return JSON.parse(await new Response(stream).text());
  }

  // -- une carte

  function ring(score) {
    const box = el("div", "ring");
    const value = Math.max(0, Math.min(100, Number(score) || 0));
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("aria-hidden", "true");
    const track = document.createElementNS(SVG, "circle");
    track.setAttribute("class", "track");
    for (const [k, v] of [["cx", 50], ["cy", 50], ["r", 42]]) track.setAttribute(k, v);
    const arc = document.createElementNS(SVG, "circle");
    arc.setAttribute("class", "arc");
    for (const [k, v] of [["cx", 50], ["cy", 50], ["r", 42]]) arc.setAttribute(k, v);
    const length = 2 * Math.PI * 42;
    arc.setAttribute("stroke-dasharray", `${(length * value) / 100} ${length}`);
    svg.append(track, arc);
    const label = el("div", "val");
    label.append(el("strong", "", score === null || score === undefined ? "–" : score), el("small", "", "/ 100"),
      el("em", "", "PERTINENCE"));
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", `Pertinence ${score} sur 100`);
    box.append(svg, label);
    return box;
  }

  function cover(item) {
    const head = el("div", "cover " + familyClass(item.f));
    const text = el("div", "");
    const kicker = el("p", "kicker");
    kicker.append(el("b", "", "Africa Radar"), document.createTextNode(" | " + (item.k || "")));
    text.append(kicker, el("h1", "", item.t));
    if (item.pl) text.append(el("p", "place", item.pl));
    head.append(text, ring(item.s));
    return head;
  }

  function fact(name, text) {
    const li = el("li");
    li.append(icon(name), el("span", "", text));
    return li;
  }

  function box(kind, title, lines) {
    const node = el("div", "box " + kind);
    node.append(el("b", "", title));
    if (lines.length === 1) node.append(document.createTextNode("· " + lines[0]));
    else {
      const list = el("ul");
      for (const line of lines) list.append(el("li", "", line));
      node.append(list);
    }
    return node;
  }

  function why(item) {
    const details = el("details", "why");
    details.append(el("summary", "", `Pourquoi ${item.s}/100 ?`));
    const list = el("ul", "parts");
    for (const part of item.r || []) {
      const [label, points, max, reason] = part;
      const li = el("li");
      const row = el("div", "row");
      row.append(el("span", "", label), el("span", "", `${points}/${max}`));
      const meter = el("div", "meter");
      const fill = el("span");
      fill.style.width = `${Math.max(0, Math.min(100, (100 * points) / (max || 1)))}%`;
      meter.append(fill);
      li.append(row, meter);
      if (reason) li.append(el("p", "", reason));
      list.append(li);
    }
    details.append(list, el("p", "disclaimer", "Classement indicatif, pas une prédiction d'admission."));
    return details;
  }

  function button(cls, iconName, label, url) {
    const node = el("button", "btn " + cls);
    node.type = "button";
    node.append(icon(iconName), el("span", "", label));
    node.addEventListener("click", () => openLink(url));
    return node;
  }

  function card(item, number) {
    const article = el("article", "card");
    article.setAttribute("aria-label", `Fiche ${number} : ${item.t}`);
    article.append(cover(item));

    const body = el("div", "body");
    const [tone, mark] = VERDICT[item.e] || ["warn", "question"];
    const verdict = el("p", "verdict " + tone);
    verdict.append(icon(mark), el("span", "", item.h || "Accès à vérifier"));
    body.append(verdict);

    const facts = el("ul", "facts");
    for (const line of item.d || []) facts.append(fact("calendar", line));
    if (item.w) facts.append(fact("pin", item.w));
    if (item.m) facts.append(fact("wallet", item.m));
    if (item.o) facts.append(fact("org", item.o));
    body.append(facts);

    if (item.x) {
      const excerpt = el("p", "excerpt");
      if (item.l === "en") excerpt.append(el("span", "lang", "Annonce en anglais"));
      if (item.l === "mixed") excerpt.append(el("span", "lang", "Français et anglais"));
      excerpt.append(document.createTextNode(item.x));
      body.append(excerpt);
    }
    if (item.th && item.th.length) {
      const themes = el("ul", "themes");
      themes.setAttribute("aria-label", "Thèmes repérés");
      for (const topic of item.th) themes.append(el("li", "", topic));
      body.append(themes);
    }
    if (item.p && item.p.length) body.append(box("prepare", "À prévoir", item.p));
    if (item.q && item.q.length) body.append(box("verify", "À vérifier", item.q));
    if (item.s !== null && item.s !== undefined && item.r && item.r.length) body.append(why(item));

    const source = el("div", "source");
    source.append(el("span", "", "Source : " + (item.src || "")), el("span", "", item.c || ""));
    body.append(source);
    article.append(body);

    const actions = el("div", "actions");
    if (safeUrl(item.u)) actions.append(button("official", "external", "Voir le site officiel", item.u));
    if (safeUrl(item.a)) actions.append(button("", "external", "Candidater", item.a));
    if (safeUrl(item.g)) actions.append(button("calendar", "plus", "Ajouter à Google Agenda", item.g));
    article.append(actions);
    return article;
  }

  // -- navigation

  function show(next, direction) {
    const items = data.items;
    index = Math.max(0, Math.min(items.length - 1, next));
    const number = (data.from || 1) + index;
    const node = card(items[index], number);
    if (direction) node.classList.add(direction > 0 ? "enter-next" : "enter-prev");
    const hint = el("p", "hint",
      `🔖 Enregistrer · ⏰ Me rappeler · 🙈 Masquer : boutons « ${number} » sous le message « Voir les fiches », dans Telegram.`);
    $("view").replaceChildren(node, hint);
    $("count").textContent = `${number} / ${data.total || items.length}`;
    $("count").setAttribute("aria-label", `Fiche ${number} sur ${data.total || items.length}, ouvrir le sommaire`);
    $("prev").disabled = index === 0;
    $("next").disabled = index === items.length - 1;
    $("pager").hidden = false;
    try { sessionStorage.setItem("radar-index", String(index)); } catch (error) { /* onglet privé */ }
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }

  function openSummary() {
    const list = $("summary-list");
    list.replaceChildren();
    data.items.forEach((item, i) => {
      const li = el("li");
      const choose = el("button", familyClass(item.f));
      choose.type = "button";
      if (i === index) choose.setAttribute("aria-current", "true");
      const title = el("span", "ttl");
      title.append(el("span", "name", item.t), el("small", "", [item.k, item.d && item.d[0]].filter(Boolean).join(" · ")));
      choose.append(el("span", "sq", (data.from || 1) + i), title, el("span", "sc", item.s ?? "–"));
      choose.addEventListener("click", () => {
        $("summary").close();
        show(i, i - index);
      });
      li.append(choose);
      list.append(li);
    });
    $("summary").showModal();
  }

  function wire() {
    $("prev").addEventListener("click", () => show(index - 1, -1));
    $("next").addEventListener("click", () => show(index + 1, 1));
    $("count").addEventListener("click", openSummary);
    $("summary-close").addEventListener("click", () => $("summary").close());
    $("summary").addEventListener("click", (event) => { if (event.target === $("summary")) $("summary").close(); });
    document.addEventListener("keydown", (event) => {
      if (!data || $("summary").open) return;
      if (event.key === "ArrowLeft") show(index - 1, -1);
      if (event.key === "ArrowRight") show(index + 1, 1);
    });
    let start = null;
    $("view").addEventListener("touchstart", (event) => {
      const touch = event.changedTouches[0];
      start = { x: touch.clientX, y: touch.clientY };
    }, { passive: true });
    $("view").addEventListener("touchend", (event) => {
      if (!start) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 70 && Math.abs(dy) < 60) show(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  function theme() {
    const dark = tg ? tg.colorScheme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }

  async function main() {
    theme();
    if (tg) {
      tg.ready();
      tg.expand();
      tg.onEvent("themeChanged", theme);
    } else {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", theme);
    }
    wire();
    const raw = rawParam();
    if (!raw) {
      notice("Ouvre cette page avec le bouton « Voir les fiches » d'un message du Radar, dans Telegram.");
      return;
    }
    if (typeof DecompressionStream !== "function") {
      notice("Ton application est trop ancienne pour lire ces fiches : mets à jour Telegram "
        + "(et, sur Android, « Android System WebView »), puis rouvre le bouton.");
      return;
    }
    try {
      data = await decode(raw);
      if (data.v !== 1 || !Array.isArray(data.items) || !data.items.length) throw new Error("format");
    } catch (error) {
      notice("Ce lien est incomplet ou abîmé. Rouvre-le depuis le bouton du message dans Telegram.");
      return;
    }
    try { sessionStorage.setItem("radar-fiches", raw); } catch (error) { /* onglet privé */ }
    $("day").textContent = data.day || "";
    let saved = 0;
    try { saved = Number(sessionStorage.getItem("radar-index")) || 0; } catch (error) { saved = 0; }
    show(saved < data.items.length ? saved : 0, 0);
  }

  main();
})();
