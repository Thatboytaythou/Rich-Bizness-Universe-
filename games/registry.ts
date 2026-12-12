// Compatibility entry point for older tooling. The Vite entries own the runtimes.
import {GAMES} from '../packages/config/src/games.ts';

export const GAME_MANIFESTS = Object.freeze(GAMES.map(game => Object.freeze({
  ...game,
  entry: game.slug + '.html',
  standalone: true,
  saveNamespace: 'rb.' + game.slug
})));
