import { normalizePhotos, selectAlbum, pageOf } from "./gallery-model.mjs";

const root = document.querySelector("#photo-gallery");
if (root) {
  const grid = root.querySelector(".gallery-grid");
  const more = root.querySelector(".gallery-more");
  const empty = root.querySelector(".gallery-empty");
  const toolbar = root.querySelector(".gallery-toolbar");
  const albums = root.querySelector(".gallery-albums");
  const count = root.querySelector(".gallery-count");
  const dialog = document.querySelector("#photo-viewer");
  const largeImage = dialog.querySelector(".viewer-image");
  const previous = dialog.querySelector(".viewer-prev");
  const next = dialog.querySelector(".viewer-next");
  const error = dialog.querySelector(".viewer-error");
  let all = [];
  let filtered = [];
  let loaded = 0;
  let active = 0;
  let opener;
  let oldOverflow = "";

  const localURL = (path) =>
    new URL(path.replace(/^\//, ""), new URL("./", location.href)).href;

  function showPhoto(index) {
    active = index;
    const photo = filtered[index];
    error.hidden = true;
    largeImage.hidden = false;
    largeImage.alt = photo.alt;
    largeImage.src = localURL(photo.src);
    dialog.querySelector(".viewer-position").textContent =
      `${index + 1} / ${filtered.length}`;
    dialog.querySelector(".viewer-caption h2").textContent = photo.title;
    dialog.querySelector(".viewer-caption p").textContent = [
      photo.album,
      photo.location,
      photo.date,
    ]
      .filter(Boolean)
      .join(" · ");
    previous.disabled = index === 0;
    next.disabled = index === filtered.length - 1;
  }

  function openPhoto(index, button) {
    opener = button;
    showPhoto(index);
    oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    dialog.querySelector(".viewer-close").focus();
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
      button.setAttribute("aria-haspopup", "dialog");
      const img = document.createElement("img");
      img.width = photo.width;
      img.height = photo.height;
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = photo.alt;
      img.src = localURL(photo.thumbnail);
      img.sizes = "(max-width: 500px) 95vw, (max-width: 800px) 46vw, 300px";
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
      button.addEventListener("click", () => openPhoto(index, button));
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
    count.textContent = `${loaded} of ${filtered.length} photographs`;
  }

  function setAlbum(album) {
    filtered = selectAlbum(all, album);
    loaded = 0;
    grid.replaceChildren();
    empty.hidden = filtered.length > 0;
    appendPage();
  }

  more.addEventListener("click", () => {
    const oldCount = loaded;
    appendPage();
    grid.children[oldCount]?.querySelector("button")?.focus();
  });
  previous.addEventListener("click", () => {
    if (active > 0) showPhoto(active - 1);
  });
  next.addEventListener("click", () => {
    if (active < filtered.length - 1) showPhoto(active + 1);
  });
  dialog
    .querySelector(".viewer-close")
    .addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    document.body.style.overflow = oldOverflow;
    largeImage.removeAttribute("src");
    opener?.focus();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" && active > 0) {
      event.preventDefault();
      showPhoto(active - 1);
    }
    if (event.key === "ArrowRight" && active < filtered.length - 1) {
      event.preventDefault();
      showPhoto(active + 1);
    }
  });
  largeImage.addEventListener("error", () => {
    largeImage.hidden = true;
    error.hidden = false;
  });
  let touch;
  const stage = dialog.querySelector(".viewer-image-wrap");
  stage.addEventListener(
    "touchstart",
    (event) => {
      touch =
        event.touches.length === 1
          ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
          : null;
    },
    { passive: true },
  );
  stage.addEventListener(
    "touchend",
    (event) => {
      if (!touch || !event.changedTouches.length) return;
      const dx = event.changedTouches[0].clientX - touch.x;
      const dy = event.changedTouches[0].clientY - touch.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0 && active < filtered.length - 1) showPhoto(active + 1);
        if (dx > 0 && active > 0) showPhoto(active - 1);
      }
      touch = null;
    },
    { passive: true },
  );
  stage.addEventListener("touchcancel", () => {
    touch = null;
  });

  fetch(root.dataset.source)
    .then((response) => {
      if (!response.ok) throw new Error("Photo collection unavailable");
      return response.json();
    })
    .then((data) => {
      all = normalizePhotos(data);
      toolbar.hidden = all.length === 0;
      const names = [...new Set(all.map((photo) => photo.album))];
      if (names.length > 1) {
        [null, ...names].forEach((name) => {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = name === null ? "All photographs" : name;
          button.setAttribute("aria-pressed", String(name === null));
          button.addEventListener("click", () => {
            for (const child of albums.children)
              child.setAttribute("aria-pressed", String(child === button));
            setAlbum(name);
          });
          albums.append(button);
        });
      }
      setAlbum(null);
    })
    .catch(() => {
      empty.hidden = false;
      empty.querySelector("h2").textContent =
        "The collection couldn’t be loaded.";
      empty.querySelector("p").textContent =
        "Please refresh the page to try again.";
    });
}
