// Maui's bounded 3x3 Life, with the three shades of the Pi comet. Each live
// mark owns a board; one clock, no React re-render or new DOM nodes per tick.
const selector = 'span[data-working][aria-hidden="true"]';
const colors = ['var(--pi-life-coral)', 'var(--pi-life-blue)', 'var(--pi-life-gold)'];
const cells = Array.from({length: 9}, (_, i) => i);
const adjacent = cells.map(i => cells.filter(j => i !== j &&
  Math.abs(i % 3 - j % 3) <= 1 && Math.abs(Math.floor(i / 3) - Math.floor(j / 3)) <= 1));
const offsets = ['calc(-1 * var(--life-step))', '0px', 'var(--life-step)'];
const positions = cells.map(i => `${offsets[i % 3]} ${offsets[Math.floor(i / 3)]}`);
function evolve(board: number) {
  return cells.reduce((next, i) => {
    const count = adjacent[i].reduce((n,j) => n + ((board >> j) & 1), 0);
    return count === 3 || (count === 2 && (board & (1 << i))) ? next | (1 << i) : next;
  }, 0);
}
function seed(last: number[]) {
  // Avoid blank frames and sparse single flashes when starting over.
  let board: number;
  do { board = cells.reduce((n,i) => Math.random() < .45 ? n | (1 << i) : n, 0); }
  while (last.includes(board) || cells.filter(i => board & (1 << i)).length < 3);
  return board;
}
function createMark(node: HTMLElement) {
  let board = 0, head = 0;
  const history: number[] = [];
  return () => {
    let next = evolve(board);
    if (!next || history.includes(next)) next = seed(history);
    const live = cells.filter(i => next & (1 << i));
    const born = live.filter(i => !(board & (1 << i)));
    head = born[0] ?? live.find(i => i > head) ?? live[0]!;
    // Coral leads the newest growth. Alternate gold and blue around it.
    const painted = live.slice(live.indexOf(head)).concat(live.slice(0,live.indexOf(head)));
    const frame = positions.map((pos,i) => {
      const rank = painted.indexOf(i);
      const color = rank < 0 ? 'transparent' : colors[rank === 0 ? 0 : 1 + (rank-1)%2];
      return `${pos} 0 ${color}`;
    });
    node.style.setProperty('--life-frame',frame.join(','));
    node.setAttribute('data-maui-life','');
    board = next;
    history.push(next);
    if (history.length > 4) history.shift();
  };
}
export function watchThinking() {
  const marks = new Map<HTMLElement, () => void>();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let clock: number | undefined;
  function clear(node: HTMLElement) {
    marks.delete(node);
    node.removeAttribute('data-maui-life');
    node.style.removeProperty('--life-frame');
  }
  function sync() {
    for (const node of marks.keys()) if (!node.isConnected || !node.matches(selector)) clear(node);
    const run = marks.size > 0 && !document.hidden && !reduced.matches;
    if (run && clock === undefined) clock = window.setInterval(() => marks.forEach(tick => tick()), 220);
    if (!run && clock !== undefined) { clearInterval(clock); clock = undefined; }
  }
  function add(node: HTMLElement) {
    if (marks.has(node)) return;
    const tick = createMark(node);
    marks.set(node,tick);
    tick();
  }
  const observer = new MutationObserver(records => {
    let changed = false;
    for (const rec of records) {
      if (rec.type === 'attributes') {
        if (rec.target instanceof HTMLElement && rec.target.matches(selector)) add(rec.target);
        changed = true;
      }
      for (const node of rec.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(selector)) { add(node); changed = true; }
        if (node.childElementCount) node.querySelectorAll<HTMLElement>(selector).forEach(n => {add(n); changed = true;});
      }
      if (marks.size && rec.removedNodes.length) changed = true;
    }
    if (changed) sync();
  });
  document.querySelectorAll<HTMLElement>(selector).forEach(add);
  observer.observe(document.body,{subtree:true,childList:true,attributeFilter:['data-working']});
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  sync();
  return () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange',sync);
    reduced.removeEventListener('change',sync);
    if (clock !== undefined) clearInterval(clock);
    for (const node of marks.keys()) clear(node);
  };
}
