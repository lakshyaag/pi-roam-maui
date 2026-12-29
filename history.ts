// A fast fling can hit zero between PlainList scheduling and committing an
// earlier page. Chromium then skips anchoring, and PlainList's one-pixel
// nudge comes too late. Repair only that missed prepend, before paint.
export function watchHistory(signal: AbortSignal) {
  if (!CSS.supports('overflow-anchor', 'auto')) return;
  const marks = new WeakMap<HTMLElement, { row: HTMLElement; y: number; height: number }>();
  const skip = '[data-reversed],[data-restoring],[data-scroll-wanted]';
  function remember(view: HTMLElement) {
    marks.delete(view);
    if (view.matches(skip) || view.scrollTop > 4 * view.clientHeight || view.scrollTop < 0 ||
        view.scrollHeight - view.clientHeight - view.scrollTop <= 1) return;
    // The edge itself stays put; its immediate successor may be re-keyed.
    const row = view.firstElementChild?.children[3];
    if (row instanceof HTMLElement && row.hasAttribute('data-row-key')) {
      marks.set(view, { row, y: row.offsetTop, height: view.scrollHeight });
    }
  }
  document.addEventListener('scroll', event => {
    const view = event.target;
    if (view instanceof HTMLElement && view.hasAttribute('data-transcript-scroller')) remember(view);
  }, { capture: true, passive: true, signal });
  return (record: MutationRecord) => {
    const list = record.target;
    if (record.type !== 'childList' || !(list instanceof HTMLElement) || !list.hasAttribute('data-selectable') ||
        !record.nextSibling || !record.addedNodes.length) return;
    const view = list.parentElement;
    if (!view) return;
    const mark = marks.get(view);
    if (!mark) return;
    marks.delete(view);
    if (view.matches(skip) || !view.isConnected || !view.clientHeight || mark.row.parentElement !== list ||
        !(record.addedNodes[0]!.compareDocumentPosition(mark.row) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
    const top = view.scrollTop;
    if (top < 0 || top > 1) return; // native anchoring already worked, or the reader moved on
    const growth = mark.row.offsetTop - mark.y;
    if (growth > 1 && Math.abs(view.scrollHeight - mark.height - growth) <= 2) view.scrollTop = top + growth;
  };
}
