import './court.css';

// Keep the original vector and CSS pieces playable if the texture is unavailable.
export function loadCourt(shell: HTMLElement) {
  const atlas = new Image();
  atlas.onload = () => {
    if (!shell.isConnected) return;
    shell.style.setProperty('--court-art', 'url("' + atlas.src + '")');
    shell.classList.add('court-ready');
  };
  atlas.src = new URL('./court.webp', import.meta.url).href;
}

export function showCourtMode(shell: HTMLElement, mode: string) {
  if (shell.dataset.courtMode === mode) return;
  shell.dataset.courtMode = mode;
  shell.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button => {
    const selected = button.dataset.mode === mode;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  const rival = shell.querySelector<HTMLElement>('#blackName,#greenName,#p2Name');
  if (!rival) return;
  rival.dataset.soloLabel ??= rival.textContent || 'CPU';
  rival.textContent = mode === 'local' ? 'PLAYER 2' : mode === 'online' ? 'OPPONENT' : rival.dataset.soloLabel;
  const label = rival.previousElementSibling;
  if (label?.tagName === 'SMALL') label.textContent = mode === 'solo' ? 'CPU RIVAL' : mode === 'local' ? 'LOCAL' : 'ONLINE';
}
