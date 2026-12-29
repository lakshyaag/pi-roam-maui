// Keep PlainList's button in its React tree. Sending and scroll anchoring both
// consult it, and its click handler owns focus, smooth scroll and follow mode.
export function watchDockEnd() {
  const source = '[data-transcript-to-end]';
  const bar = '[data-subagents-bar]';
  const mounted = new Map<Element, HTMLButtonElement>();

  function sync() {
    for (const [button, entry] of mounted) {
      if (button.isConnected && button.hasAttribute('data-shown') && entry.isConnected &&
          button.closest('[data-attach-drop]') === entry.closest('[data-attach-drop]')) continue;
      entry.remove();
      mounted.delete(button);
    }
    for (const slot of document.querySelectorAll(`${source}[data-shown]`)) {
      if (mounted.has(slot)) continue;
      const row = slot.closest('[data-attach-drop]')?.querySelector(bar);
      const original = slot.querySelector('button');
      if (!row || !original) continue;
      const entry = original.cloneNode(true) as HTMLButtonElement;
      entry.removeAttribute('id');
      entry.dataset.mauiToEnd = '';
      entry.onpointerdown = event => event.preventDefault();
      entry.onclick = () => original.click();
      row.append(entry);
      mounted.set(slot, entry);
    }
  }

  const relevant = `${source},${bar}`;
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') {
        if (!(record.target as Element).matches(source)) continue;
      } else if (![...record.addedNodes, ...record.removedNodes].some(node =>
        node instanceof Element && (node.matches(relevant) || node.querySelector(relevant)))) continue;
      sync();
      return;
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ['data-shown'] });
  sync();
  return () => {
    observer.disconnect();
    for (const entry of mounted.values()) entry.remove();
  };
}
