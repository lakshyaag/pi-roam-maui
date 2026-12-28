import { summarizeMessage } from "./agent-message.ts";
import { identities, markIdentity } from "./agent-marks.ts";

// ActivityRow doesn't expose the tool or its status per item. CallWords puts
// the live bash verb immediately before its plain inline code. Other tools
// also use inline code, so don't replace their names or settled Ran/Searched.
const item = '[class*="ticker-module_item__"]';
const line = '[data-transcript-activity],[data-transcript-step-row="bash"]';

function check(row: Element) {
  const verb = row.querySelector(':scope > code[data-variant="plain"]')?.previousElementSibling;
  const label = verb?.textContent;
  const running = label === 'Running ' || label === 'Searching ';
  row.toggleAttribute('data-maui-command', running && !!row.closest(line));
}

function decorate(node: HTMLElement) {
  if (node.matches(item)) check(node);
  else {
    markIdentity(node);
    if (node.dataset.transcriptSender === 'subagent') summarizeMessage(node);
  }
}
const selector = `${identities},${item}`;
export function watchActivity() {
  const observer = new MutationObserver(records => {
    for (const { target, addedNodes, type } of records) {
      if (type === 'attributes' && target instanceof HTMLElement) {
        markIdentity(target);
        continue;
      }
      // A status update can reuse the item and just change the verb's text.
      const el = target instanceof Element ? target : target.parentElement;
      if (el?.tagName === 'SPAN') {
        if (el.matches(item)) check(el);
        else if (el.parentElement?.matches(item)) check(el.parentElement);
      }
      for (const node of addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(selector)) decorate(node);
        if (node.childElementCount) node.querySelectorAll<HTMLElement>(selector).forEach(decorate);
      }
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true,
    attributeFilter: ['data-subagent-card','data-subagents-row','data-tk-todo-session-chip'] });
  document.querySelectorAll<HTMLElement>(selector).forEach(decorate);
  return () => {
    observer.disconnect();
    for (const button of document.querySelectorAll('[data-maui-message]')) button.remove();
    for (const node of document.querySelectorAll<HTMLElement>(identities)) node.style.removeProperty('--maui-agent-mark');
    for (const row of document.querySelectorAll('[data-maui-command]')) row.removeAttribute('data-maui-command');
  };
}
