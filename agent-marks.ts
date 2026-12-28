// A folded-paper mark per identity. Use the public agent name on each
// surface; a TODO's session id stays constant even when the title changes.
const folds = [
  ['2,2 10,10 2,10','3,11 11,11 7,15','11,10 18,10 18,18','10,2 18,2 14,6','3,18 7,14 11,18','3,2 9,2 17,10 11,10'],
  ['1,3 9,6 9,13','19,3 11,6 11,13','1,3 1,11 9,13','19,3 19,11 11,13','4,18 9,13 4,12','16,18 11,13 16,12'],
  ['10,1 14,5 5,14 1,10','15,6 19,10 10,19 6,15','1,10 10,1 10,10','10,19 19,10 10,10'],
  ['1,9 10,1 10,9','11,1 19,10 11,10','19,11 10,19 10,11','9,19 1,10 9,10','1,9 10,5 10,9','19,11 10,15 10,11'],
  ['1,16 5,3 10,10','5,3 15,3 10,10','15,3 19,16 10,10','1,16 10,10 6,16','19,16 10,10 14,16'],
  ['1,5 9,1 9,10','19,5 11,1 11,10','2,6 9,11 9,19 2,15','18,6 11,11 11,19 18,15','2,6 9,11 2,15','18,6 11,11 18,15'],
  ['2,2 10,2 2,10','11,2 18,2 18,10','2,11 2,18 10,18','11,18 18,18 18,11','10,3 17,10 10,17','10,3 3,10 10,17'],
  ['1,5 10,10 6,15','19,5 10,10 14,15','2,4 9,1 9,8','18,4 11,1 11,8','6,15 10,10 10,19','14,15 10,10 10,19'],
];
const hues = [31,169,257,347,201,274,39,186,14,221,315,151];
export const identities = '[data-subagent-card],[data-subagents-row],[data-transcript-sender="subagent"],[data-tk-todo-session-chip],[data-pane-tab^="side:pi.subagents.pane/"],[data-coding-chip^="side:pi.subagents.pane/"]';
export function markIdentity(node: HTMLElement) {
  const d = node.dataset;
  const tab = d.paneTab || d.codingChip ? node.querySelector('[role=tab]') : null;
  const name = d.subagentCard || d.subagentsRow || d.tkTodoSessionChip || tab?.getAttribute('title') ||
    tab?.querySelector('[data-pane-title]')?.textContent || node.textContent?.split(' · ')[0]?.trim();
  if (!name) return;
  let hash = 2166136261;
  for (const c of name) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  const shape = folds[(hash >>> 8) % folds.length]!;
  const hue = hues[(hash >>> 16) % hues.length]!;
  const cool = hue > 100 && hue < 200;
  const saturation = cool ? 54 : hue < 45 ? 88 : 73;
  const light = cool ? [48,65,42,51,73,58] : [64,76,55,63,80,71];
  const shapes = shape.map((points,i) => `<polygon points="${points}" fill="hsl(${hue} ${saturation}% ${light[i]}%)"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">${shapes}</svg>`;
  node.style.setProperty('--maui-agent-mark', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
