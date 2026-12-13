import { GAMES } from '../../../../packages/config/src/games';
import '../styles/game-posters.css';

// Only the local registry may choose an SVG fragment.
export function gamePoster(target: string) {
  let url: URL;
  try { url = new URL(target, location.origin); } catch { return ''; }
  if (url.origin !== location.origin) return '';
  const slug = url.searchParams.get('game');
  const game = GAMES.find(g => g.route === url.pathname || g.slug === slug);
  if (!game) return '';
  return `<div class="game-poster" data-world="${game.slug}" aria-hidden="true">
    <svg viewBox="0 0 128 128"><use href="/images/arcade.svg#${game.slug}"/></svg>
  </div>`;
}
