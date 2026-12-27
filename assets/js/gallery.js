import { normalizePhotos, pageOf } from "./gallery-model.mjs?v=7130bfa2c66c";
import { createCinemaRenderer } from "./gallery-webgl.mjs?v=2681557e75d4";

const root = document.querySelector("#photo-gallery");
if (root) {
  const stage = document.getElementById("gallery-stage");
  const canvas = document.getElementById("gallery-webgl-canvas");
  const fallbackBg = stage?.querySelector(".gallery-fallback-bg");
  const pageLayout = document.querySelector(".page-layout");
  const footer = document.querySelector("footer.bg-bottom");

  const hitLayer = root.querySelector(".cinema-hit-layer");
  const cinemaPrev = root.querySelector(".cinema-prev");
  const cinemaNext = root.querySelector(".cinema-next");
  const cinemaIndex = root.querySelector(".cinema-index");
  const cinemaCaption = root.querySelector(".cinema-caption-text");
  const filmstrip = root.querySelector(".cinema-filmstrip");
  const fitBtn = root.querySelector(".cinema-fit-btn");
  const indexBtn = root.querySelector(".cinema-index-btn");
  const exitBtn = root.querySelector(".gallery-exit-btn");

  const indexDrawer = root.querySelector("#gallery-index-drawer");
  const indexCloseBtn = root.querySelector(".gallery-index-close");
  const grid = root.querySelector(".gallery-grid");
  const more = root.querySelector(".gallery-more");
  const empty = root.querySelector(".gallery-empty");
  const count = root.querySelector(".gallery-count");
  const inlineCount = document.getElementById("gallery-inline-count");

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  let all = [];
  let filtered = [];
  let loaded = 0;
  let active = 0;
  let savedScrollY = 0;
  let inGalleryMode = false;
  let inFitMode = false;
  let indexOpen = false;
  let wheelCooldown = 0;
  let filmstripBuilt = false;
  let indexGridBuilt = false;

  const localURL = (path) =>
    new URL(path.replace(/^\//, ""), new URL("./", location.href)).href;

  function pickInitialPhotoIndex(total) {
    if (!Number.isFinite(total) || total <= 1) return 0;
    const storageKey = "jianfeng-gallery-last-bg";
    let last = -1;
    try {
      const saved = Number(window.sessionStorage.getItem(storageKey));
      if (Number.isInteger(saved) && saved >= 0 && saved < total) {
        last = saved;
      }
    } catch {
      // Fall back to pure random selection when sessionStorage is unavailable.
    }
    let chosen = Math.floor(Math.random() * total);
    if (last >= 0 && total > 1) {
      const offset = Math.floor(Math.random() * (total - 1));
      chosen = offset >= last ? offset + 1 : offset;
    }
    try {
      window.sessionStorage.setItem(storageKey, String(chosen));
    } catch {
      // Ignore storage errors.
    }
    return chosen;
  }

  const renderer = canvas
    ? createCinemaRenderer(canvas, { reducedMotion })
    : null;
  if (!renderer && stage) {
    stage.classList.add("no-webgl");
  }

  function formatShortDate(value) {
    if (!value) return "";
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return value;
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const month = months[Number(match[2]) - 1];
    return month ? `${month} ${match[1]}` : value;
  }

  function updateFallbackBackground(photo) {
    // Skip entirely when WebGL is active so the browser never downloads a duplicate full-res background!
    if (renderer || !fallbackBg || !photo) return;
    const url = inGalleryMode ? photo.src : photo.thumbnail;
    fallbackBg.style.backgroundImage = `url("${localURL(url)}")`;
  }

  function updateCountBadges() {
    const inlineCountEl = document.getElementById("gallery-inline-count");
    const countText =
      loaded > 0 && loaded < filtered.length
        ? `${loaded} of ${filtered.length} photographs`
        : `${filtered.length} photographs`;
    if (count) count.textContent = countText;
    if (inlineCountEl) {
      inlineCountEl.textContent = countText;
      inlineCountEl.hidden = filtered.length === 0;
    }
  }

  function setForegroundInert(isInert) {
    for (const el of [pageLayout, footer]) {
      if (!el) continue;
      el.inert = isInert;
      if (isInert) {
        el.setAttribute("aria-hidden", "true");
      } else {
        el.removeAttribute("aria-hidden");
      }
    }
    if (stage) {
      stage.inert = !isInert;
      if (isInert) {
        stage.removeAttribute("aria-hidden");
      } else {
        stage.setAttribute("aria-hidden", "true");
      }
    }
  }

  function syncNavActiveForGallery(activeGallery) {
    const links = document.querySelectorAll("#navbar-items .nav-link");
    links.forEach((link) => {
      const isGalleryLink = link.getAttribute("href") === "#gallery";
      if (activeGallery) {
        link.classList.toggle("active", isGalleryLink);
      } else if (isGalleryLink) {
        link.classList.remove("active");
      }
    });
  }

  function syncActiveUI(index) {
    if (!filtered.length) return;
    active = ((index % filtered.length) + filtered.length) % filtered.length;
    const photo = filtered[active];

    if (cinemaIndex) {
      const cur = String(active + 1).padStart(2, "0");
      const tot = String(filtered.length).padStart(2, "0");
      cinemaIndex.textContent = `${cur} / ${tot}`;
    }
    if (cinemaCaption) {
      cinemaCaption.textContent =
        [photo.title, photo.location, formatShortDate(photo.date)]
          .filter(Boolean)
          .join(" · ") || "Photography";
    }

    filmstrip?.querySelectorAll(".filmstrip-thumb").forEach((btn, idx) => {
      const isCurrent = idx === active;
      btn.classList.toggle("is-active", isCurrent);
      btn.setAttribute("aria-current", isCurrent ? "true" : "false");
    });

    document
      .querySelectorAll(".sidebar-gallery-thumb")
      .forEach((btn, idx) => {
        btn.classList.toggle("is-active", idx === active);
      });

    updateFallbackBackground(photo);
  }

  function selectCinemaPhoto(index, { direction = 1, immediate = false } = {}) {
    if (!filtered.length) return;
    const normalized =
      ((index % filtered.length) + filtered.length) % filtered.length;
    syncActiveUI(normalized);
    renderer?.goTo(normalized, { direction, immediate });
  }

  function stepCinema(delta) {
    if (!filtered.length) return;
    selectCinemaPhoto(active + delta, { direction: delta >= 0 ? 1 : -1 });
  }

  function setIndexDrawerOpen(open) {
    indexOpen = Boolean(open);
    if (!indexDrawer) return;
    if (indexOpen && !indexGridBuilt && filtered.length) {
      indexGridBuilt = true;
      appendPage();
    }
    indexDrawer.hidden = !indexOpen;
    document.body.classList.toggle("gallery-index-open", indexOpen);
    indexBtn?.setAttribute("aria-expanded", indexOpen ? "true" : "false");
    if (indexOpen) {
      indexCloseBtn?.focus({ preventScroll: true });
    } else {
      indexBtn?.focus({ preventScroll: true });
    }
  }

  function setFitMode(contain) {
    inFitMode = Boolean(contain);
    renderer?.setFitMode(inFitMode);
    document.body.classList.toggle("gallery-fit-mode", inFitMode);
    if (fitBtn) {
      fitBtn.setAttribute("aria-pressed", inFitMode ? "true" : "false");
      const lbl = fitBtn.querySelector(".cinema-btn-label");
      if (lbl) lbl.textContent = inFitMode ? "Fill" : "Fit";
    }
  }

  function enterGalleryMode({ updateHash = true, photoIndex = null } = {}) {
    if (!filmstripBuilt && filtered.length) {
      filmstripBuilt = true;
      renderFilmstrip(filtered);
    }
    if (photoIndex !== null && filtered.length) {
      const dir = photoIndex >= active ? 1 : -1;
      selectCinemaPhoto(photoIndex, { direction: dir });
    }
    if (inGalleryMode) return;

    savedScrollY = window.scrollY;
    inGalleryMode = true;
    document.body.classList.add("gallery-mode");
    setForegroundInert(true);
    syncNavActiveForGallery(true);
    renderer?.setGalleryMode(true);
    updateFallbackBackground(filtered[active]);

    if (updateHash && location.hash !== "#gallery") {
      history.pushState({ galleryMode: true }, "", "#gallery");
    }
    requestAnimationFrame(() => {
      exitBtn?.focus({ preventScroll: true });
    });
  }

  function exitGalleryMode({ targetId = null, updateHash = true } = {}) {
    if (!inGalleryMode) return;
    if (indexOpen) setIndexDrawerOpen(false);
    if (inFitMode) setFitMode(false);

    inGalleryMode = false;
    document.body.classList.remove("gallery-mode");
    setForegroundInert(false);
    syncNavActiveForGallery(false);
    renderer?.setGalleryMode(false);

    if (targetId) {
      if (updateHash && location.hash !== `#${targetId}`) {
        history.pushState(null, "", `#${targetId}`);
      }
      const target = document.getElementById(targetId);
      if (target) {
        requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: "smooth" });
        });
      }
    } else {
      if (updateHash && location.hash === "#gallery") {
        history.pushState(null, "", location.pathname + location.search);
      }
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollY, behavior: "instant" });
      });
    }
  }

  function renderFilmstrip(photos) {
    if (!filmstrip) return;
    const fragment = document.createDocumentFragment();
    photos.slice(0, 12).forEach((photo, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filmstrip-thumb";
      btn.setAttribute("role", "listitem");
      btn.setAttribute(
        "aria-label",
        `Show photograph ${index + 1} of ${photos.length}`,
      );
      if (index === active) {
        btn.classList.add("is-active");
        btn.setAttribute("aria-current", "true");
      }
      const img = document.createElement("img");
      img.src = localURL(photo.thumbnail);
      img.alt = photo.alt;
      img.width = photo.width;
      img.height = photo.height;
      img.loading = "eager";
      img.decoding = "async";
      btn.append(img);
      btn.addEventListener("click", () => {
        const dir = index >= active ? 1 : -1;
        selectCinemaPhoto(index, { direction: dir });
      });
      fragment.append(btn);
    });
    filmstrip.replaceChildren(fragment);
  }

  function renderSidebarPreview(photos) {
    const preview = document.getElementById("sidebar-gallery-preview");
    const strip = preview?.querySelector(".sidebar-gallery-strip");
    if (!preview || !strip) return;
    if (!photos.length) {
      preview.hidden = true;
      strip.replaceChildren();
      return;
    }
    const fragment = document.createDocumentFragment();
    photos.slice(0, 3).forEach((photo, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sidebar-gallery-thumb";
      if (index === active) btn.classList.add("is-active");
      btn.setAttribute(
        "aria-label",
        `Enter cinema gallery at photograph ${index + 1} of ${photos.length}`,
      );
      const img = document.createElement("img");
      img.src = localURL(photo.thumbnail);
      img.alt = photo.alt;
      img.width = photo.width;
      img.height = photo.height;
      img.loading = "eager";
      img.decoding = "async";
      btn.append(img);
      btn.addEventListener("click", () => {
        enterGalleryMode({ photoIndex: index });
      });
      fragment.append(btn);
    });
    strip.replaceChildren(fragment);
    preview.hidden = false;
  }

  function appendPage() {
    const batch = pageOf(filtered, loaded);
    const fragment = document.createDocumentFragment();
    batch.forEach((photo, offset) => {
      const index = loaded + offset;
      const figure = document.createElement("figure");
      figure.className = "photo-card";
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", `View ${photo.title || photo.alt}`);
      const img = document.createElement("img");
      img.width = photo.width;
      img.height = photo.height;
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = photo.alt;
      img.src = localURL(photo.thumbnail);
      img.sizes = "(max-width: 600px) 94vw, (max-width: 980px) 46vw, 31vw";
      img.srcset = photo.variants
        .map((variant) => `${localURL(variant.src)} ${variant.width}w`)
        .join(", ");
      img.addEventListener(
        "error",
        () => {
          img.hidden = true;
          const message = document.createElement("span");
          message.className = "photo-unavailable";
          message.textContent = "Photograph unavailable";
          button.append(message);
        },
        { once: true },
      );
      button.append(img);
      const overlay = document.createElement("span");
      overlay.className = "photo-card-overlay";
      overlay.setAttribute("aria-hidden", "true");
      const meta = document.createElement("span");
      meta.className = "photo-card-meta";
      meta.textContent =
        [photo.location, formatShortDate(photo.date)]
          .filter(Boolean)
          .join(" · ") || `#${String(index + 1).padStart(2, "0")}`;
      const expand = document.createElement("span");
      expand.className = "photo-card-expand";
      expand.textContent = "↗";
      overlay.append(meta, expand);
      button.append(overlay);
      button.addEventListener("click", () => {
        const dir = index >= active ? 1 : -1;
        setIndexDrawerOpen(false);
        selectCinemaPhoto(index, { direction: dir });
      });
      figure.append(button);
      if (photo.title) {
        const caption = document.createElement("figcaption");
        caption.textContent = photo.title;
        figure.append(caption);
      }
      fragment.append(figure);
    });
    grid.append(fragment);
    loaded += batch.length;
    more.hidden = loaded >= filtered.length;
    updateCountBadges();
  }

  function showCollection() {
    filtered = all;
    loaded = 0;
    filmstripBuilt = false;
    indexGridBuilt = false;
    grid.replaceChildren();
    empty.hidden = filtered.length > 0;
    // Defer building hidden filmstrip & index grid DOM until Gallery Mode is opened.
    if (inGalleryMode) {
      filmstripBuilt = true;
      renderFilmstrip(filtered);
    }
    updateCountBadges();
    syncActiveUI(active);
  }

  function bindCinemaInteractions() {
    window.addEventListener(
      "pointermove",
      (event) => {
        if (reducedMotion) return;
        const nx = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
        const ny = (event.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
        renderer?.setPointer(nx, ny);
      },
      { passive: true },
    );

    const themeObserver = new MutationObserver(() => {
      renderer?.applyTheme(document.documentElement.dataset.theme === "dark");
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    cinemaPrev?.addEventListener("click", () => stepCinema(-1));
    cinemaNext?.addEventListener("click", () => stepCinema(1));
    fitBtn?.addEventListener("click", () => setFitMode(!inFitMode));
    indexBtn?.addEventListener("click", () => setIndexDrawerOpen(!indexOpen));
    indexCloseBtn?.addEventListener("click", () => setIndexDrawerOpen(false));
    indexDrawer?.addEventListener("click", (event) => {
      if (event.target === indexDrawer) setIndexDrawerOpen(false);
    });
    exitBtn?.addEventListener("click", () => exitGalleryMode());

    if (hitLayer) {
      let dragState = null;

      hitLayer.addEventListener("pointerdown", (event) => {
        if (!inGalleryMode || indexOpen || event.button !== 0) return;
        dragState = { id: event.pointerId, startX: event.clientX };
        hitLayer.setPointerCapture(event.pointerId);
        hitLayer.classList.add("is-dragging");
      });

      hitLayer.addEventListener("pointermove", (event) => {
        if (!dragState || event.pointerId !== dragState.id) return;
        const dx = event.clientX - dragState.startX;
        const normalized = dx / Math.max(window.innerWidth * 0.45, 220);
        renderer?.setDrag(normalized);
      });

      const endDrag = (event) => {
        if (!dragState || event.pointerId !== dragState.id) return;
        const dx = event.clientX - dragState.startX;
        renderer?.setDrag(0);
        hitLayer.classList.remove("is-dragging");
        if (Math.abs(dx) > 55) {
          stepCinema(dx < 0 ? 1 : -1);
        }
        dragState = null;
      };

      hitLayer.addEventListener("pointerup", endDrag);
      hitLayer.addEventListener("pointercancel", endDrag);

      hitLayer.addEventListener("dblclick", () => {
        if (!inGalleryMode || indexOpen) return;
        setFitMode(!inFitMode);
      });
    }

    stage?.addEventListener(
      "wheel",
      (event) => {
        if (!inGalleryMode || indexOpen) return;
        const dominant =
          Math.abs(event.deltaX) > Math.abs(event.deltaY)
            ? event.deltaX
            : event.deltaY;
        if (Math.abs(dominant) < 16) return;
        event.preventDefault();
        const now = performance.now();
        if (now < wheelCooldown) return;
        wheelCooldown = now + 680;
        stepCinema(dominant > 0 ? 1 : -1);
      },
      { passive: false },
    );

    document.addEventListener("keydown", (event) => {
      if (!inGalleryMode) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (indexOpen) {
          setIndexDrawerOpen(false);
        } else {
          exitGalleryMode();
        }
        return;
      }
      if (indexOpen) return;
      if (event.key === "ArrowRight" || event.key === " ") {
        event.preventDefault();
        stepCinema(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepCinema(-1);
      } else if (event.key === "f" || event.key === "F") {
        event.preventDefault();
        setFitMode(!inFitMode);
      } else if (event.key === "g" || event.key === "G") {
        event.preventDefault();
        setIndexDrawerOpen(true);
      }
    });

    setForegroundInert(false);

    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[href^='#']");
      if (!link) return;
      const href = link.getAttribute("href");
      if (!href || href === "#") return;
      if (href === "#gallery" || link.hasAttribute("data-enter-gallery")) {
        event.preventDefault();
        enterGalleryMode();
        return;
      }
      if (inGalleryMode) {
        event.preventDefault();
        const targetId = href === "#page-top" ? "home" : href.slice(1);
        exitGalleryMode({ targetId });
      }
    });

    const syncFromLocation = () => {
      if (location.hash === "#gallery") {
        enterGalleryMode({ updateHash: false });
      } else if (inGalleryMode) {
        const targetId = location.hash ? location.hash.slice(1) : null;
        exitGalleryMode({ targetId, updateHash: false });
      }
    };
    window.addEventListener("hashchange", syncFromLocation);
    window.addEventListener("popstate", syncFromLocation);

    if (location.hash === "#gallery") {
      enterGalleryMode({ updateHash: false });
    }
  }

  more.addEventListener("click", () => {
    const oldCount = loaded;
    appendPage();
    grid.children[oldCount]?.querySelector("button")?.focus();
  });

  document.addEventListener("homepage:ready", updateCountBadges, { once: true });

  bindCinemaInteractions();

  fetch(root.dataset.source)
    .then((response) => {
      if (!response.ok) throw new Error("Photo collection unavailable");
      return response.json();
    })
    .then((data) => {
      all = normalizePhotos(data);
      active = pickInitialPhotoIndex(all.length);
      const resolvedPhotos = all.map((photo) => ({
        ...photo,
        src: localURL(photo.src),
        thumbnail: localURL(photo.thumbnail),
        variants: (photo.variants || []).map((v) => ({
          ...v,
          src: localURL(v.src),
        })),
      }));
      showCollection();
      renderSidebarPreview(all);
      renderer?.setPhotos(resolvedPhotos, active);
    })
    .catch(() => {
      empty.hidden = false;
      empty.querySelector("h2").textContent =
        "The collection couldn’t be loaded.";
      empty.querySelector("p").textContent =
        "Please refresh the page to try again.";
    });
}
