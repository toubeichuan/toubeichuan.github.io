document.addEventListener(
  "homepage:ready",
  async () => {
    const mount =
      document.getElementById("gallery-stage-mount") ||
      document.getElementById("gallery-mount");
    const template = document.getElementById("gallery-template");
    if (!mount || !template || mount.children.length) return;
    mount.append(template.content.cloneNode(true));
    try {
      await import("../../assets/js/gallery.js?v=5e244e7a29d0");
    } catch (error) {
      console.error(error);
      const heading = mount.querySelector(".gallery-empty h2");
      const text = mount.querySelector(".gallery-empty p");
      if (heading) heading.textContent = "The gallery couldn’t be loaded.";
      if (text) text.textContent = "Please refresh to try again.";
    }
  },
  { once: true },
);
