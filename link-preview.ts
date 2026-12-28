// TODO lines are plain editable text. Hit-test URL ranges without inserting
// anything into the editor (which would move the caret or break undo).
function textLink(el: HTMLElement, x: number, y: number) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    for (const match of (n.textContent ?? '').matchAll(/https?:\/\/[^\s<>"`]+/gi)) {
      const url = match[0].replace(/[.,;!?]+$/, '').replace(/\)$/, end => match[0].includes('(') ? end : '');
      const range = document.createRange();
      range.setStart(n, match.index);
      range.setEnd(n, match.index + url.length);
      for (const rect of range.getClientRects()) {
        if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return { url, rect };
      }
    }
  }
}

export function watchLinkPreview() {
  const events = new AbortController();
  const opts = { signal: events.signal, capture: true };
  const pop = document.createElement('div');
  pop.dataset.mauiLinkPreview = '';
  pop.setAttribute('role', 'group');
  pop.setAttribute('aria-label', 'Link preview');
  const label = document.createElement('span');
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.setAttribute('aria-label', 'Copy link');
  pop.append(label, copy);
  let owner: HTMLElement | undefined;
  let timer = 0;
  let feedback = 0;
  function close() {
    clearTimeout(timer);
    timer = 0;
    clearTimeout(feedback);
    owner = undefined;
    pop.remove();
  }
  function leave() {
    if (!owner || timer) return;
    timer = window.setTimeout(close, 240);
  }
  function hold() { clearTimeout(timer); timer = 0; }
  function show(el: HTMLElement, url: string, rect: DOMRect) {
    hold();
    if (owner === el && label.textContent === url) return;
    close();
    owner = el;
    label.textContent = url;
    delete copy.dataset.copied;
    copy.setAttribute('aria-label', 'Copy link');
    document.body.append(pop);
    const x = rect.left + (rect.width - pop.offsetWidth) / 2;
    pop.style.left = `${Math.max(8, Math.min(x, innerWidth - pop.offsetWidth - 8))}px`;
    const top = rect.top - pop.offsetHeight - 5;
    pop.style.top = `${top >= 8 ? top : rect.bottom + 5}px`;
  }
  function anchor(target: EventTarget | null) {
    return target instanceof Element ? target.closest<HTMLAnchorElement>(
      '[data-transcript] a[href], [class*="markdown-module_root"] a[href]'
    ) : null;
  }
  document.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch' || event.buttons) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (pop.contains(target)) return hold();
    const link = anchor(target);
    if (link && /^https?:$/.test(link.protocol)) return show(link, link.href, link.getBoundingClientRect());
    leave();
  }, opts);
  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || event.buttons || !(event.target instanceof Element)) return;
    const target = event.target;
    const text = target.closest<HTMLElement>('[data-tk-todo-text], [data-transcript-user] [class*="message-module_text__"]');
    if (!text || target.closest('a[href]')) return;
    const hit = textLink(text, event.clientX, event.clientY);
    if (hit) return show(text, hit.url, hit.rect);
    leave();
  }, opts);
  document.addEventListener('focusin', event => {
    const link = anchor(event.target);
    if (link && /^https?:$/.test(link.protocol)) show(link, link.href, link.getBoundingClientRect());
    else if (event.target !== copy) close();
  }, opts);
  document.addEventListener('keydown', event => {
    if (!owner) return;
    if (event.key === 'Escape') {
      if (document.activeElement === copy) owner.focus({preventScroll: true});
      close();
    } else if (event.key === 'Tab' && !event.shiftKey && event.target === owner && owner.matches('a')) {
      event.preventDefault();
      copy.focus({preventScroll: true});
    } else if (event.key === 'Tab' && event.target === copy) {
      owner.focus({preventScroll: true});
      if (event.shiftKey) event.preventDefault();
      close();
    }
  }, opts);
  copy.onpointerdown = e => e.preventDefault();
  copy.onclick = async () => {
    const url = label.textContent;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      if (!owner || label.textContent !== url) return;
      copy.dataset.copied = '';
      copy.setAttribute('aria-label', 'Copied');
      clearTimeout(feedback);
      feedback = window.setTimeout(() => {
        delete copy.dataset.copied;
        copy.setAttribute('aria-label', 'Copy link');
      }, 1200);
    } catch {
      if (label.textContent === url) window.getSelection()?.selectAllChildren(label);
    }
  };
  document.addEventListener('scroll', e => { if (owner && e.target !== label) close(); }, opts);
  document.addEventListener('pointerout', e => { if (!e.relatedTarget) leave(); }, opts);
  window.addEventListener('resize', close, opts);
  window.addEventListener('blur', close, { signal: events.signal });
  return () => { events.abort(); close(); };
}
