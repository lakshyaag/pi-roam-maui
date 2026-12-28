// SessionFrame mounts the feed, history pages, composer and attachment
// capability independently. Let PlainList lay out and restore its scroll
// position at full size before revealing the conversation as one surface.
export function watchSessionMotion() {
  const pending = new Map<HTMLElement, () => void>();
  const seen = new WeakSet<Element>();
  const selector = '[data-transcript]';
  document.querySelectorAll(selector).forEach(node => seen.add(node));

  function mount(transcript: HTMLElement) {
    if (seen.has(transcript) || !transcript.isConnected) return;
    const pane = transcript.parentElement;
    if (!pane?.closest('[data-coding-session]') || !pane.querySelector('[data-main-foot]')) return;
    seen.add(transcript);
    pending.get(pane)?.();
    const scroller = transcript.querySelector<HTMLElement>('[data-transcript-scroller]');
    if (!scroller) return;
    let frame = 0;
    let previous = '';
    let stable = 0;
    const started = performance.now();
    const events = new AbortController();
    const finish = (animate = false) => {
      events.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      pending.delete(pane);
      delete pane.dataset.mauiSettling;
      if (!animate || !transcript.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const timing = { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0, 1)' };
      pane.animate([{ opacity: 0 }, { opacity: 1 }], timing);
      transcript.animate([{ scale: '.99' }, { scale: '1' }], timing);
    };
    const reveal = () => finish();
    // Don't wait indefinitely for read-only sessions, absent attach providers,
    // a slow history fetch or a suspended animation frame.
    const timer = window.setTimeout(() => finish(true), 600);
    pending.set(pane, reveal);
    pane.dataset.mauiSettling = '';
    for (const type of ['keydown', 'beforeinput', 'pointerdown', 'wheel']) {
      pane.addEventListener(type, reveal, { capture: true, passive: true, signal: events.signal });
    }
    const check = () => {
      if (!transcript.isConnected || transcript.parentElement !== pane) return finish();
      const dock = pane.querySelector<HTMLElement>('[data-main-foot]');
      const composer = dock?.querySelector('[data-composer-field]');
      const attach = composer?.querySelector('[data-composer-attach]');
      const footer = dock?.querySelector('[data-composer-footer] > *');
      const rows = scroller.querySelector('[data-selectable]');
      const elapsed = performance.now() - started;
      const edge = scroller.querySelector('[data-transcript-edge="loading"]')?.getBoundingClientRect();
      const view = scroller.getBoundingClientRect();
      const filling = edge && edge.bottom > view.top && edge.top < view.bottom;
      const tail = rows?.lastElementChild?.getBoundingClientRect().top;
      const signature = [scroller.clientHeight, scroller.scrollHeight, scroller.scrollTop, tail,
        rows?.childElementCount, dock?.offsetHeight, !!composer, !!attach, !!footer].join(':');
      const loading = scroller.hasAttribute('data-restoring') ||
        scroller.hasAttribute('data-scroll-wanted') || filling ||
        ((!attach || !footer) && !dock?.querySelector('[data-composer-state]') && elapsed < 500);
      stable = !loading && signature === previous ? stable + 1 : 0;
      previous = signature;
      if (stable >= 2) return finish(true);
      frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
  }

  const observer = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.matches(selector)) mount(node);
      else node.querySelectorAll<HTMLElement>(selector).forEach(mount);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    for (const reveal of pending.values()) reveal();
  };
}
