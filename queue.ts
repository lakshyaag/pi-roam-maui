// Both queue modes use the same DOM. Mark only the built-in steer label,
// leaving follow-ups and unknown translations as text. Never replace the accessible text.
const steer = new Set([
  'Queued (steer)', '待插话', '待插話', '待機中（割り込み）', 'Eingereiht (Steuern)',
  '대기 중 (방향 조정)', 'En file d’attente (orientation)', 'En cola (dirigir)',
]);
const selector = '[data-transcript-note]';
function mark(note: Element) {
  note.toggleAttribute('data-maui-steer', steer.has(note.textContent?.trim() ?? ''));
}
export function watchQueue() {
  const observer = new MutationObserver(records => {
    for (const record of records) {
      const parent = record.target instanceof Element ? record.target : record.target.parentElement;
      if (parent?.matches(selector)) mark(parent);
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(selector)) mark(node);
        if (node.childElementCount) node.querySelectorAll(selector).forEach(mark);
      }
    }
  });
  document.querySelectorAll(selector).forEach(mark);
  observer.observe(document.body, {childList: true, characterData: true, subtree: true});
  return () => {
    observer.disconnect();
    document.querySelectorAll('[data-maui-steer]').forEach(note => note.removeAttribute('data-maui-steer'));
  };
}
