document.addEventListener(
  "homepage:ready",
  async () => {
    const mount = document.getElementById("gallery-mount");
    const template = document.getElementById("gallery-template");
    if (!mount || !template || mount.children.length) return;
    mount.append(template.content.cloneNode(true));
    try {
      await import("../../assets/js/gallery.js?v=e7ee20d024dd");
    } catch (error) {
      console.error(error);
      mount.querySelector(".gallery-empty h2").textContent =
        "The gallery couldn’t be loaded.";
      mount.querySelector(".gallery-empty p").textContent =
        "Please refresh to try again.";
    }
  },
  { once: true },
);
