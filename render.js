/* ==========================================================================
   Renders every page from content/content.json (edited via /admin).
   main.js waits for window.contentReady before wiring interactions.
   ========================================================================== */
(() => {
  const DRAFT_KEY = "portfolio-cms-draft";
  const page = document.body.dataset.page;
  const params = new URLSearchParams(location.search);
  const isDraft = params.get("draft") === "1";

  const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = (s = "") => String(s).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-");
  const paras = (t = "") => String(t).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const pad = (n) => String(n).padStart(2, "0");
  const isSvg = (src = "") => /\.svg(\?|$)/i.test(src);
  const arrowSm = `<span class="btn-pill__icon"><img src="assets/icon-arrow-sm.svg" alt=""><img src="assets/icon-arrow-sm.svg" alt=""></span>`;
  // keep links working inside the CMS preview
  const link = (href) => (isDraft && /\.html/.test(href) ? href.replace(/(\.html)(\?[^#]*)?/, (m, ext, q) => ext + (q ? q + "&draft=1" : "?draft=1")) : href);

  async function load() {
    if (isDraft) {
      try { const d = localStorage.getItem(DRAFT_KEY); if (d) return JSON.parse(d); } catch {}
    }
    const r = await fetch("content/content.json", { cache: "no-store" });
    return r.json();
  }

  /* media: SVG art is inlined so its hover animations work */
  const media = (src, alt = "") => (isSvg(src) ? `<img data-inline-svg src="${esc(src)}" alt="${esc(alt)}">` : `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">`);
  async function inlineSvgs() {
    await Promise.all(
      Array.from(document.querySelectorAll("img[data-inline-svg]")).map(async (img) => {
        try {
          const txt = await (await fetch(img.getAttribute("src"))).text();
          const box = document.createElement("div");
          box.innerHTML = txt.trim();
          const svg = box.querySelector("svg");
          if (!svg) return;
          svg.removeAttribute("width"); svg.removeAttribute("height");
          svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
          svg.setAttribute("role", "img");
          if (img.alt) svg.setAttribute("aria-label", img.alt);
          svg.classList.add("cover");
          img.replaceWith(svg);
        } catch {}
      })
    );
  }

  /* ---------------- shared chrome ---------------- */
  function nav(c) {
    const home = page === "home";
    const items = [
      { label: "Home", href: home ? "#top" : "index.html", key: "hero" },
      { label: "Project", href: home ? "#work" : "projects.html", key: "work" },
      { label: "About me", href: home ? "#journey" : "index.html#journey", key: "journey" },
      { label: "Playground", href: "playground.html", key: "playground" },
    ];
    const active = { home: "hero", project: "work", projects: "work", playground: "playground" }[page];
    const name = esc(c.site.name);
    document.querySelector(".nav").innerHTML = `
      <a class="nav__logo" href="${link("index.html")}" aria-label="${name} — home">${[...c.site.name].map((ch) => `<span>${esc(ch)}</span>`).join("")}</a>
      <nav class="nav__links" aria-label="Primary">
        ${items.map((i) => `<a class="nav__link${i.key === active ? " is-active" : ""}" href="${link(i.href)}" data-nav="${i.key}"><span class="roll" data-text="${i.label}">${i.label}</span></a>`).join("")}
      </nav>
      <div class="nav__right">
        <a class="btn-pill" href="${esc(c.site.resumeUrl)}" target="_blank" rel="noopener">Resume ${arrowSm}</a>
        <button class="nav__menu-btn" aria-label="Open menu" aria-expanded="false"><span></span><span></span></button>
      </div>
      ${page === "project" ? `<span class="nav__progress" aria-hidden="true"></span>` : ""}`;
    document.querySelector(".mobile-menu").innerHTML =
      items.map((i) => `<a href="${link(i.href)}">${i.label}</a>`).join("") +
      `<a href="${link(home ? "#contact" : "index.html#contact")}">Contact</a><small>psst… I reply fast.</small>`;
    document.querySelectorAll(".curtain__logo").forEach((el) => (el.textContent = c.site.name));
  }

  function footer(c) {
    const f = document.querySelector("footer");
    if (page === "home") {
      const m = `<span>${esc(c.site.marquee)}</span><i>✺</i>`;
      f.className = "footer";
      f.innerHTML = `<div class="marquee" aria-hidden="true"><div class="marquee__track">${m.repeat(4)}</div></div>
        <div class="footer__row"><p>${esc(c.site.footerNote)}</p><a href="#top" class="footer__top">Back to top ↑</a></div>`;
    } else {
      f.className = "footer footer--plain";
      f.innerHTML = `<div class="footer__row"><p>${esc(c.site.footerNote)}</p><a href="${link("index.html#contact")}">Let’s talk →</a></div>`;
    }
  }

  const published = (c) => c.projects.filter((p) => p.status !== "draft");
  const projHref = (p) => (p.status === "published" ? link(`project.html?id=${encodeURIComponent(p.id)}`) : "#");
  const cardAttrs = (p) => (p.status === "published" ? `data-cursor="View" data-transition` : `data-soon="${esc(p.title)}" data-cursor="Peek"`);

  /* ---------------- home ---------------- */
  function home(c) {
    const h = c.hero;
    const featured = published(c).filter((p) => p.featured);
    const lines = h.headline.split("\n").filter(Boolean);
    document.querySelector("main").innerHTML = `
    <section class="hero" data-chapter="hero" aria-label="Introduction">
      <div class="hero__copy">
        <p class="eyebrow">${esc(h.eyebrow)}</p>
        <h1 class="hero__title" aria-label="${esc(lines.join(" "))}">${lines.map((l) => `<span class="mask-line"><span>${esc(l)}</span></span>`).join("")}</h1>
      </div>
      <button class="hero__hit" aria-label="Say hi to ${esc(c.site.name)}" data-cursor="Say hi"></button>
      <p class="hero__hint" aria-hidden="true">${esc(h.hint)}
        <svg width="46" height="34" viewBox="0 0 46 34" fill="none"><path d="M44 3C34 4 20 9 9 27" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M5 17l3 12 11-4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></p>
      <div class="hero__side">
        <p>${esc(h.intro)}</p>
        <div class="hero__arrow" aria-hidden="true"><div class="hero__arrow-rot"><img src="assets/arrow-sticker.png" alt=""></div></div>
      </div>
      <a class="hero__scroll" href="#journey"><span class="hero__scroll-line"></span>${esc(h.scrollCue)}</a>
    </section>

    <section class="journey" id="journey" data-chapter="journey" aria-label="Experience">
      <div class="journey__col">
        <p class="eyebrow journey__eyebrow" data-reveal>${esc(c.journey.eyebrow)}</p>
        <ol class="timeline">
          ${c.journey.items.map((j) => `
          <li class="tcard" data-reveal>
            <span class="tcard__dot"></span>
            ${j.trophy ? `<img class="tcard__trophy" src="assets/trophy.png" alt="">` : ""}
            <p class="tcard__date">${esc(j.date)}</p>
            <h3 class="tcard__role">${esc(j.role)}</h3>
            ${j.desc ? `<p class="tcard__desc">${esc(j.desc)}</p>` : ""}
            ${j.meta ? `<p class="tcard__meta">${esc(j.meta)}</p>` : ""}
          </li>`).join("")}
        </ol>
      </div>
    </section>

    <section class="work" id="work" data-chapter="work" aria-label="${esc(c.work.title)}">
      <div class="chapter-head">
        <h2 class="chapter-head__title">${esc(c.work.title)}</h2>
        <p class="chapter-head__count"><span class="count" data-count="work">01</span>/${pad(featured.length)}</p>
      </div>
      <div class="cards cards--right">
        ${featured.map((p) => `
        <a class="pcard" href="${projHref(p)}" ${cardAttrs(p)}>
          <div class="pcard__media">${media(p.cover, p.title)}
            <span class="pcard__go"><img src="assets/icon-arrow-lg.svg" alt=""></span>
            ${p.badge ? `<span class="pcard__badge">${esc(p.badge)}</span>` : ""}
          </div>
          <div class="pcard__row"><h3 class="pcard__name">${esc(p.title)}</h3><p class="pcard__tags">${(p.tags || []).map((t) => `<span>${esc(t)}</span>`).join("")}</p></div>
          <p class="pcard__line">${esc(p.line)}</p>
        </a>`).join("")}
      </div>
      <div class="work__all" data-reveal><a class="btn-pill" href="${link("projects.html")}" data-transition>${esc(c.work.allLabel)} ${arrowSm}</a></div>
    </section>

    <section class="services" id="services" data-chapter="services" aria-label="${esc(c.services.title)}">
      <div class="chapter-head chapter-head--right">
        <h2 class="chapter-head__title">${esc(c.services.title)}</h2>
        <p class="chapter-head__count"><span class="count" data-count="services">01</span>/${pad(c.services.items.length)}</p>
      </div>
      <div class="cards cards--left">
        ${c.services.items.map((s) => `
        <article class="pcard scard">
          <div class="pcard__media art">${media(s.image, s.name)}</div>
          <div class="pcard__row"><h3 class="pcard__name">${esc(s.name)}</h3><p class="pcard__tags">${(s.tags || []).map((t) => `<span>${esc(t)}</span>`).join("")}</p></div>
          <p class="pcard__line">${esc(s.line)}</p>
        </article>`).join("")}
      </div>
    </section>

    <section class="numbers" data-chapter="numbers" aria-label="${esc(c.numbers.eyebrow)}">
      <p class="eyebrow" data-reveal>${esc(c.numbers.eyebrow)}</p>
      <div class="numbers__grid">
        ${c.numbers.items.map((n) => {
          const numeric = /^\d+$/.test(String(n.value).trim());
          return `<div class="stat" data-reveal>
            <p class="stat__num${numeric ? "" : " stat__num--inf"}">${numeric ? `<span data-countup="${esc(n.value)}">0</span>` : esc(n.value)}${esc(n.suffix || "")}</p>
            <p class="stat__label">${esc(n.label)}</p></div>`;
        }).join("")}
      </div>
    </section>

    <section class="contact" id="contact" data-chapter="contact" aria-label="${esc(c.contact.eyebrow)}">
      <div class="contact__intro">
        <p class="eyebrow" data-reveal>${esc(c.contact.eyebrow)}</p>
        <h2 class="contact__title" data-reveal aria-label="${esc(c.contact.title)}">${[...c.contact.title].map((ch) => (ch === " " ? "&nbsp;" : `<span>${esc(ch)}</span>`)).join("")}</h2>
        <p class="contact__lede" data-reveal>${esc(c.contact.lede)}</p>
        <button class="contact__email" type="button" data-copy-email data-cursor="Copy" data-reveal><span>${esc(c.site.email)}</span><span class="contact__email-hint">Click to copy</span></button>
        <p class="contact__where" data-reveal>${esc(c.contact.availability)}</p>
      </div>
      <div class="contact__formwrap" data-reveal>
        <div class="peek" aria-hidden="true"><img src="assets/pose-thumbsup.png" alt=""><span class="peek__bubble">${esc(c.contact.peekHello)}</span></div>
        <form class="contact__card" novalidate>
          <h3 class="contact__card-title">${esc(c.contact.formTitle)}</h3>
          <label class="field"><span>Your name</span><input name="name" type="text" placeholder="Jane Smith" autocomplete="name" required></label>
          <label class="field"><span>Email</span><input name="email" type="email" placeholder="jane@company.com" autocomplete="email" required></label>
          <label class="field"><span>Company</span><input name="company" type="text" placeholder="Acme Inc." autocomplete="organization"></label>
          <label class="field"><span>Message</span><textarea name="message" rows="4" placeholder="What are you building, and where could design help?" required></textarea></label>
          <button class="btn-pill btn-pill--dark" type="submit"><span data-submit-label>Send message</span> ${arrowSm}</button>
        </form>
      </div>
    </section>`;
  }

  /* ---------------- project detail (one template for every project) ---------------- */
  function galleryHtml(images) {
    const n = images.length;
    const cls = (i) => (n === 1 ? "shot--full" : n === 2 ? (i ? "shot--b" : "shot--a") : ["shot--full", "shot--a", "shot--b"][i % 3]);
    return `<div class="gallery">${images.map((src, i) => `<figure class="shot ${cls(i)}">${media(src)}</figure>`).join("")}</div>`;
  }
  function block(b) {
    switch (b.type) {
      case "text": return paras(b.text).map((p) => `<p data-reveal>${esc(p)}</p>`).join("");
      case "list": return `<ul data-reveal>${(b.items || []).map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
      case "quote": return `<blockquote data-reveal>${esc(b.text)}</blockquote>`;
      case "steps": return `<ol class="steps" data-reveal>${(b.items || []).map((i, k) => `<li><span>${pad(k + 1)}</span>${esc(i)}</li>`).join("")}</ol>`;
      case "gallery": return (b.images || []).length ? galleryHtml(b.images) : "";
      default: return "";
    }
  }
  function project(c) {
    const list = published(c);
    const id = params.get("id");
    const p = list.find((x) => x.id === id) || list.find((x) => x.status === "published");
    const main = document.querySelector("main");
    if (!p) { main.innerHTML = `<p style="padding:120px 50px">Project not found.</p>`; return; }
    document.title = `${p.title}${p.subtitle ? " — " + p.subtitle : ""} · ${c.site.name}`;
    const pubs = list.filter((x) => x.status === "published");
    const next = pubs.length > 1 ? pubs[(pubs.indexOf(p) + 1) % pubs.length] : null;
    const secs = (p.sections || []).map((s) => ({ ...s, sid: slug(s.heading) }));
    main.innerHTML = `
      <div class="detail-head">
        <a class="back" href="${link("projects.html")}"><span class="back__btn"><img src="assets/icon-back.svg" alt=""></span><span>Back to All Projects</span></a>
        <div class="detail-head__titles">
          <h1 class="mask-line"><span>${esc(p.title)}</span></h1>
          ${p.subtitle ? `<p class="mask-line detail-head__sub"><span>${esc(p.subtitle)}</span></p>` : ""}
        </div>
        <p class="detail-head__year">/${esc(p.year)}</p>
      </div>
      <figure class="detail-hero">${isSvg(p.heroImage || p.cover) ? media(p.heroImage || p.cover, p.title) : `<img src="${esc(p.heroImage || p.cover)}" alt="${esc(p.title)}">`}</figure>
      <div class="detail-body">
        <aside class="facts" aria-label="Project facts">
          <dl>${(p.facts || []).map((f) => `<div><dt>${esc(f.label)}</dt><dd class="${f.highlight ? "facts__award" : ""}">${esc(f.value)}</dd></div>`).join("")}</dl>
          ${secs.length > 1 ? `<nav class="toc" aria-label="On this page">${secs.map((s) => `<a href="#${s.sid}">${esc(s.heading)}</a>`).join("")}</nav>` : ""}
        </aside>
        <article class="article">
          ${secs.length ? secs.map((s) => `<section id="${s.sid}"><h2 data-reveal>${esc(s.heading)}</h2>${(s.blocks || []).map(block).join("")}</section>`).join("")
            : `<section><h2 data-reveal>Case study coming soon</h2><p data-reveal>${esc(p.line)}</p></section>`}
        </article>
      </div>
      <a class="next" href="${next && next !== p ? projHref(next) : link("projects.html")}" data-cursor="${next && next !== p ? "Next" : "All work"}">
        <span class="next__label">Up next</span>
        <span class="next__title">${esc(next && next !== p ? next.title : "See all projects")}</span>
        <img class="next__float" src="${esc(next && next !== p && !isSvg(next.cover) ? next.cover : "assets/moonbake.jpg")}" alt="" aria-hidden="true">
      </a>`;
  }

  /* ---------------- projects listing ---------------- */
  function chips(values) {
    const uniq = [...new Set(values.filter(Boolean))];
    if (uniq.length < 2) return "";
    return `<div class="chips" role="group" aria-label="Filter">
      <button class="chip is-active" data-filter="all">All</button>
      ${uniq.map((v) => `<button class="chip" data-filter="${esc(slug(v))}">${esc(v)}</button>`).join("")}</div>`;
  }
  function projects(c) {
    const list = published(c);
    const pp = c.projectsPage;
    document.querySelector("main").innerHTML = `
      <div class="listing__head">
        <div><h1 class="mask-line"><span>${esc(pp.title)}</span></h1><p class="listing__intro">${esc(pp.intro)}</p></div>
        ${chips(list.flatMap((p) => p.filters || []))}
      </div>
      <div class="grid">
        ${list.map((p, i) => `
        <a class="gcard${i % 3 === 0 ? " gcard--tall" : ""}" href="${projHref(p)}" ${cardAttrs(p)} data-kind="${esc((p.filters || []).map(slug).join(" "))}" data-reveal>
          <div class="gcard__media">${media(p.cover, p.title)}</div>
          <div class="gcard__meta"><h2>${esc(p.title)}</h2><span>${esc((p.tags || []).join(" · "))}</span></div>
          <p class="gcard__line">${esc(p.line)}</p>
        </a>`).join("")}
      </div>
      <a class="next" href="${link("index.html#contact")}" data-cursor="Say hi">
        <span class="next__label">Got a project?</span><span class="next__title">${esc(c.contact.title)}</span>
        <img class="next__float" src="assets/pose-thumbsup.png" alt="" aria-hidden="true">
      </a>`;
  }

  /* ---------------- playground gallery ---------------- */
  function playground(c) {
    const pg = c.playground;
    document.querySelector("main").innerHTML = `
      <div class="pg-head">
        <div><h1 class="mask-line"><span>${esc(pg.title)}</span></h1><p class="pg-head__intro">${esc(pg.intro)}</p></div>
        ${chips(pg.items.map((i) => i.tag))}
      </div>
      <div class="masonry" data-page-size="${Number(pg.pageSize) || 8}">
        ${pg.items.map((it, i) => `
        <figure class="tile" data-kind="${esc(slug(it.tag || ""))}" data-index="${i}" tabindex="0" role="button" aria-label="Open ${esc(it.title)}" data-cursor="Open">
          <div class="tile__media">${isSvg(it.image) ? `<img src="${esc(it.image)}" alt="${esc(it.title)}" loading="lazy">` : `<img src="${esc(it.image)}" alt="${esc(it.title)}" loading="lazy">`}</div>
          <figcaption><strong>${esc(it.title)}</strong>${it.tag ? `<span>${esc(it.tag)}</span>` : ""}</figcaption>
        </figure>`).join("")}
      </div>
      <div class="pg-more"><button class="pg-more__btn" type="button">Load More</button></div>
      <div class="lightbox" role="dialog" aria-modal="true" aria-label="Image viewer" hidden>
        <button class="lightbox__close" aria-label="Close">×</button>
        <button class="lightbox__nav lightbox__nav--prev" aria-label="Previous">←</button>
        <figure class="lightbox__stage"><img alt=""><figcaption><strong></strong><span></span><em></em></figcaption></figure>
        <button class="lightbox__nav lightbox__nav--next" aria-label="Next">→</button>
      </div>`;
  }

  window.contentReady = (async () => {
    let c;
    try { c = await load(); } catch (e) { console.error("Could not load content.json", e); return; }
    window.SITE = c;
    if (page === "home") { document.title = c.site.title; }
    const md = document.querySelector('meta[name="description"]'); if (md && c.site.description && page === "home") md.content = c.site.description;
    nav(c);
    ({ home, project, projects, playground }[page] || (() => {}))(c);
    footer(c);
    await inlineSvgs();
  })();
})();
