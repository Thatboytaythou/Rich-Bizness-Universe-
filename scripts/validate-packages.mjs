import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const requiredFiles = [
  'packages/config/package.json',
  'packages/config/src/index.ts',
  'packages/config/src/routes.ts',
  'packages/config/src/route-registry.ts',
  'packages/config/src/tables.ts',
  'packages/config/src/buckets.ts',
  'packages/config/src/games.ts',
  'packages/config/src/xp.ts',
  'apps/web/src/main.ts',
  'apps/web/src/core/supabase/client.ts',
  'vite.config.ts'
];

const missing = requiredFiles.filter((path) => !existsSync(resolve(root, path)));
if (missing.length) {
  throw new Error(`Missing shared package/runtime paths:\n${missing.map((path) => `- ${path}`).join('\n')}`);
}

const packageJson = JSON.parse(readFileSync(resolve(root, 'packages/config/package.json'), 'utf8'));
const exportsMap = packageJson.exports ?? {};
for (const [key, target] of Object.entries(exportsMap)) {
  if (typeof target !== 'string' || !existsSync(resolve(root, 'packages/config', target))) {
    throw new Error(`Invalid @rich-bizness/config export ${key}: ${String(target)}`);
  }
}

const gamesSource = readFileSync(resolve(root, 'packages/config/src/games.ts'), 'utf8');
const slugs = [...gamesSource.matchAll(/slug:\s*'([^']+)'/g)].map((match) => match[1]);
if (slugs.length !== 28) throw new Error(`Expected 28 canonical game slugs, found ${slugs.length}.`);
if (new Set(slugs).size !== slugs.length) throw new Error('Canonical game manifest contains duplicate slugs.');

// Verify the public package export and actual canonical registry, not source formatting.
const { ROUTES } = await import('../packages/config/src/routes.ts');
const { ROUTES: registry } = await import('../packages/config/src/route-registry.ts');
if (ROUTES !== registry || !Object.isFrozen(registry)) throw new Error('Route consumers must share one immutable registry.');
for (const key of ['portal', 'tapIn', 'profile', 'avatar', 'avatarCharacters', 'meta', 'creatorDimensions', 'gaming', 'store']) {
  if (!Object.hasOwn(registry,key) || typeof registry[key] !== 'string' || !registry[key].startsWith('/')) throw new Error(`Missing canonical route key: ${key}`);
}

const xpSource = readFileSync(resolve(root, 'packages/config/src/xp.ts'), 'utf8');
for (const status of ['queued', 'processing', 'awarded', 'rejected', 'failed']) {
  if (!xpSource.includes(`${status}: '${status}'`)) throw new Error(`Missing canonical XP queue status: ${status}`);
}
if (/processed:\s*'processed'/.test(xpSource)) throw new Error('XP success state must be awarded, not processed.');
if (!xpSource.includes('XP_PER_LEVEL = 1000')) throw new Error('XP level contract must use the canonical 1000 XP progression step.');

const viteSource = readFileSync(resolve(root, 'vite.config.ts'), 'utf8');
for (const alias of ['@web', '@rb/config', '@rb/database', '@rb/ui', '@rb/avatar', '@rb/game-runtime']) {
  if (!viteSource.includes(`'${alias}'`)) throw new Error(`Missing Vite workspace alias: ${alias}`);
}

console.log(`Package validation passed: ${Object.keys(exportsMap).length} config exports, ${slugs.length} game contracts, 5 XP states, 6 workspace aliases.`);