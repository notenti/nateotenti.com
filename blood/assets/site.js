// What runs in the browser, ported as it was from the Astro site. Blood renders the pages.

// Theme: with nothing stored the site follows the system setting.
{
  const KEY = "theme";
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  const current = () => root.dataset.theme ?? (media.matches ? "dark" : "light");
  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const next = current() === "dark" ? "light" : "dark";
    const system = media.matches ? "dark" : "light";
    try {
      if (next === system) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch {
    }
    if (next === system) delete root.dataset.theme;
    else root.dataset.theme = next;
  });
}

// Nate's notes: one open at a time; Escape or a click elsewhere closes it.
{
  const toggles = [...document.querySelectorAll(".comment-toggle")];
  const panelFor = (btn) => document.getElementById(btn.getAttribute("aria-controls"));
  const isOpen = (btn) => btn.getAttribute("aria-expanded") === "true";
  const setOpen = (btn, open) => {
    const panel = panelFor(btn);
    btn.setAttribute("aria-expanded", String(open));
    if (btn.hasAttribute("aria-label")) {
      btn.setAttribute("aria-label", open ? "Hide Nate's note" : "Show Nate's note");
    }
    if (!panel) return;
    if (open) {
      panel.style.setProperty("--nudge", "0px");
      const r = panel.getBoundingClientRect();
      const gutter = 16;
      const vw = document.documentElement.clientWidth;
      let nudge = 0;
      if (r.right > vw - gutter) nudge = vw - gutter - r.right;
      if (r.left + nudge < gutter) nudge = gutter - r.left;
      panel.style.setProperty("--nudge", `${nudge}px`);
    }
    panel.classList.toggle("is-open", open);
    if (open) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => panel.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }), reduce ? 0 : 160);
    }
  };
  const closeAll = (except) => toggles.forEach((b) => b !== except && isOpen(b) && setOpen(b, false));
  toggles.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = !isOpen(btn);
      closeAll(btn);
      setOpen(btn, open);
    });
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".comment-panel")) closeAll();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = toggles.find(isOpen);
    if (open) {
      closeAll();
      open.focus();
    }
  });
}

// Home: copy the email address and say so.
if (document.getElementById("copy-email")) {
  const btn = document.getElementById("copy-email");
  const toast = document.getElementById("copy-toast");
  let toastTimer = 0;
  const show = (text, ms) => {
    toast.textContent = text;
    toast.style.opacity = "1";
    toast.style.transform = "translateX(-50%) translateY(0)";
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(-50%) translateY(0.25rem)";
    }, ms);
  };
  btn.addEventListener("click", () => {
    const email = btn.dataset.email;
    Promise.resolve().then(() => navigator.clipboard.writeText(email)).then(() => show("copied!", 1500), () => show(email, 5e3));
  });
}

// Life: the posts drawer on small screens, a modal dialog that slides in and can be swiped closed.
{
  const drawer = document.getElementById("mobile-menu");
  const openBtn = document.getElementById("mobile-menu-toggle");
  if (drawer && openBtn) {
    const scroller = drawer.querySelector(".Drawer-scroller");
    const sheet = drawer.querySelector(".Drawer-sheet");
    const closeBtn = document.getElementById("mobile-menu-close");
    openBtn.setAttribute("aria-controls", "mobile-menu");
    openBtn.setAttribute("aria-expanded", "false");
    const openPosition = () => scroller.scrollWidth - scroller.clientWidth;
    // Slide the sheet out; the observer closes the dialog once it has left.
    const closeDrawer = () => scroller.scrollTo({ left: 0, behavior: "auto" });
    async function openDrawer() {
      drawer.showModal();
      if (!CSS.supports("scroll-initial-target", "nearest")) {
        scroller.scrollTo({ left: 0, behavior: "instant" });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      scroller.scrollTo({ left: openPosition(), behavior: "auto" });
    }
    const visibleThreshold = 1 / window.innerWidth;
    new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!drawer.open) return;
        if (entry.intersectionRatio < visibleThreshold) {
          drawer.close();
          openBtn.setAttribute("aria-expanded", "false");
        }
        if (entry.intersectionRatio === 1) openBtn.setAttribute("aria-expanded", "true");
      },
      { root: drawer, threshold: [visibleThreshold, 1] }
    ).observe(sheet);
    openBtn.addEventListener("click", openDrawer);
    closeBtn.addEventListener("click", closeDrawer);
    drawer.addEventListener("click", (event) => {
      if (!sheet.contains(event.target)) closeDrawer();
    });
    drawer.addEventListener("cancel", (event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeDrawer();
      }
    });
    if (!CSS.supports("animation-timeline: scroll()")) {
      scroller.addEventListener("scroll", () => {
        drawer.style.setProperty("--drawer-backdrop", String(scroller.scrollLeft / sheet.offsetWidth));
      });
    }
  }
}

// Life: photos fade in once they load.
{
  const containers = document.querySelectorAll(".photo-container");
  containers.forEach((container) => {
    const img = container.querySelector(".photo-image");
    if (img.complete && img.naturalHeight !== 0) {
      container.classList.add("loaded");
      img.classList.add("loaded");
    } else {
      img.addEventListener("load", () => {
        container.classList.add("loaded");
        img.classList.add("loaded");
      });
      img.addEventListener("error", () => {
        container.classList.add("loaded");
      });
    }
  });
}

// Life: click a photo to see it larger.
if (document.getElementById("lightbox")) {
  var lightbox = document.getElementById("lightbox");
  var lightboxImg = document.getElementById("lightbox-img");
  document.addEventListener("click", function(e) {
    var target = e.target;
    if (target && target.classList && target.classList.contains("lightbox-trigger")) {
      e.preventDefault();
      lightboxImg.src = target.dataset.full || target.currentSrc || target.src;
      lightboxImg.alt = target.alt || "";
      lightbox.showModal();
    }
  });
  lightbox.addEventListener("click", function() {
    lightbox.close();
  });
  lightbox.addEventListener("close", function() {
    lightboxImg.removeAttribute("src");
  });
}
