(() => {
  "use strict";
  const one = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const root = document.documentElement;
  const options = one("#options");
  const languages = one("#languages");
  const menu = one(".menu");
  const nav = one("#nav");
  const slides = all(".slide");
  const anchors = all(".anchor");
  const stages = slides.map(slide => slide.querySelector(".stage"));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const demo = window.installDemo();
  const sceneViewer = one("#scene-viewer");
  const scene = installScene();
  const viewer = one("#viewer");
  const preview = one(".viewport");
  const policy = one("#policy");
  const faq = one("#faq");
  const reader = one("#reader");
  const pane = one(".doc-scroll");
  const form = one("#request");
  const terms = one("#terms");
  const payment = one("#payment-link");
  const send = one("button[type=submit]");
  const failure = one("#failure");
  const success = one(".success");
  const items = [
    ["prompt","note"], ["compare","images"], ["video","film"],
    ["character","person"], ["guide","book"], ["costs","bill"]
  ];
  let words;
  let mode = 1;
  let chapter = 0;
  let active = -1;
  let scheduled = false;

  function locale() {
    const value = new URLSearchParams(location.search).get("lang");
    if (value === "ua") return "uk";
    return ["ru","uk","en"].includes(value) ? value : "en";
  }
  function translate(lang) {
    words = window.AICopy[lang];
    const translateKey = key => key.split(".").reduce((item, step) => item[step], words);
    root.lang = lang;
    document.title = words.title;
    one('meta[name="description"]').content = words.sub;
    all("[data-t]").forEach(el => { el.textContent = translateKey(el.dataset.t); });
    all("[data-label]").forEach(el => {
      const label = translateKey(el.dataset.label);
      el.setAttribute("aria-label", label);
      if (el.tagName === "BUTTON") el.title = label;
    });
    all("[data-hint]").forEach(el => { el.placeholder = translateKey(el.dataset.hint); });
    all("[data-email]").forEach(el => {
      el.href = "mailto:" + words.email;
      el.textContent = words.email;
    });
    all("[data-link]").forEach(el => { el.href = translateKey(el.dataset.link); });
    one("#portfolio").href = words.portfolio;
    all("[data-doc]").forEach(link => { link.href = documentURL(lang, link.dataset.doc, link.dataset.section); });
    one("#locale").textContent = lang === "uk" ? "UA" : lang.toUpperCase();
    all("[data-lang]").forEach(el => el.setAttribute("aria-pressed", String(lang === el.dataset.lang)));
    one("#example img").alt = words.previewAlt;
    one("#feedback").textContent = "";
    one("#iban-feedback").textContent = "";
    if (!failure.hidden) failure.firstChild.textContent = words[failure.dataset.message];
    if (send.disabled) send.textContent = words.sending;
    if (menu.getAttribute("aria-expanded") === "true") setMenu(true);
    demo.translate(words);
    changeMode(mode);
    scene.translate(words.scene);
    changeChapter(chapter, false);
    measure();
  }
  function setLanguageMenu(open) {
    languages.setAttribute("aria-expanded", String(open));
    options.hidden = !open;
  }
  function setMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", open ? words.close : words.menu);
    menu.title = open ? words.close : words.menu;
    menu.querySelector("use").setAttribute("href", open ? "#x" : "#bars");
    nav.classList.toggle("open", open);
  }
  menu.addEventListener("click", () => {
    setLanguageMenu(false);
    setMenu(!nav.classList.contains("open"));
  });
  languages.addEventListener("click", () => {
    setMenu(false);
    setLanguageMenu(options.hidden);
  });
  all("[data-lang]").forEach(button => button.addEventListener("click", () => {
    const lang = button.dataset.lang;
    const url = new URL(location.href);
    url.searchParams.set("lang", lang);
    if (!root.dataset.standalone && /^https?:$/.test(location.protocol)) history.replaceState(null, "", url);
    const before = anchors[active];
    const aligned = before && Math.abs(before.getBoundingClientRect().top) < 2;
    setLanguageMenu(false);
    translate(lang);
    if (aligned) before.scrollIntoView({behavior:"instant"});
    languages.focus({preventScroll:true});
  }));
  document.addEventListener("click", event => {
    if (!event.target.closest(".locale")) setLanguageMenu(false);
    if (!event.target.closest(".menu")) setMenu(false);
  });
  document.addEventListener("focusin", event => {
    if (!event.target.closest(".locale")) setLanguageMenu(false);
    if (!event.target.closest("#nav, .menu")) setMenu(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (!options.hidden) { setLanguageMenu(false); languages.focus(); }
    if (nav.classList.contains("open")) { setMenu(false); menu.focus(); }
  });

  // A tall slide scrolls until its bottom is visible before the next slide covers it.
  function measure() {
    root.style.setProperty("--head", one("header").offsetHeight + "px");
    const viewport = window.innerHeight;
    const heights = slides.map(slide => slide.offsetHeight);
    slides.forEach((slide, i) => {
      slide.style.setProperty("--pin", Math.min(0, viewport - heights[i]) + "px");
    });
    updateLocation();
  }
  function updateLocation() {
    scheduled = false;
    // Measure the static anchors first. On the way back up the effect reverses
    // with the scroll position, without locking the wheel or touch gestures.
    const tops = anchors.map(anchor => anchor.getBoundingClientRect().top);
    const height = Math.max(1, innerHeight);
    let current = 0;
    for (let i = 1; i < tops.length; i++) {
      if (tops[i] <= height * .45) current = i;
      const coverage = Math.max(0, Math.min(1, 1 - tops[i] / height));
      const stage = stages[i-1];
      if (coverage === 0 || reduceMotion.matches) {
        stage.style.transform = "";
        stage.style.opacity = "";
      } else {
        const t = coverage * coverage * (3 - 2 * coverage);
        stage.style.transform = "scale(" + (1 - .058 * t) + ")";
        stage.style.opacity = String(1 - .63 * t);
      }
    }
    if (current === active) return;
    active = current;
    for (const link of all("nav a")) {
      if (link.hash === "#" + anchors[current].id) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    }
    if (active !== 0) demo.leave();
    if (anchors[active].id !== "scene" && sceneViewer.open) sceneViewer.close();
  }
  addEventListener("scroll", () => {
    if (!scheduled) { scheduled = true; requestAnimationFrame(updateLocation); }
  }, {passive:true});
  const sizes = new ResizeObserver(measure);
  [one("header"), ...slides].forEach(el => sizes.observe(el));
  addEventListener("resize", measure);
  addEventListener("pageshow", measure);
  reduceMotion.addEventListener?.("change", updateLocation);

  function introduceDemo() {
    if (reduceMotion.matches || active !== 0 || (location.hash && location.hash !== "#demo")) return;
    const parts = [one("#hero-title"), one(".hero .sub"), one(".bezel")];
    parts.forEach((element, index) => {
      element.animate?.([
        {opacity: 0, transform: "translateY(" + (14 + index * 6) + "px)"},
        {opacity: 1, transform: "translateY(0)"}
      ], {duration: 620 + index * 65, delay: index * 95, easing: "cubic-bezier(.2,.75,.22,1)", fill: "backwards"});
    });
  }

  function changeMode(index) {
    mode = index;
    one("#example").dataset.state = index;
    one("#observation").dataset.t = "notes." + index;
    one("#observation").textContent = words.notes[index];
    all("[data-mode]").forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  }
  all("[data-mode]").forEach((button, i) => button.addEventListener("click", () => changeMode(i)));

  // The preview uses the same prepared stills as the comparison, with no generation requests.
  function installScene() {
    const section = one(".scene");
    const checks = all("[data-scene-test]");
    const shots = all(".scene-film figure");
    const shotButtons = all("#scene-viewer [data-shot]");
    const takes = all("[data-scene-take]");
    const screen = one("#scene-screen");
    const playButton = one("#scene-play");
    const labels = all(".scene-note h3, #scene-swap .scene-stack, .scene-cost .scene-stack");
    let copy;
    let check = 0;
    let take = 0;
    let timer;

    function translate(text) {
      copy = text;
      shots[0].querySelector("img").alt = copy.alt1;
      takes.forEach(button => button.setAttribute("aria-label", copy.take + " " + button.dataset.sceneTake));
      // Reserve the tallest explanation in the current language to keep the shots still.
      one("#scene-reserve").replaceChildren(...copy.prompts.flat().map(line => {
        const el = document.createElement("span");
        el.textContent = line;
        return el;
      }));
      render();
    }
    function render() {
      section.dataset.check = checks[check].dataset.sceneTest;
      section.dataset.take = takes[take].dataset.sceneTake;
      checks.forEach((button, i) => button.setAttribute("aria-pressed", String(i === check)));
      takes.forEach((button, i) => button.setAttribute("aria-pressed", String(i === take)));
      for (const pair of labels) {
        pair.children[1-take].setAttribute("aria-hidden", "true");
        pair.children[take].removeAttribute("aria-hidden");
      }
      shots[1].querySelector("img").alt = copy.alts[take ? 3 : check];
      shots[1].querySelector(".scene-letter").textContent = section.dataset.take;
      one("#scene-feedback").textContent = copy.prompts[check][take];
      one(".scene-indicator path").setAttribute("d", take ? "m6 12 4 4 8-9" : "M12 8v5m0 3v.2 M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0");
    }
    function showShot(index) {
      clearTimeout(timer);
      screen.replaceChildren(shots[index].cloneNode(true));
      shotButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    }
    function chooseTake(index) {
      take = index;
      render();
      if (sceneViewer.open) showShot(1);
    }
    function playCut() {
      showShot(0);
      if (!sceneViewer.open) sceneViewer.showModal();
      timer = setTimeout(() => { if (sceneViewer.open) showShot(1); }, 1450);
    }
    checks.forEach((button, i) => button.addEventListener("click", () => {
      if (check === i) return;
      check = i;
      chooseTake(0);
    }));
    one("#scene-swap").addEventListener("click", () => chooseTake(1-take));
    playButton.addEventListener("click", playCut);
    one("#scene-replay").addEventListener("click", playCut);
    shotButtons.forEach((button, i) => button.addEventListener("click", () => showShot(i)));
    takes.forEach((button, i) => button.addEventListener("click", () => chooseTake(i)));
    sceneViewer.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
      const key = event.key.toLowerCase();
      if (key === "1" || key === "arrowleft") showShot(0);
      else if (key === "2" || key === "arrowright") showShot(1);
      else if (event.code === "KeyA" || key === "a") chooseTake(0);
      else if (event.code === "KeyB" || key === "b") chooseTake(1);
      else return;
      event.preventDefault();
    });
    sceneViewer.addEventListener("close", () => {
      clearTimeout(timer);
      screen.replaceChildren();
      playButton.focus({preventScroll:true});
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) clearTimeout(timer); });
    addEventListener("pagehide", () => { if (sceneViewer.open) sceneViewer.close(); });
    return {translate};
  }

  // The same ordered set drives the compact gallery and the full-size dialog.
  const chapters = items.map(([, icon], index) => {
    const button = document.createElement("button");
    button.className = "chapter";
    button.innerHTML = '<svg aria-hidden="true"><use href="#' + icon + '"/></svg><b data-t="tabs.' + index + '.0"></b><span><small data-t="tabs.' + index + '.1"></small></span>';
    button.addEventListener("click", () => changeChapter(index));
    one("#chapters").append(button);
    return button;
  });
  function setZoom(zoom) {
    preview.classList.toggle("zoomed", zoom);
    preview.scrollTop = preview.scrollLeft = 0;
    one(".magnify").setAttribute("aria-pressed", String(zoom));
    one(".magnify").title = zoom ? words.exit : words.zoom;
    one(".magnify").setAttribute("aria-label", one(".magnify").title);
    one(".magnify use").setAttribute("href", zoom ? "#shrink" : "#zoom");
  }
  function changeChapter(next, animate = true) {
    chapter = (next + items.length) % items.length;
    const [title, note] = words.tabs[chapter];
    const imageKey = items[chapter][0];
    const src = window.AIEmbeddedScreens?.[imageKey] ?? ("media/" + imageKey + ".webp");
    chapters.forEach((button, i) => {
      button.setAttribute("aria-pressed", String(chapter === i));
      button.querySelector("span").setAttribute("aria-hidden", String(chapter !== i));
    });
    one(".mobile-note").textContent = note;
    one("#counter").textContent = (chapter + 1) + " / " + items.length;
    one("#screen-name").textContent = title;
    const screen = one("#screen");
    if (screen.getAttribute("src") !== src) {
      screen.src = src;
      if (animate && !reduceMotion.matches) {
        screen.animate?.([{opacity:.55,transform:"scale(1.018)"},{opacity:1,transform:"scale(1)"}],
          {duration:360,easing:"ease-out"});
      }
    }
    screen.alt = title + " · " + words.screenLabel;
    if (viewer.open) {
      one(".viewport img").src = src;
      one(".viewport img").alt = screen.alt;
      setZoom(false);
    }
  }
  one("#enlarge").addEventListener("click", () => {
    viewer.showModal();
    changeChapter(chapter, false);
  });
  one(".previous").addEventListener("click", () => changeChapter(chapter-1));
  one(".next").addEventListener("click", () => changeChapter(chapter+1));
  viewer.addEventListener("keydown", event => {
    if (preview.classList.contains("zoomed")) return;
    if (event.key === "ArrowLeft") changeChapter(chapter - 1);
    if (event.key === "ArrowRight") changeChapter(chapter + 1);
  });
  for (const control of all(".magnify,.viewport img")) {
    control.addEventListener("click", () => setZoom(!preview.classList.contains("zoomed")));
  }
  for (const button of all("[data-faq]")) {
    button.addEventListener("click", () => {
      const selected = one("#faq-" + button.dataset.faq);
      all("#faq details").forEach(item => { item.open = item === selected; });
      faq.showModal();
      one(".faq-body").scrollTop = selected.offsetTop;
      selected.querySelector("summary").focus({preventScroll:true});
    });
  }
  function documentURL(lang, key, section) {
    const base = root.dataset.standalone ? "https://sachenkolabs.tech/sorbium/" : "";
    return base + lang + "/" + key + ".html" + (section ? "#" + section : "");
  }
  function showDocument(key, lang, section = "") {
    const copy = window.AICopy[lang];
    const template = one("#text-" + lang + "-" + key);
    pane.replaceChildren(template.content.cloneNode(true));
    reader.lang = lang;
    reader.dataset.current = key;
    reader.dataset.section = section;
    reader.setAttribute("aria-label", pane.querySelector("h1").textContent);
    reader.querySelector(".doc-languages").setAttribute("aria-label", copy.language);
    const close = reader.querySelector(".close");
    close.setAttribute("aria-label", copy.close);
    close.title = copy.close;
    all("[data-edition]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.edition === lang)));
    one("#open-doc").href = documentURL(lang, key, section);
    if (faq.open) faq.close();
    one("#open-doc span").textContent = copy.openDoc;
    if (policy.open) policy.close();
    if (!reader.open) reader.showModal();
    pane.scrollTop = 0;
    const target = section && pane.querySelector("#" + section);
    if (target) pane.scrollTop = target.getBoundingClientRect().top - pane.getBoundingClientRect().top - 16;
    pane.focus({preventScroll:true});
  }
  for (const link of all("[data-doc]")) {
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showDocument(link.dataset.doc, root.lang, link.dataset.section);
    });
  }
  for (const button of all("[data-edition]")) {
    button.addEventListener("click", () => {
      if (reader.lang !== button.dataset.edition) showDocument(reader.dataset.current, button.dataset.edition, reader.dataset.section);
    });
  }
  pane.addEventListener("click", event => {
    const link = event.target.closest("[data-related]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showDocument(link.dataset.related, reader.lang);
  });
  one("#privacy").addEventListener("click", () => policy.showModal());
  for (const dialog of [policy, reader, viewer, sceneViewer, faq]) {
    dialog.querySelector(".close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  }
  function bindCopy(button, source, feedback) {
    let clearFeedback;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(source.textContent.trim());
        feedback.textContent = words.copied;
        clearTimeout(clearFeedback);
        clearFeedback = setTimeout(() => { feedback.textContent = ""; }, 1800);
      } catch {
        const range = document.createRange();
        range.selectNodeContents(source);
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(range);
      }
    });
  }
  bindCopy(one("#copy"), one(".contact [data-email]"), one("#feedback"));
  bindCopy(one("#copy-iban"), one("#iban"), one("#iban-feedback"));

  function message(key) {
    failure.dataset.message = key;
    failure.firstChild.textContent = words[key];
    failure.hidden = false;
  }
  function invalid(field, key) {
    const el = one("#" + field);
    const error = one("#" + field + "-error");
    el.setAttribute("aria-invalid", String(Boolean(key)));
    error.hidden = !key;
    if (key) {
      error.dataset.t = key;
      error.textContent = words[key];
    }
  }
  form.addEventListener("input", event => {
    if (!["name","contact","terms"].includes(event.target.id)) return;
    invalid(event.target.id, null);
    failure.hidden = true;
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (send.disabled || form.hidden) return;
    const name = one("#name").value.trim();
    const contact = one("#contact").value.trim();
    const fields = window.checkRequest({name, contact});
    // The lead relay also accepts Telegram usernames. A paid preorder needs a receipt email.
    if (contact.startsWith("@")) fields.contact = "invalidContact";
    if (!terms.checked) fields.terms = "required";
    for (const id of ["name","contact","terms"]) invalid(id, fields[id]);
    const first = Object.keys(fields)[0];
    if (first) return one("#" + first).focus();
    const url = form.dataset.payment;
    if (root.dataset.pages !== "true" || form.dataset.delivery !== "telegram" ||
        !/^https?:$/.test(location.protocol) || !/^https:\/\/secure\.wayforpay\.com\/button\/[a-zA-Z0-9_-]+$/.test(url || "")) {
      return message("offline");
    }
    const lang = root.lang;
    const body = JSON.stringify({name, contact, lang, website:one("#website").value});
    failure.hidden = true;
    send.disabled = terms.disabled = true;
    send.textContent = words.sending;
    for (const field of form.querySelectorAll("input:not([type=checkbox])")) field.readOnly = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const result = await fetch(form.action, {
        method:"POST", headers:{"Content-Type":"application/json"}, body, signal:controller.signal,
        credentials:"omit", redirect:"error", referrerPolicy:"no-referrer", cache:"no-store"
      });
      if (result.status === 429) return message("rateLimited");
      if (!result.ok || (await result.json())?.delivered !== true) throw new Error("Unavailable");
    } catch {
      return message("telegramError");
    } finally {
      clearTimeout(timeout);
      send.disabled = terms.disabled = false;
      send.textContent = words.send;
      for (const field of form.querySelectorAll("input:not([type=checkbox])")) field.readOnly = false;
    }
    // Only the lead reached Telegram. Payment is confirmed independently in WayForPay.
    try { sessionStorage.setItem("sorbium.checkout.lang", lang); } catch {}
    terms.checked = false;
    form.hidden = true;
    success.hidden = false;
    payment.href = url;
    success.focus({preventScroll:true});
    // A fixed hosted URL, without personal data or any redirect target from the query string.
    location.assign(url);
  });
  one(".again").addEventListener("click", () => {
    form.hidden = false;
    success.hidden = true;
    payment.removeAttribute("href");
    one("#name").focus({preventScroll:true});
  });
  translate(locale());
  introduceDemo();
})();
