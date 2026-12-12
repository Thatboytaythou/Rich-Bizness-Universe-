// Legacy grid adapter. Use the same slug, title and launch path as the Vite app.
import {GAMES as catalog} from '../packages/config/src/games.ts';

export const GAMES = Object.freeze(catalog.map((game, index) =>
  Object.freeze({...game, index: index + 1})
));
