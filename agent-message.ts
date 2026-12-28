// The native sender button opens the agent's conversation. A separate disclosure
// preserves that action, the original body and Pi's Show more and copy controls.
export function summarizeMessage(sender: HTMLElement) {
  const article = sender.closest<HTMLElement>('[data-transcript-user="subagent"]');
  if (!article || article.querySelector(':scope > [data-maui-message]')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.mauiMessage = '';
  const mark = document.createElement('span');
  mark.setAttribute('aria-hidden', 'true');
  mark.style.setProperty('--maui-agent-mark', sender.style.getPropertyValue('--maui-agent-mark'));
  button.append('Message from ', mark, sender.textContent?.trim() || 'agent');
  button.setAttribute('aria-expanded', 'false');
  button.onclick = () => {
    button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
  };
  article.prepend(button);
}
