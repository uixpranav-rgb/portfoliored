/* ==========================================================================
   Portfolio CMS — schema-driven editor for content/content.json
   ========================================================================== */
(() => {
  const DRAFT_KEY = "portfolio-cms-draft";
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "html") el.innerHTML = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach((k) => k != null && el.append(k.nodeType ? k : document.createTextNode(k)));
    return el;
  };
  const slug = (s = "") => String(s).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-");
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const src = (p) => (!p ? "" : /^(https?:)?\/\//.test(p) ? p : "/" + p.replace(/^\//, ""));
  const isImg = (p = "") => /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(p);
  const fmtSize = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");

  let state = null;       // working copy
  let saved = "";         // last saved JSON string
  let section = "site";
  let assets = [];

  /* ---------------- schema ---------------- */
  const T = (key, label, extra = {}) => ({ key, label, type: "text", ...extra });
  const TA = (key, label, extra = {}) => ({ key, label, type: "textarea", ...extra });
  const IMG = (key, label, extra = {}) => ({ key, label, type: "image", ...extra });

  const BLOCK_TYPES = {
    text: { label: "Paragraphs", fields: [TA("text", "Text", { rows: 6, hint: "Leave a blank line between paragraphs" })] },
    list: { label: "Bullet list", fields: [{ key: "items", label: "Items", type: "lines", hint: "One per line" }] },
    steps: { label: "Numbered steps", fields: [{ key: "items", label: "Steps", type: "lines", hint: "One per line" }] },
    quote: { label: "Pull quote", fields: [TA("text", "Quote", { rows: 3 })] },
    gallery: { label: "Image gallery", fields: [{ key: "images", label: "Images", type: "images", hint: "1 = full width · 2 = side by side · 3 = full + pair" }] },
  };

  const PROJECT_FIELDS = [
    { type: "row", fields: [T("title", "Title"), T("subtitle", "Subtitle")] },
    { type: "row", fields: [
      { key: "status", label: "Status", type: "select", options: [["published", "Published — has a case study"], ["soon", "Coming soon — card only"], ["draft", "Draft — hidden"]] },
      T("year", "Year"),
    ] },
    { key: "id", label: "URL id", type: "slug", from: "title", hint: "project.html?id=…" },
    { key: "featured", label: "Show on the home page (Selected Works)", type: "bool" },
    { type: "row", fields: [IMG("cover", "Card cover"), IMG("heroImage", "Case study hero")] },
    TA("line", "Card one-liner", { rows: 2 }),
    { type: "row", fields: [
      { key: "tags", label: "Card tags", type: "tags", hint: "comma separated" },
      { key: "filters", label: "Filter groups", type: "tags", hint: "e.g. product, mobile" },
    ] },
    T("badge", "Badge on card", { hint: "optional, e.g. an award" }),
    { key: "facts", label: "Project facts (sidebar)", type: "list", itemLabel: (f) => `${f.label || "Fact"}  ${f.value ? "· " + f.value : ""}`,
      newItem: () => ({ label: "", value: "", highlight: false }),
      fields: [{ type: "row", fields: [T("label", "Label"), T("value", "Value")] }, { key: "highlight", label: "Highlight with red marker", type: "bool" }] },
    { key: "sections", label: "Case study sections", type: "list", itemLabel: (s) => s.heading || "Untitled section",
      newItem: () => ({ heading: "New section", blocks: [{ type: "text", text: "" }] }),
      fields: [T("heading", "Heading"), { key: "blocks", label: "Content blocks", type: "blocks" }] },
  ];

  const SECTIONS = [
    { id: "site", label: "Site settings", page: "index.html", lede: "Name, contact details and footer copy used across every page.",
      groups: [{ path: "site", fields: [
        { type: "row", fields: [T("name", "Display name"), T("role", "Role")] },
        T("title", "Browser title (home)"), TA("description", "Search description", { rows: 2 }),
        { type: "row", fields: [T("email", "Contact email"), { key: "resumeUrl", label: "Resume (PDF or link)", type: "file", accept: "pdf" }] },
        T("marquee", "Footer marquee"), T("footerNote", "Footer note"),
      ] }] },
    { id: "hero", label: "Hero", page: "index.html", lede: "The first screen: headline, intro and what you say when someone clicks you.",
      groups: [{ path: "hero", fields: [
        T("eyebrow", "Eyebrow"),
        TA("headline", "Headline", { rows: 5, hint: "One line per row — each line animates in" }),
        TA("intro", "Intro paragraph", { rows: 3 }),
        { type: "row", fields: [T("hint", "Click hint"), T("scrollCue", "Scroll cue")] },
        { key: "reactions", label: "Speech bubbles on click", type: "lines", hint: "One per line, shown in order" },
      ] }] },
    { id: "journey", label: "About · Journey", page: "index.html#journey", lede: "Timeline cards beside the dreamy pose.",
      groups: [{ path: "journey", fields: [
        T("eyebrow", "Eyebrow"),
        { key: "items", label: "Timeline", type: "list", itemLabel: (j) => j.role || "New role", sub: (j) => j.date,
          newItem: () => ({ date: "", role: "", desc: "", meta: "", trophy: false }),
          fields: [{ type: "row", fields: [T("date", "Dates"), T("role", "Role · Company")] }, TA("desc", "Description", { rows: 3 }), T("meta", "Highlight line", { hint: "optional" }), { key: "trophy", label: "Show trophy", type: "bool" }] },
      ] }] },
    { id: "projects", label: "Projects", page: "projects.html", lede: "Every project uses the same case-study template. Order here = order on the site.",
      groups: [
        { title: "Home · Selected Works", path: "work", fields: [{ type: "row", fields: [T("title", "Section title"), T("allLabel", "Button label")] }] },
        { title: "Projects page", path: "projectsPage", fields: [T("title", "Title"), TA("intro", "Intro", { rows: 2 })] },
        { title: "Projects", path: "", fields: [{ key: "projects", label: "", addLabel: "project", type: "list", collapsed: true, preview: true,
          itemLabel: (p) => p.title || "Untitled project", thumb: (p) => p.cover, chip: (p) => p.status,
          newItem: () => ({ id: "", status: "draft", featured: false, title: "New project", subtitle: "", year: String(new Date().getFullYear()), tags: [], filters: [], cover: "", badge: "", line: "", heroImage: "", facts: [], sections: [] }),
          fields: PROJECT_FIELDS }] },
      ] },
    { id: "services", label: "Services", page: "index.html#services", lede: "Cards beside the chin-on-fist pose. SVG art keeps its hover animation.",
      groups: [{ path: "services", fields: [
        T("title", "Section title"),
        { key: "items", label: "Services", type: "list", itemLabel: (s) => s.name || "New service", thumb: (s) => s.image,
          newItem: () => ({ name: "New service", tags: [], line: "", image: "" }),
          fields: [T("name", "Name"), { key: "tags", label: "Tags", type: "tags" }, TA("line", "Description", { rows: 2 }), IMG("image", "Artwork")] },
      ] }] },
    { id: "numbers", label: "Numbers", page: "index.html", lede: "Whole numbers count up; anything else (like ∞) spins in.",
      groups: [{ path: "numbers", fields: [
        T("eyebrow", "Eyebrow"),
        { key: "items", label: "Stats", type: "list", itemLabel: (n) => `${n.value || "?"}${n.suffix || ""}`, sub: (n) => n.label,
          newItem: () => ({ value: "1", suffix: "", label: "" }),
          fields: [{ type: "row", fields: [T("value", "Value"), T("suffix", "Suffix")] }, TA("label", "Label", { rows: 2 })] },
      ] }] },
    { id: "contact", label: "Contact", page: "index.html#contact", lede: "The closing section. The form opens the visitor’s mail app addressed to your email.",
      groups: [{ path: "contact", fields: [
        { type: "row", fields: [T("eyebrow", "Eyebrow"), T("title", "Title")] }, TA("lede", "Intro", { rows: 3 }),
        T("availability", "Availability line"), T("formTitle", "Form title"),
        { type: "row", fields: [T("peekHello", "Peek bubble (typing)"), T("peekThanks", "Peek bubble (sent)")] },
      ] }] },
    { id: "playground", label: "Playground", page: "playground.html", lede: "A gallery of explorations. Tags become filter chips; clicking a tile opens the lightbox.",
      groups: [{ path: "playground", fields: [
        { type: "row", fields: [T("title", "Title"), { key: "pageSize", label: "Tiles per page", type: "number" }] },
        TA("intro", "Intro", { rows: 2 }),
        { key: "items", label: "Tiles", type: "list", bulk: true, itemLabel: (i) => i.title || "Untitled", sub: (i) => i.tag, thumb: (i) => i.image,
          newItem: () => ({ image: "", title: "", caption: "", tag: "" }),
          fields: [IMG("image", "Image"), { type: "row", fields: [T("title", "Title"), T("tag", "Tag")] }, T("caption", "Caption")] },
      ] }] },
    { id: "assets", label: "Assets", page: "index.html", lede: "Everything in /assets. Uploads land in assets/uploads and can be deleted here." },
  ];

  /* ---------------- state / dirty / preview ---------------- */
  const statusEl = $("[data-status]");
  const saveBtn = $("[data-save]");
  const discardBtn = $("[data-discard]");
  let previewTimer;
  const labelUpdaters = new Set();

  function isDirty() { return JSON.stringify(state) !== saved; }
  function setStatus(text, cls = "") { statusEl.textContent = text; statusEl.className = "top__status " + cls; }
  function changed() {
    labelUpdaters.forEach((fn) => fn());
    const d = isDirty();
    saveBtn.disabled = discardBtn.disabled = !d;
    setStatus(d ? "Unsaved changes" : "All changes saved", d ? "is-dirty" : "");
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state)); } catch {}
    clearTimeout(previewTimer);
    previewTimer = setTimeout(reloadPreview, 600);
  }

  async function save() {
    if (!isDirty()) return;
    state.projects.forEach((p) => { if (!p.id) p.id = slug(p.title) || "project-" + Math.random().toString(36).slice(2, 7); });
    const ids = state.projects.map((p) => p.id);
    const dup = ids.find((id, i) => ids.indexOf(id) !== i);
    if (dup) return toast(`Two projects share the id “${dup}”`, true);
    setStatus("Saving…", "is-dirty");
    try {
      const r = await fetch("/api/content", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(state) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.statusText);
      saved = JSON.stringify(state);
      changed();
      toast("Saved — the live site is updated");
    } catch (e) {
      setStatus("Save failed", "is-error");
      toast("Save failed: " + e.message, true);
    }
  }
  saveBtn.addEventListener("click", save);
  discardBtn.addEventListener("click", () => {
    if (!confirm("Discard all unsaved changes?")) return;
    state = JSON.parse(saved);
    renderSection();
    changed();
  });
  addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
  });
  addEventListener("beforeunload", (e) => { if (state && isDirty()) { e.preventDefault(); e.returnValue = ""; } });

  let toastTimer;
  function toast(msg, err = false) {
    const t = $("[data-toast]");
    t.textContent = msg; t.classList.toggle("is-error", err); t.classList.add("is-on");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("is-on"), 2800);
  }

  /* ---------------- preview ---------------- */
  const frame = $("[data-frame]");
  const frameWrap = $("[data-frame-wrap]");
  const pageSel = $("[data-preview-page]");
  let device = "desktop";
  let previewUrl = "";

  function withDraft(url) {
    const [path, hash] = url.split("#");
    return "/" + path + (path.includes("?") ? "&" : "?") + "draft=1" + (hash ? "#" + hash : "");
  }
  function fillPageOptions() {
    const opts = [["index.html", "Home"], ["projects.html", "Projects"], ["playground.html", "Playground"]];
    (state.projects || []).filter((p) => p.status === "published").forEach((p) => opts.push([`project.html?id=${p.id}`, `Case study · ${p.title}`]));
    pageSel.innerHTML = "";
    opts.forEach(([v, l]) => pageSel.append(h("option", { value: v }, l)));
    const base = previewUrl.split("#")[0];
    pageSel.value = opts.some(([v]) => v === base) ? base : "index.html";
  }
  function setPreview(url, force) {
    if (!force && url === previewUrl) return;
    previewUrl = url;
    fillPageOptions();
    frame.src = withDraft(url);
  }
  function reloadPreview() {
    fillPageOptions();
    let y = 0;
    try { y = frame.contentWindow.scrollY; } catch {}
    const target = withDraft(previewUrl.split("#")[0]);
    frame.onload = () => { try { setTimeout(() => frame.contentWindow.scrollTo(0, y), 120); } catch {} frame.onload = null; };
    frame.src = target;
  }
  pageSel.addEventListener("change", () => setPreview(pageSel.value, true));
  $("[data-reload]").addEventListener("click", () => (frame.src = withDraft(previewUrl)));
  $$("[data-device]").forEach((b) => b.addEventListener("click", () => {
    device = b.dataset.device;
    $$("[data-device]").forEach((x) => x.classList.toggle("is-on", x === b));
    fitFrame();
  }));
  function fitFrame() {
    const W = device === "desktop" ? 1440 : 390;
    const wrap = frameWrap.getBoundingClientRect();
    const pad = device === "desktop" ? 0 : 24;
    const scale = Math.min(1, (wrap.width - pad * 2) / W);
    frame.style.width = W + "px";
    frame.style.height = (wrap.height - pad) / scale + "px";
    frame.style.top = pad / 2 + "px";
    frame.style.transform = `translateX(-50%) scale(${scale})`;
  }
  new ResizeObserver(fitFrame).observe(frameWrap);

  /* ---------------- field renderers ---------------- */
  function field(f, obj) {
    if (f.type === "row") return h("div", { class: "f--row" }, f.fields.map((x) => field(x, obj)));
    const id = "f" + Math.random().toString(36).slice(2, 9);
    const wrap = h("div", { class: "f" });
    const label = f.label ? h("label", { for: id }, f.label, f.hint ? h("span", { class: "f__hint" }, f.hint) : null) : null;
    const set = (v) => { obj[f.key] = v; changed(); };

    switch (f.type) {
      case "text":
      case "number": {
        const input = h("input", { id, type: f.type === "number" ? "number" : "text", value: obj[f.key] ?? "" });
        input.addEventListener("input", () => set(f.type === "number" ? Number(input.value) : input.value));
        wrap.append(label || "", input);
        break;
      }
      case "textarea": {
        const ta = h("textarea", { id, rows: f.rows || 3 });
        ta.value = obj[f.key] ?? "";
        ta.addEventListener("input", () => set(ta.value));
        wrap.append(label || "", ta);
        break;
      }
      case "lines": {
        const ta = h("textarea", { id, rows: Math.max(3, (obj[f.key] || []).length + 1) });
        ta.value = (obj[f.key] || []).join("\n");
        ta.addEventListener("input", () => set(ta.value.split("\n").map((s) => s.trim()).filter(Boolean)));
        wrap.append(label || "", ta);
        break;
      }
      case "tags": {
        const input = h("input", { id, type: "text", value: (obj[f.key] || []).join(", ") });
        input.addEventListener("input", () => set(input.value.split(",").map((s) => s.trim()).filter(Boolean)));
        wrap.append(label || "", input);
        break;
      }
      case "bool": {
        wrap.classList.add("f--bool");
        const cb = h("input", { id, type: "checkbox" });
        cb.checked = !!obj[f.key];
        cb.addEventListener("change", () => set(cb.checked));
        wrap.append(cb, h("label", { for: id }, f.label));
        break;
      }
      case "select": {
        const sel = h("select", { id }, f.options.map(([v, l]) => h("option", { value: v }, l)));
        sel.value = obj[f.key] ?? f.options[0][0];
        sel.addEventListener("change", () => set(sel.value));
        wrap.append(label || "", sel);
        break;
      }
      case "slug": {
        const input = h("input", { id, type: "text", value: obj[f.key] ?? "" });
        input.addEventListener("input", () => set(slug(input.value)));
        input.addEventListener("blur", () => (input.value = obj[f.key] || ""));
        const auto = h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: () => { input.value = slug(obj[f.from]); set(input.value); } }, "From title");
        wrap.append(label || "", h("div", { class: "slugrow" }, input, auto));
        break;
      }
      case "image":
      case "file": {
        const thumb = h("div", { class: "thumb" });
        const input = h("input", { id, type: "text", value: obj[f.key] ?? "", placeholder: "assets/…" });
        const paint = () => {
          const v = obj[f.key];
          thumb.innerHTML = "";
          if (v && isImg(v)) thumb.append(h("img", { src: src(v), alt: "" }));
          else thumb.textContent = v ? v.split(".").pop().toUpperCase() : "None";
        };
        input.addEventListener("input", () => { set(input.value.trim()); paint(); });
        const choose = h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: async () => {
          const [p] = await pickAssets({ accept: f.accept || "image" });
          if (p) { input.value = p; set(p); paint(); }
        } }, "Choose…");
        const up = h("label", { class: "btn btn--ghost btn--small" }, "Upload",
          h("input", { type: "file", hidden: true, accept: f.accept === "pdf" ? "application/pdf" : "image/*", onchange: async (e) => {
            const [p] = await uploadFiles(e.target.files);
            if (p) { input.value = p; set(p); paint(); }
          } }));
        const clear = h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: () => { input.value = ""; set(""); paint(); } }, "Clear");
        paint();
        wrap.append(label || "", h("div", { class: "img" }, thumb, h("div", { class: "img__ctrl" }, input, h("div", { class: "img__btns" }, choose, up, clear))));
        break;
      }
      case "images": {
        const arr = (obj[f.key] = obj[f.key] || []);
        const grid = h("div", { class: "imgs" });
        const paint = () => {
          grid.innerHTML = "";
          arr.forEach((p, i) => {
            const move = (d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; changed(); paint(); };
            grid.append(h("div", { class: "imgs__item", title: p },
              h("img", { src: src(p), alt: "" }),
              h("div", { class: "imgs__tools" },
                h("button", { type: "button", title: "Move left", onclick: () => move(-1) }, "←"),
                h("button", { type: "button", title: "Move right", onclick: () => move(1) }, "→"),
                h("button", { type: "button", title: "Remove", onclick: () => { arr.splice(i, 1); changed(); paint(); } }, "✕"))));
          });
          grid.append(h("button", { class: "imgs__add", type: "button", title: "Add images", onclick: async () => {
            const picked = await pickAssets({ accept: "image", multi: true });
            if (picked.length) { arr.push(...picked); changed(); paint(); }
          } }, "+"));
        };
        paint();
        wrap.append(label ? h("div", { class: "f__label" }, f.label, f.hint ? h("span", { class: "f__hint" }, f.hint) : null) : "", grid);
        break;
      }
      case "list":
        wrap.append(label ? h("div", { class: "f__label" }, f.label, f.hint ? h("span", { class: "f__hint" }, f.hint) : null) : "", list(f, obj));
        break;
      case "blocks":
        wrap.append(h("div", { class: "f__label" }, f.label), blocks(obj));
        break;
    }
    return wrap;
  }

  const openItems = new WeakSet();
  function list(f, obj) {
    const arr = (obj[f.key] = obj[f.key] || []);
    const box = h("div", { class: "list" });
    const paint = () => {
      box.innerHTML = "";
      arr.forEach((item, i) => box.append(listItem(f, arr, item, i, paint)));
      const add = h("button", { class: "btn btn--add", type: "button", onclick: () => {
        const it = f.newItem ? f.newItem() : {};
        arr.push(it); openItems.add(it); changed(); paint();
        if (f.preview && it.id) setPreview(`project.html?id=${it.id}`);
      } }, "+ Add " + (f.addLabel || (f.label ? f.label.toLowerCase().replace(/s$/, "") : "item")));
      box.append(add);
      if (f.bulk) box.append(h("button", { class: "btn btn--add", type: "button", onclick: async () => {
        const picked = await pickAssets({ accept: "image", multi: true });
        picked.forEach((p) => { const it = f.newItem(); it.image = p; it.title = p.split("/").pop().replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "); arr.push(it); });
        if (picked.length) { changed(); paint(); toast(`Added ${picked.length} tile${picked.length > 1 ? "s" : ""}`); }
      } }, "+ Add several images at once"));
    };
    paint();
    return box;
  }

  function listItem(f, arr, item, i, repaint) {
    if (!f.collapsed && !openItems.has(item) && arr.length <= 1) openItems.add(item);
    const el = h("div", { class: "item" + (openItems.has(item) ? " is-open" : "") });
    const title = h("span", { class: "item__title" });
    const thumb = f.thumb ? h("img", { class: "item__thumb", alt: "" }) : null;
    const chip = f.chip ? h("span", { class: "chipx" }) : null;
    const update = () => {
      if (!el.isConnected) { labelUpdaters.delete(update); return; }
      paintHead();
    };
    const paintHead = () => {
      title.textContent = f.itemLabel ? f.itemLabel(item) : "Item " + (i + 1);
      if (f.sub && f.sub(item)) title.append(h("em", {}, f.sub(item)));
      if (thumb) { const t = f.thumb(item); thumb.style.visibility = t && isImg(t) ? "visible" : "hidden"; if (t && isImg(t)) thumb.src = src(t); }
      if (chip) { const c = f.chip(item); chip.textContent = c; chip.className = "chipx chipx--" + c; }
    };
    labelUpdaters.add(update);
    const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
    const move = (d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; changed(); repaint(); };
    const head = h("div", { class: "item__head", onclick: () => {
      el.classList.toggle("is-open");
      el.classList.contains("is-open") ? openItems.add(item) : openItems.delete(item);
      if (f.preview && el.classList.contains("is-open") && item.status === "published") setPreview(`project.html?id=${item.id}`);
    } },
      h("span", { class: "item__caret" }, "›"), thumb, title, chip,
      f.preview ? h("button", { class: "icon", type: "button", title: "Preview", onclick: stop(() => setPreview(item.status === "published" ? `project.html?id=${item.id}` : "projects.html", true)) }, "👁") : null,
      h("button", { class: "icon", type: "button", title: "Move up", onclick: stop(() => move(-1)) }, "↑"),
      h("button", { class: "icon", type: "button", title: "Move down", onclick: stop(() => move(1)) }, "↓"),
      h("button", { class: "icon", type: "button", title: "Duplicate", onclick: stop(() => {
        const copy = clone(item); if ("id" in copy) copy.id = (copy.id || "item") + "-copy";
        if ("title" in copy) copy.title += " (copy)";
        arr.splice(i + 1, 0, copy); openItems.add(copy); changed(); repaint();
      }) }, "⧉"),
      h("button", { class: "icon icon--danger", type: "button", title: "Delete", onclick: stop(() => {
        if (!confirm(`Delete “${title.firstChild ? title.firstChild.textContent : "this item"}”?`)) return;
        arr.splice(i, 1); changed(); repaint();
      }) }, "🗑"));
    const bodyEl = h("div", { class: "item__body" }, f.fields.map((x) => field(x, item)));
    el.append(head, bodyEl);
    paintHead();
    return el;
  }

  function blocks(obj) {
    const arr = (obj.blocks = obj.blocks || []);
    const box = h("div", { class: "list" });
    const paint = () => {
      box.innerHTML = "";
      arr.forEach((b, i) => {
        const def = BLOCK_TYPES[b.type] || BLOCK_TYPES.text;
        const f = {
          itemLabel: (x) => BLOCK_TYPES[x.type]?.label || x.type,
          sub: (x) => (x.text || (x.items || []).join(" · ") || (x.images ? x.images.length + " image(s)" : "")).slice(0, 60),
          fields: [
            { key: "type", label: "Block type", type: "select", options: Object.entries(BLOCK_TYPES).map(([k, v]) => [k, v.label]) },
            ...def.fields,
          ],
        };
        const el = listItem(f, arr, b, i, paint);
        // switching type rebuilds the fields
        $("select", el).addEventListener("change", (e) => {
          const t = e.target.value;
          for (const k of Object.keys(b)) if (k !== "type") delete b[k];
          if (t === "text" || t === "quote") b.text = ""; else if (t === "gallery") b.images = []; else b.items = [];
          openItems.add(b); changed(); paint();
        });
        box.append(el);
      });
      const adder = h("select", { class: "btn btn--add", onchange: (e) => {
        const t = e.target.value; if (!t) return;
        const b = { type: t };
        if (t === "text" || t === "quote") b.text = ""; else if (t === "gallery") b.images = []; else b.items = [];
        arr.push(b); openItems.add(b); changed(); paint();
      } }, h("option", { value: "" }, "+ Add block…"), Object.entries(BLOCK_TYPES).map(([k, v]) => h("option", { value: k }, v.label)));
      box.append(adder);
    };
    paint();
    return box;
  }

  /* ---------------- sections ---------------- */
  const side = $("[data-side]");
  const editor = $("[data-editor]");
  function renderSide() {
    side.innerHTML = "";
    SECTIONS.forEach((s, i) => {
      if (s.id === "assets") side.append(h("hr"));
      const count = s.id === "projects" ? state.projects.length : s.id === "playground" ? state.playground.items.length : null;
      side.append(h("button", { class: s.id === section ? "is-on" : "", type: "button", onclick: () => { section = s.id; renderSide(); renderSection(); } },
        s.label, count != null ? h("small", {}, String(count)) : null));
    });
  }
  function getPath(path) { return path ? path.split(".").reduce((o, k) => o[k], state) : state; }
  function renderSection() {
    labelUpdaters.clear();
    const s = SECTIONS.find((x) => x.id === section);
    editor.innerHTML = "";
    editor.scrollTop = 0;
    editor.append(h("h1", {}, s.label), h("p", { class: "lede" }, s.lede));
    if (s.id === "assets") return renderAssetsPage();
    s.groups.forEach((g) => {
      const target = getPath(g.path);
      editor.append(h("div", { class: "group" }, g.title ? h("h2", {}, g.title) : null, g.fields.map((f) => field(f, target))));
    });
    setPreview(s.page);
  }

  /* ---------------- assets ---------------- */
  async function loadAssets() {
    const r = await fetch("/api/assets", { cache: "no-store" });
    assets = await r.json();
  }
  async function uploadFiles(files) {
    const out = [];
    for (const file of Array.from(files || [])) {
      try {
        const r = await fetch("/api/upload?name=" + encodeURIComponent(file.name), { method: "POST", body: file });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        out.push(j.path);
      } catch (e) { toast(`${file.name}: ${e.message}`, true); }
    }
    if (out.length) { await loadAssets(); toast(`Uploaded ${out.length} file${out.length > 1 ? "s" : ""}`); }
    return out;
  }
  const accepts = (a, accept) => (accept === "pdf" ? /\.pdf$/i.test(a.path) || isImg(a.path) : isImg(a.path));
  function assetCard(a, { pickable, picked, onPick, onDelete }) {
    const media = h("div", { class: "asset__img" }, isImg(a.path) ? h("img", { src: src(a.path), alt: "", loading: "lazy" }) : h("span", {}, a.name.split(".").pop().toUpperCase()));
    const meta = h("div", { class: "asset__meta" }, h("span", { class: "asset__name", title: a.path }, a.name), h("span", { class: "asset__size" }, fmtSize(a.size) + (a.deletable ? " · upload" : "")));
    if (pickable) return h("button", { class: "asset" + (picked ? " is-picked" : ""), type: "button", onclick: onPick }, media, meta);
    return h("div", { class: "asset" }, media, meta, h("div", { class: "asset__actions" },
      h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: () => { navigator.clipboard.writeText(a.path); toast("Path copied"); } }, "Copy path"),
      a.deletable ? h("button", { class: "btn btn--ghost btn--small btn--danger", type: "button", onclick: onDelete }, "Delete") : null));
  }
  function bindDrop(zone, after) {
    ["dragenter", "dragover"].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add("is-over"); }));
    ["dragleave", "drop"].forEach((t) => zone.addEventListener(t, () => zone.classList.remove("is-over")));
    zone.addEventListener("drop", async (e) => { e.preventDefault(); const p = await uploadFiles(e.dataTransfer.files); after(p); });
  }
  async function renderAssetsPage() {
    await loadAssets();
    const used = JSON.stringify(state);
    const grid = h("div", { class: "lib" });
    const paint = () => {
      grid.innerHTML = "";
      assets.forEach((a) => grid.append(assetCard(a, {
        onDelete: async () => {
          const inUse = used.includes(a.path);
          if (!confirm(`${inUse ? "This file is used on the site. " : ""}Delete ${a.name} permanently? This can’t be undone.`)) return;
          const r = await fetch("/api/assets?path=" + encodeURIComponent(a.path), { method: "DELETE" });
          if (r.ok) { await loadAssets(); paint(); toast("Deleted"); } else toast("Could not delete", true);
        },
      })));
    };
    const drop = h("div", { class: "drop" }, "Drop images or a PDF here, or ",
      h("label", { style: "color:var(--red);cursor:pointer;font-weight:600" }, "browse", h("input", { type: "file", multiple: true, hidden: true, onchange: async (e) => { await uploadFiles(e.target.files); paint(); } })));
    bindDrop(drop, () => paint());
    editor.append(h("div", { class: "group" }, drop), grid);
    paint();
  }

  /* asset picker modal → resolves with an array of paths */
  const modal = $("[data-modal]");
  const libGrid = $("[data-lib-grid]");
  const libSearch = $("[data-lib-search]");
  const libFoot = $("[data-lib-foot]");
  let pickCtx = null;
  async function pickAssets({ accept = "image", multi = false } = {}) {
    await loadAssets();
    return new Promise((resolve) => {
      pickCtx = { accept, multi, picked: [], resolve };
      libSearch.value = "";
      libFoot.hidden = !multi;
      modal.hidden = false;
      paintLib();
      libSearch.focus();
    });
  }
  function paintLib() {
    const q = libSearch.value.toLowerCase();
    libGrid.innerHTML = "";
    assets.filter((a) => accepts(a, pickCtx.accept) && a.path.toLowerCase().includes(q)).forEach((a) => {
      libGrid.append(assetCard(a, {
        pickable: true, picked: pickCtx.picked.includes(a.path),
        onPick: () => {
          if (!pickCtx.multi) return closeLib([a.path]);
          const k = pickCtx.picked.indexOf(a.path);
          k >= 0 ? pickCtx.picked.splice(k, 1) : pickCtx.picked.push(a.path);
          paintLib();
        },
      }));
    });
    $("[data-lib-count]").textContent = `${pickCtx.picked.length} selected`;
  }
  function closeLib(result = []) {
    modal.hidden = true;
    const ctx = pickCtx; pickCtx = null;
    ctx && ctx.resolve(result);
  }
  libSearch.addEventListener("input", paintLib);
  $("[data-lib-close]").addEventListener("click", () => closeLib([]));
  $("[data-lib-confirm]").addEventListener("click", () => closeLib(pickCtx.picked.slice()));
  modal.addEventListener("click", (e) => { if (e.target === modal) closeLib([]); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeLib([]); });
  $("[data-lib-upload]").addEventListener("change", async (e) => {
    const p = await uploadFiles(e.target.files);
    e.target.value = "";
    if (!pickCtx) return;
    if (!pickCtx.multi && p.length) return closeLib([p[0]]);
    pickCtx.picked.push(...p); paintLib();
  });
  bindDrop($("[data-lib-drop]"), (p) => { if (!pickCtx) return; if (!pickCtx.multi && p.length) return closeLib([p[0]]); pickCtx.picked.push(...p); paintLib(); });

  /* ---------------- boot ---------------- */
  (async () => {
    try {
      const r = await fetch("/api/content", { cache: "no-store" });
      if (!r.ok) throw new Error();
      state = await r.json();
    } catch {
      setStatus("Can’t reach the CMS server — start it with: python3 server.py", "is-error");
      return;
    }
    saved = JSON.stringify(state);
    try {
      const draft = localStorage.getItem(DRAFT_KEY);
      if (draft && draft !== saved) {
        const banner = $("[data-draft-banner]");
        banner.hidden = false;
        $("[data-restore]").onclick = () => { state = JSON.parse(draft); banner.hidden = true; renderSide(); renderSection(); changed(); };
        $("[data-drop]").onclick = () => { banner.hidden = true; localStorage.setItem(DRAFT_KEY, saved); reloadPreview(); };
      } else localStorage.setItem(DRAFT_KEY, saved);
    } catch {}
    setStatus("All changes saved");
    renderSide();
    renderSection();
    fitFrame();
  })();
})();
