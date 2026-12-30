// One overlay for plain DOM controls. Elanor triggers keep their own
// positioned, Maui-styled tooltip; never give them a second popup.
export function watchTooltips() {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  const tip = document.createElement("div");
  tip.id = `maui-tip-${crypto.randomUUID()}`;
  tip.setAttribute("role", "tooltip");
  tip.dataset.mauiTipPopup = "";
  let owner: HTMLElement | null = null;
  let timer = 0;
  function hide() {
    clearTimeout(timer);
    if (owner) {
      const ids = owner.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
      if (ids.includes(tip.id)) {
        const remaining = ids.filter((id) => id !== tip.id).join(" ");
        if (remaining) owner.setAttribute("aria-describedby", remaining);
        else owner.removeAttribute("aria-describedby");
      }
    }
    owner = null;
    tip.remove();
  }
  function show(el: HTMLElement) {
    if (!el.isConnected || owner !== el) return hide();
    // Measure on demand: resizing the sidebar or zooming can change truncation.
    const label = el.matches("[data-coding-row]")
      ? el.querySelector<HTMLElement>("[data-coding-row-name]") : null;
    const clipped = label && label.scrollWidth > label.clientWidth;
    const text = el.dataset.mauiTip || el.dataset.mauiOriginalTitle || (clipped && label.textContent);
    if (!text || el.closest("[data-base-ui-tooltip-trigger]")) return hide();
    tip.textContent = text;
    (el.closest("dialog[open]") ?? document.body).append(tip);
    // The full session name is already the link's accessible name.
    if (!label || text !== label.textContent) {
      const ids = new Set((el.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
      ids.add(tip.id);
      el.setAttribute("aria-describedby", [...ids].join(" "));
    }
    const box = el.getBoundingClientRect();
    const x = box.left + (box.width - tip.offsetWidth) / 2;
    const y = box.top - tip.offsetHeight - 6;
    tip.style.left = `${Math.max(8, Math.min(x, innerWidth - tip.offsetWidth - 8))}px`;
    tip.style.top = `${y >= 8 ? y : Math.min(box.bottom + 6, innerHeight - tip.offsetHeight - 8)}px`;
  }
  const touchOnlyMedia = window.matchMedia("(hover: none) and (pointer: coarse)");
  let lastInputWasKeyboard = false;
  function markKeyboard(event: KeyboardEvent) {
    if (event.key === "Tab" || event.key.startsWith("Arrow")) lastInputWasKeyboard = true;
  }
  function markPointer() {
    lastInputWasKeyboard = false;
  }
  function enter(event: Event) {
    if (event instanceof PointerEvent && (event.buttons || event.pointerType === "touch")) return;
    if (event.type === "focusin" && touchOnlyMedia.matches && !lastInputWasKeyboard) return;
    const el =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-maui-tip],[data-maui-original-title],[data-coding-rail] [data-coding-row]")
        : null;
    if (el === owner) return;
    hide();
    if (!el || (event.type === "focusin" && !el.matches(":focus-visible"))) return;
    owner = el;
    timer = window.setTimeout(() => show(el), event.type === "focusin" ? 0 : 320);
  }
  function leave(event: FocusEvent | PointerEvent) {
    if (owner && (!(event.relatedTarget instanceof Node) || !owner.contains(event.relatedTarget))) hide();
  }
  // Normalize native titles supplied by other plugins. Preserve the fallback
  // accessible name for icon-only controls and restore titles on unload.
  function normalize(el: Element) {
    if (!(el instanceof HTMLElement) || !el.title || el.matches("iframe,style,link")) return;
    if (!el.textContent?.trim() && !el.matches("[aria-label],[aria-labelledby]")) {
      el.setAttribute("aria-label", el.title);
      el.dataset.mauiTitleLabel = "";
    }
    el.dataset.mauiOriginalTitle = el.title;
    el.removeAttribute("title");
  }
  document.body.querySelectorAll("[title]").forEach(normalize);
  const changes = new MutationObserver((records) => {
    if (owner && !owner.isConnected) hide();
    for (const record of records) {
      if (record.type === "attributes") {
        const el = record.target as HTMLElement;
        if (el.title) normalize(el);
        if (el === owner && tip.isConnected) show(el);
      } else
        for (const node of record.addedNodes)
          if (node instanceof HTMLElement) {
            if (node.hasAttribute("title")) normalize(node);
            if (node.childElementCount) node.querySelectorAll("[title]").forEach(normalize);
          }
    }
  });
  changes.observe(document.body, {
    childList: true,
    subtree: true,
    attributeFilter: ["title", "data-maui-tip"],
  });
  document.addEventListener("keydown", markKeyboard, options);
  document.addEventListener("pointerdown", markPointer, options);
  document.addEventListener("pointerover", enter, options);
  document.addEventListener("pointerout", leave, options);
  document.addEventListener("focusin", enter, options);
  document.addEventListener("focusout", leave, options);
  for (const type of ["pointerdown", "keydown", "scroll", "resize", "blur"])
    window.addEventListener(type, hide, options);
  return () => {
    controller.abort();
    changes.disconnect();
    hide();
    for (const el of document.querySelectorAll<HTMLElement>("[data-maui-original-title]")) {
      el.title = el.dataset.mauiOriginalTitle!;
      if (el.hasAttribute("data-maui-title-label") && el.getAttribute("aria-label") === el.title)
        el.removeAttribute("aria-label");
      delete el.dataset.mauiTitleLabel;
      delete el.dataset.mauiOriginalTitle;
    }
  };
}
