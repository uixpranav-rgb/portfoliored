/* ==========================================================================
   Pranav — Portfolio interactions
   Content (email, resume, copy) lives in content/content.json — edit it at /admin.
   ========================================================================== */
(window.contentReady || Promise.resolve()).then(() => {
  const SITE = window.SITE || { site: {}, hero: {}, contact: {} };
  const CONFIG = { email: SITE.site.email || "", resumeUrl: SITE.site.resumeUrl || "" };

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const body = document.body;

  /* ---------- toast ---------- */
  const toastEl = $(".toast");
  let toastTimer;
  function toast(html, ms = 2600) {
    if (!toastEl) return;
    toastEl.innerHTML = html;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-on"), ms);
  }

  /* ---------- page curtain ---------- */
  const curtain = $(".curtain");
  const reveal = () => setTimeout(() => {
    curtain && curtain.classList.add("is-out");
    body.classList.add("is-ready");
  }, 30);
  // lift the curtain once fonts + the first visible image are ready (not every image)
  const firstImg = $(".pose[data-pose='thumbsup'], .detail-hero img, .gcard img, .tile img");
  Promise.race([
    Promise.all([
      document.fonts ? document.fonts.ready : Promise.resolve(),
      firstImg && !firstImg.complete ? new Promise((r) => { firstImg.onload = firstImg.onerror = r; }) : Promise.resolve(),
    ]),
    new Promise((r) => setTimeout(r, 1800)),
  ]).then(reveal);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && curtain) { curtain.classList.remove("is-in"); curtain.classList.add("is-out"); }
  });

  // honour #hash on arrival (content renders after the browser's own jump)
  if (location.hash.length > 1) {
    const t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (t) setTimeout(() => scrollTo({ top: t.getBoundingClientRect().top + scrollY, behavior: "auto" }), 60);
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank") return;
    const href = a.getAttribute("href");
    if (href.startsWith("#")) {
      if (href === "#") return;
      const target = href === "#top" ? document.documentElement : document.getElementById(href.slice(1));
      if (target) {
        e.preventDefault();
        closeMenu();
        const y = href === "#top" ? 0 : target.getBoundingClientRect().top + scrollY;
        scrollTo({ top: y, behavior: reduced ? "auto" : "smooth" });
      }
      return;
    }
    const url = new URL(a.href, location.href);
    if (url.origin === location.origin && !reduced && curtain) {
      e.preventDefault();
      curtain.classList.remove("is-out");
      curtain.classList.add("is-in");
      setTimeout(() => (location.href = a.href), 650);
    }
  });

  /* ---------- mobile menu ---------- */
  const menuBtn = $(".nav__menu-btn");
  function closeMenu() {
    body.classList.remove("menu-open");
    menuBtn && menuBtn.setAttribute("aria-expanded", "false");
  }
  menuBtn && menuBtn.addEventListener("click", () => {
    const open = body.classList.toggle("menu-open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });

  /* ---------- custom cursor ---------- */
  const cursor = $(".cursor");
  if (cursor && finePointer && !reduced) {
    const label = $(".cursor__label", cursor);
    let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
    addEventListener("mousemove", (e) => { x = e.clientX; y = e.clientY; cursor.classList.add("is-visible"); }, { passive: true });
    document.addEventListener("mouseleave", () => cursor.classList.remove("is-visible"));
    (function loop() {
      cx += (x - cx) * 0.22; cy += (y - cy) * 0.22;
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      requestAnimationFrame(loop);
    })();
    document.addEventListener("mouseover", (e) => {
      const t = e.target.closest("[data-cursor], a, button, input, textarea");
      const txt = t && t.dataset.cursor;
      cursor.classList.toggle("has-label", !!txt);
      cursor.classList.toggle("is-hover", !!t && !txt);
      if (txt) label.textContent = txt;
    });
  }

  /* ---------- reveal on scroll ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
    });
  }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
  const observeReveals = (root = document) => $$("[data-reveal], .pcard, .stat, .shot, .tile", root).forEach((el) => io.observe(el));
  observeReveals();

  /* ---------- case-study table of contents ---------- */
  const tocLinks = $$(".toc a");
  if (tocLinks.length) {
    const tio = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) tocLinks.forEach((a) => a.classList.toggle("is-active", a.getAttribute("href") === "#" + en.target.id));
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    $$(".article section[id]").forEach((s) => tio.observe(s));
  }

  /* ---------- "coming soon" project cards ---------- */
  $$("[data-soon]").forEach((card) => {
    card.addEventListener("click", (e) => {
      e.preventDefault();
      const to = $("#contact") ? "#contact" : "index.html#contact";
      toast(`<b>Almost!</b> The ${card.dataset.soon} case study is still in the oven. <a href="${to}" style="text-decoration:underline">Ask me about it →</a>`, 3600);
    });
  });

  /* ---------- copy email ---------- */
  $$("[data-copy-email]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(CONFIG.email); toast("<b>Copied!</b> Talk soon."); }
      catch { location.href = `mailto:${CONFIG.email}`; }
    });
  });

  /* ======================================================================
     LANDING — character choreography
     ====================================================================== */
  const char = $(".char");
  if (char && $(".hero")) initLanding();

  function initLanding() {
    const POSES = { hero: "thumbsup", journey: "dreamy", work: "thinking", services: "chin", numbers: "chin", contact: "chin" };
    const chapters = $$("[data-chapter]", $("main"));
    const navLinks = $$("[data-nav]");
    const hero = $(".hero");
    const bubble = $(".char__bubble");
    const bubbleText = $(".char__bubble span");
    let chapter = "hero";
    let override = null, overrideTimer, bubbleTimer;

    function setPose() { char.dataset.pose = override || POSES[chapter]; }

    /* ---- click the character: he reacts ---- */
    const LINES = (SITE.hero.reactions || []).filter(Boolean);
    if (!LINES.length) LINES.push("Hi!");
    const REACT = ["thinking", "chin", "dreamy"];
    let lineIdx = 0;
    function greet() {
      hero.classList.add("is-greeted");
      override = REACT[lineIdx % REACT.length];
      bubbleText.textContent = LINES[lineIdx % LINES.length];
      lineIdx++;
      setPose();
      char.classList.remove("is-boing"); void char.offsetWidth; char.classList.add("is-boing");
      bubble.classList.add("is-on");
      clearTimeout(overrideTimer); clearTimeout(bubbleTimer);
      overrideTimer = setTimeout(() => { override = null; setPose(); }, 1500);
      bubbleTimer = setTimeout(() => bubble.classList.remove("is-on"), 2600);
    }
    $(".hero__hit").addEventListener("click", greet);

    /* ---- mouse parallax: he leans toward the cursor ---- */
    let mx = 0, my = 0, tx = 0, ty = 0;
    const move = $(".char__move");
    const heroCopy = $(".hero__copy");
    if (finePointer && !reduced) {
      addEventListener("mousemove", (e) => {
        tx = (e.clientX / innerWidth) * 2 - 1;
        ty = (e.clientY / innerHeight) * 2 - 1;
      }, { passive: true });
    }

    /* ---- per-frame scroll work ---- */
    const timeline = $(".timeline");
    const tcards = $$(".tcard");
    const counters = {
      work: { el: $('[data-count="work"]'), cards: $$(".work .pcard"), cur: 1 },
      services: { el: $('[data-count="services"]'), cards: $$(".services .pcard"), cur: 1 },
    };
    const allCards = $$(".cards .pcard");
    const isMobile = () => innerWidth <= 900;

    function onFrame() {
      const vh = innerHeight;
      let next = chapters[0].dataset.chapter;
      for (const s of chapters) if (s.getBoundingClientRect().top <= vh * 0.55) next = s.dataset.chapter;
      if (next !== chapter) {
        chapter = next;
        body.dataset.chapter = chapter;
        setPose();
        navLinks.forEach((l) => l.classList.toggle("is-active", l.dataset.nav === (chapter === "services" ? "work" : chapter)));
        bubble.classList.remove("is-on");
      }

      mx += (tx - mx) * 0.06; my += (ty - my) * 0.06;
      move.style.transform = `translate3d(${mx * 16}px, ${my * 10}px, 0) rotate(${mx * 1.6}deg)`;
      if (heroCopy) heroCopy.style.transform = `translate3d(${mx * -8}px, ${my * -5}px, 0)`;

      if (timeline) {
        const r = timeline.getBoundingClientRect();
        const fill = clamp((vh * 0.6 - r.top) / r.height, 0, 1);
        timeline.style.setProperty("--fill", fill.toFixed(3));
        tcards.forEach((c) => c.classList.toggle("is-lit", c.getBoundingClientRect().top < vh * 0.6));
      }

      if (!isMobile() && !reduced) {
        allCards.forEach((c) => {
          const top = c.getBoundingClientRect().top;
          const t = clamp((vh - top) / (vh * 0.55), 0, 1);
          c.style.setProperty("--t", t.toFixed(3));
        });
      }
      for (const key in counters) {
        const k = counters[key];
        if (!k.el) continue;
        let idx = 1;
        k.cards.forEach((c, i) => { if (c.getBoundingClientRect().top < vh * 0.5) idx = i + 1; });
        if (idx !== k.cur) {
          k.cur = idx;
          k.el.textContent = String(idx).padStart(2, "0");
          k.el.classList.remove("is-flip"); void k.el.offsetWidth; k.el.classList.add("is-flip");
        }
      }
      requestAnimationFrame(onFrame);
    }
    requestAnimationFrame(onFrame);

    /* ---- numbers count-up ---- */
    const nio = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target, end = +el.dataset.countup;
        nio.unobserve(el);
        if (reduced) { el.textContent = end; return; }
        const t0 = performance.now(), dur = 1400;
        (function tick(now) {
          const p = clamp((now - t0) / dur, 0, 1);
          el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(tick);
        })(t0);
      });
    }, { threshold: 0.6 });
    $$("[data-countup]").forEach((el) => nio.observe(el));

    /* ---- contact: peeking character + mailto composer ---- */
    const wrap = $(".contact__formwrap");
    const form = $(".contact__card");
    const peekBubble = $(".peek__bubble");
    let peekTimer;
    const peek = (msg, ms) => {
      if (msg) peekBubble.textContent = msg;
      wrap.classList.add("is-peeking");
      clearTimeout(peekTimer);
      if (ms) peekTimer = setTimeout(() => wrap.classList.remove("is-peeking"), ms);
    };
    form.addEventListener("focusin", () => peek(SITE.contact.peekHello));
    form.addEventListener("focusout", () => {
      setTimeout(() => { if (!form.contains(document.activeElement)) wrap.classList.remove("is-peeking"); }, 50);
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      let ok = true;
      ["name", "email", "message"].forEach((n) => {
        const f = form.elements[n];
        const bad = !f.value.trim() || (n === "email" && !/^\S+@\S+\.\S+$/.test(f.value));
        f.closest(".field").classList.toggle("is-error", bad);
        if (bad) ok = false;
      });
      if (!ok) { peek("Missing a bit there…", 2200); return; }
      const subject = `New project from ${data.name}${data.company ? " · " + data.company : ""}`;
      const bodyTxt = `${data.message}\n\n— ${data.name}\n${data.email}${data.company ? "\n" + data.company : ""}`;
      $("[data-submit-label]").textContent = "Opening your mail…";
      peek(SITE.contact.peekThanks, 3000);
      setTimeout(() => {
        location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyTxt)}`;
        $("[data-submit-label]").textContent = "Send message";
      }, 700);
    });
  }

  /* ======================================================================
     DETAIL PAGE — reading progress + hero parallax
     ====================================================================== */
  const progress = $(".nav__progress");
  const heroImg = $(".detail-hero > img, .detail-hero > svg");
  if (progress || heroImg) {
    (function frame() {
      const max = document.documentElement.scrollHeight - innerHeight;
      if (progress) progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
      if (heroImg && !reduced) {
        const r = heroImg.parentElement.getBoundingClientRect();
        const p = clamp(-r.top / r.height, -1, 1);
        heroImg.style.transform = `translate3d(0, ${p * 18}%, 0) scale(1.12)`;
      }
      requestAnimationFrame(frame);
    })();
  }

  /* next-block hover image that follows the cursor */
  const nextLink = $(".next");
  const nextImg = $(".next__float");
  if (nextLink && nextImg && finePointer) {
    nextLink.addEventListener("mousemove", (e) => {
      const r = nextLink.getBoundingClientRect();
      nextImg.style.transform = `translate3d(${e.clientX - r.left}px, ${e.clientY - r.top}px, 0) translate(-50%, -50%) rotate(${(e.clientX / innerWidth - 0.5) * 10}deg)`;
    });
  }

  /* ======================================================================
     Filters (projects + playground) and Playground paging / lightbox
     ====================================================================== */
  const masonry = $(".masonry");
  const pageSize = masonry ? Number(masonry.dataset.pageSize) || 8 : Infinity;
  let shown = pageSize;
  let filter = "all";
  const moreBtn = $(".pg-more__btn");

  function applyFilter() {
    const items = $$(".gcard, .tile");
    let visibleCount = 0;
    items.forEach((g) => {
      const match = filter === "all" || (g.dataset.kind || "").split(" ").includes(filter);
      const paged = !masonry || (match && visibleCount < shown);
      if (match) visibleCount++;
      g.classList.toggle("is-hidden", !match);
      g.classList.toggle("is-paged-out", match && !paged);
    });
    if (moreBtn) moreBtn.parentElement.hidden = visibleCount <= shown;
  }
  const chips = $$(".chip");
  chips.forEach((chip) => chip.addEventListener("click", () => {
    chips.forEach((c) => c.classList.toggle("is-active", c === chip));
    filter = chip.dataset.filter;
    shown = pageSize;
    applyFilter();
  }));
  if (masonry) {
    applyFilter();
    moreBtn.addEventListener("click", () => { shown += pageSize; applyFilter(); });

    const lb = $(".lightbox");
    const lbImg = $(".lightbox__stage img");
    const [lbTitle, lbCap, lbCount] = ["strong", "span", "em"].map((t) => $(".lightbox__stage figcaption " + t));
    const items = SITE.playground.items;
    let cur = 0, lastFocus = null;
    const visibleIdx = () => $$(".tile:not(.is-hidden)").map((t) => +t.dataset.index);
    function show(i) {
      cur = i;
      const it = items[i];
      lbImg.src = it.image; lbImg.alt = it.title || "";
      lbTitle.textContent = it.title || "";
      lbCap.textContent = it.caption || "";
      const v = visibleIdx();
      lbCount.textContent = `${v.indexOf(i) + 1} / ${v.length}`;
    }
    function open(i) {
      lastFocus = document.activeElement;
      show(i); lb.hidden = false;
      requestAnimationFrame(() => lb.classList.add("is-open"));
      body.style.overflow = "hidden";
      $(".lightbox__close").focus();
    }
    function close() {
      lb.classList.remove("is-open");
      body.style.overflow = "";
      setTimeout(() => (lb.hidden = true), 300);
      lastFocus && lastFocus.focus();
    }
    function step(d) { const v = visibleIdx(); show(v[(v.indexOf(cur) + d + v.length) % v.length]); }
    $$(".tile").forEach((t) => {
      t.addEventListener("click", () => open(+t.dataset.index));
      t.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(+t.dataset.index); } });
    });
    $(".lightbox__close").addEventListener("click", close);
    $(".lightbox__nav--prev").addEventListener("click", () => step(-1));
    $(".lightbox__nav--next").addEventListener("click", () => step(1));
    lb.addEventListener("click", (e) => { if (e.target === lb) close(); });
    document.addEventListener("keydown", (e) => {
      if (lb.hidden) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    });
  }
});
