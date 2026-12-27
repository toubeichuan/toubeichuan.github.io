// Start mounting and initializing the WebGL ambient gallery immediately on DOMContentLoaded
// (parallel to Markdown loading) while keeping homepage:ready sync for section badges.
function initGalleryStage() {
  const mount =
    document.getElementById("gallery-stage-mount") ||
    document.getElementById("gallery-mount");
  const template = document.getElementById("gallery-template");
  if (!mount || !template || mount.children.length) return;
  mount.append(template.content.cloneNode(true));
  import("../../assets/js/gallery.js?v=d0a6dca5faf2").catch((error) => {
    console.error(error);
    const heading = mount.querySelector(".gallery-empty h2");
    const text = mount.querySelector(".gallery-empty p");
    if (heading) heading.textContent = "The gallery couldn’t be loaded.";
    if (text) text.textContent = "Please refresh to try again.";
  });
}

document.addEventListener("DOMContentLoaded", initGalleryStage, { once: true });
document.addEventListener("homepage:ready", initGalleryStage, { once: true });
