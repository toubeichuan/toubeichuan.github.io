const content_dir = "contents/";
const config_file = "config.yml";

const allowedUrlProtocols = ["http:", "https:", "mailto:", "tel:"];
const configOnlyKeys = [
  "profile",
  "nav",
  "sections",
  "backgrounds",
  "background-interval-ms",
  "background-overlay",
];

function renderProfile(profile = {}) {
  for (const [key, id] of Object.entries({
    name: "profile-name",
    affiliation: "profile-affiliation",
    location: "profile-location",
    "email-display": "profile-email",
  })) {
    const element = document.getElementById(id);
    if (element && typeof profile[key] === "string")
      element.textContent = profile[key];
  }
  for (const key of ["github", "scholar", "orcid"]) {
    const row = document.getElementById(`profile-${key}-row`);
    const link = document.getElementById(`profile-${key}`);
    if (!row || !link) continue;
    row.hidden = true;
    link.removeAttribute("href");
    if (!profile[key]) continue;
    try {
      const url = new URL(profile[key]);
      if (url.protocol !== "https:") continue;
      link.href = url.href;
      row.hidden = false;
    } catch {
      // Leave unconfigured or invalid profile links out of the contact list.
    }
  }
}

function stringifyValue(value) {
  return value == null ? "" : value.toString();
}

function decodeText(value) {
  const textarea = document.createElement("textarea");
  textarea.innerHTML = String(value);
  return textarea.value;
}

function setElementValue(element, value) {
  if (value && typeof value === "object") {
    if ("text" in value) {
      element.textContent = decodeText(value.text);
    }
    if ("href" in value && element instanceof HTMLAnchorElement) {
      element.href = value.href;
    }
    return;
  }

  element.textContent = decodeText(value);
}

function renderNavigation(navItems) {
  const navbarItems = document.getElementById("navbar-items");
  if (!navbarItems || !Array.isArray(navItems)) {
    return;
  }

  navbarItems.replaceChildren();

  navItems.forEach((item) => {
    if (!item || !item.text || !item.href) {
      return;
    }

    const listItem = document.createElement("li");
    const link = document.createElement("a");

    listItem.className = "nav-item";
    link.className = "nav-link me-lg-3";
    link.href = item.href;
    link.textContent = decodeText(item.text);

    listItem.appendChild(link);
    navbarItems.appendChild(listItem);
  });
}

function normalizeSections(sections) {
  if (!Array.isArray(sections)) {
    return [];
  }

  return sections
    .map((section) => {
      if (typeof section === "string" && section.trim() !== "") {
        return {
          id: section,
          nav: section.toUpperCase(),
          href: "#" + section,
        };
      }

      if (!section || typeof section !== "object" || !section.id) {
        return null;
      }

      return {
        id: section.id,
        nav: section.nav || section.text || section.id.toUpperCase(),
        title:
          section.title ||
          section.heading ||
          section.nav ||
          section.text ||
          section.id.toUpperCase(),
        icon: section.icon || "",
        href: section.href || "#" + section.id,
      };
    })
    .filter(Boolean);
}

function getNavigationItems(yml) {
  const sections = normalizeSections(yml.sections);
  if (sections.length > 0) {
    return sections.map((section) => ({
      text: section.nav,
      href: section.href,
    }));
  }

  return Array.isArray(yml.nav) ? yml.nav : [];
}

function activateScrollSpy() {
  const mainNav = document.body.querySelector("#mainNav");
  if (mainNav) {
    new bootstrap.ScrollSpy(document.body, {
      target: "#mainNav",
      offset: 108,
    });
  }
}

function bindNavbarScrollState() {
  const mainNav = document.getElementById("mainNav");
  if (!mainNav) return;
  const sync = () => {
    mainNav.classList.toggle("nav-scrolled", window.scrollY > 12);
  };
  sync();
  window.addEventListener("scroll", sync, { passive: true });
}

function bindResponsiveNavbar() {
  const navbarToggler = document.body.querySelector(".navbar-toggler");
  const responsiveNavItems = [].slice.call(
    document.querySelectorAll("#navbarResponsive .nav-link"),
  );

  responsiveNavItems.map(function (responsiveNavItem) {
    responsiveNavItem.addEventListener("click", () => {
      if (
        navbarToggler &&
        window.getComputedStyle(navbarToggler).display !== "none"
      ) {
        navbarToggler.click();
      }
    });
  });
}

function renderSections(sections) {
  const sectionsContainer = document.getElementById("sections");
  if (!sectionsContainer) {
    return;
  }

  sectionsContainer.replaceChildren();

  sections.forEach((section, index) => {
    const sectionElement = document.createElement("section");
    const container = document.createElement("div");
    const header = document.createElement("header");
    const title = document.createElement(section.id === "home" ? "h1" : "h2");
    const body = document.createElement("div");

    sectionElement.id = section.id;
    sectionElement.className = [
      index % 2 === 0
        ? "bg-gradient-primary-to-secondary-light"
        : "bg-gradient-primary-to-secondary-gray",
    ].join(" ");

    container.className = "container px-5";

    if (section.titleId) {
      title.id = section.titleId;
    }

    if (section.icon) {
      const icon = document.createElement("i");
      icon.classList.add("bi", section.icon);
      title.appendChild(icon);
      title.appendChild(document.createTextNode("\u00a0"));
    }

    title.appendChild(document.createTextNode(decodeText(section.title)));
    body.className = "main-body";
    body.id = section.id + "-md";

    header.appendChild(title);
    container.appendChild(header);
    container.appendChild(body);
    sectionElement.appendChild(container);
    sectionsContainer.appendChild(sectionElement);
  });
}

function normalizeBackgrounds(backgrounds) {
  if (Array.isArray(backgrounds)) {
    return backgrounds.filter(
      (background) =>
        typeof background === "string" && background.trim() !== "",
    );
  }

  if (typeof backgrounds === "string" && backgrounds.trim() !== "") {
    return [backgrounds];
  }

  return [];
}

function chooseInitialBackgroundIndex(backgroundCount) {
  if (!Number.isFinite(backgroundCount) || backgroundCount <= 1) {
    return 0;
  }

  return Math.floor(Math.random() * backgroundCount);
}

window.chooseInitialBackgroundIndex = chooseInitialBackgroundIndex;

function initBackgroundSlideshow(yml) {
  const backgrounds = normalizeBackgrounds(yml.backgrounds);
  const layers = [...document.querySelectorAll(".top-section-bg")];
  const interval = Number(yml["background-interval-ms"]) || 7000;
  const overlay = Number(yml["background-overlay"]);

  if (Number.isFinite(overlay)) {
    document.documentElement.style.setProperty(
      "--top-section-overlay",
      Math.min(0.85, Math.max(0, overlay)),
    );
  }

  if (backgrounds.length === 0 || layers.length === 0) {
    return;
  }

  let activeLayer = 0;
  let activeBackground = chooseInitialBackgroundIndex(backgrounds.length);

  layers[activeLayer].style.backgroundImage =
    `url("${backgrounds[activeBackground]}")`;

  if (
    backgrounds.length === 1 ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  window.setInterval(
    () => {
      const nextLayer = activeLayer === 0 ? 1 : 0;
      activeBackground = (activeBackground + 1) % backgrounds.length;

      layers[nextLayer].style.backgroundImage =
        `url("${backgrounds[activeBackground]}")`;
      layers[nextLayer].classList.add("top-section-bg-active");
      layers[activeLayer].classList.remove("top-section-bg-active");
      activeLayer = nextLayer;
    },
    Math.max(2500, interval),
  );
}

function sanitizeMarkdownHtml(html) {
  const template = document.createElement("template");
  template.innerHTML = html;

  template.content
    .querySelectorAll(
      "script, style, iframe, object, embed, link, meta, base, form, input, button",
    )
    .forEach((node) => {
      node.remove();
    });

  template.content.querySelectorAll("*").forEach((node) => {
    [...node.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();

      if (name.startsWith("on")) {
        node.removeAttribute(attribute.name);
        return;
      }

      if (["href", "src"].includes(name)) {
        try {
          const url = new URL(value, window.location.href);
          if (!allowedUrlProtocols.includes(url.protocol)) {
            node.removeAttribute(attribute.name);
          }
        } catch {
          node.removeAttribute(attribute.name);
        }
      }
    });
  });

  return template.innerHTML;
}

function typesetMath() {
  if (!window.MathJax || !MathJax.startup || !MathJax.typesetPromise) {
    return Promise.resolve();
  }

  return MathJax.startup.promise.then(() => MathJax.typesetPromise());
}

function loadConfig() {
  return fetch(content_dir + config_file + "?v=00f86cd09ed1")
    .then((response) => {
      if (!response.ok) throw new Error("Content unavailable");
      return response.text();
    })
    .then((text) => jsyaml.load(text) || {})
    .catch((error) => {
      console.error(error);
      const target = document.getElementById("sections");
      if (target)
        target.textContent =
          "The homepage could not be loaded. Please refresh to try again.";
      throw error;
    });
}

function applyConfig(yml) {
  Object.keys(yml).forEach((key) => {
    if (configOnlyKeys.includes(key)) {
      return;
    }

    const element = document.getElementById(key);
    const value = yml[key];

    if (!element) {
      console.log("Unknown id and value: " + key + "," + stringifyValue(value));
      return;
    }

    try {
      setElementValue(element, value);
    } catch {
      console.log("Invalid id and value: " + key + "," + stringifyValue(value));
    }
  });
}

function getConfiguredSections(yml) {
  const sections = normalizeSections(yml.sections);
  if (sections.length > 0) {
    return sections.map((section) => section.id);
  }

  return [...document.querySelectorAll('[id$="-md"]')].map((element) => {
    return element.id.replace(/-md$/, "");
  });
}

const contentVersion = "ec317d1057ad";

function loadMarkdownSection(name) {
  return fetch(content_dir + name + ".md?v=" + contentVersion)
    .then((response) => {
      if (!response.ok) throw new Error("Content unavailable");
      return response.text();
    })
    .then((markdown) => {
      const target = document.getElementById(name + "-md");
      if (!target) {
        console.log("Unknown markdown section: " + name);
        return;
      }

      const html = sanitizeMarkdownHtml(marked.parse(markdown));
      target.innerHTML = html;
    })
    .catch((error) => {
      console.error(error);
      const target = document.getElementById(name + "-md");
      if (target)
        target.textContent =
          "This section could not be loaded. Please refresh to try again.";
    });
}

function markSiteReady() {
  document.body.classList.remove("site-loading");
  document.body.classList.add("site-ready");
  document.dispatchEvent(new Event("homepage:ready"));
  if (location.hash && location.hash !== "#gallery") {
    requestAnimationFrame(() => {
      const target = document.getElementById(
        decodeURIComponent(location.hash.slice(1)),
      );
      if (target) target.scrollIntoView({ behavior: "instant" });
    });
  }
}

window.addEventListener("DOMContentLoaded", (event) => {
  marked.use({ mangle: false, headerIds: false });

  loadConfig()
    .then((yml) => {
      applyConfig(yml);
      renderProfile(yml.profile);
      const sections = normalizeSections(yml.sections);

      renderNavigation(getNavigationItems(yml));
      renderSections(sections);
      initBackgroundSlideshow(yml);
      bindResponsiveNavbar();
      bindNavbarScrollState();

      return Promise.all(getConfiguredSections(yml).map(loadMarkdownSection));
    })
    .then(() => {
      activateScrollSpy();
      return typesetMath();
    })
    .catch((error) => console.log(error))
    .finally(() => markSiteReady());
});
