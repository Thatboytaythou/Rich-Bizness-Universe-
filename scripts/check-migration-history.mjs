import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const inventory = JSON.parse(readFileSync(resolve(root, 'supabase/recovery/ledger-inventory.json'), 'utf8'));
const activeDir = resolve(root, 'supabase/migrations');
const active = new Map();
const gitBlob = buffer => createHash('sha1').update('blob ' + buffer.length + '\0').update(buffer).digest('hex');
const fileHash = path => gitBlob(readFileSync(path));
const activeNames = readdirSync(activeDir).filter(name => name.endsWith('.sql'));
for (const name of activeNames) {
  const match = /^(\d{14})_[A-Za-z0-9_.-]+\.sql$/.exec(name);
  if (!match) throw new Error('Invalid active migration filename: ' + name);
  if (active.has(match[1])) throw new Error('Duplicate active migration version: ' + match[1]);
  active.set(match[1], { name, hash: fileHash(resolve(activeDir, name)) });
}
const remote = new Map();
for (const e of inventory.entries) {
  if (!/^\d{14}$/.test(e.version) || !/^[a-f0-9]{40}$/.test(e.git_sha) || remote.has(e.version)) {
    throw new Error('Invalid or duplicate inventory entry');
  }
  remote.set(e.version, e);
}
if (remote.size !== inventory.total) throw new Error('Inventory total mismatch');
const remoteOnly = [], activeOnly = [], activeDifferent = [], archiveMissing = [], archiveCorrupt = [];
let activeExact = 0, activeVersionMatches = 0, archiveExact = 0;
for (const [version, e] of remote) {
  const current = active.get(version);
  if (!current) remoteOnly.push(version);
  else {
    activeVersionMatches++;
    if (current.hash === e.git_sha) activeExact++;
    else activeDifferent.push(version);
  }
  let exact = false;
  for (const path of e.exact_content_paths ?? []) {
    const absolute = resolve(root, path);
    const rel = relative(root, absolute).split(sep).join('/');
    if (rel !== path || !/^supabase\/(migrations|recovery)\/\d{14}_[A-Za-z0-9_.-]+\.sql$/.test(rel) || !rel.includes('/' + version + '_')) {
      throw new Error('Invalid recovery path for ' + version);
    }
    try {
      if (fileHash(absolute) === e.git_sha) exact = true;
      else archiveCorrupt.push({ version, path });
    } catch { archiveCorrupt.push({ version, path }); }
  }
  if (exact) archiveExact++;
  else archiveMissing.push(version);
}
for (const version of active.keys()) if (!remote.has(version)) activeOnly.push(version);
// An exact historical blob may be installed under a different version.
// Never treat a matching name as evidence of identical SQL or authorize replay.
const activeOnlyDisposition = activeOnly.map(version => {
  const file = active.get(version);
  const name = file.name.slice(15, -4);
  const exactInstalledVersions = [...remote.values()].filter(e => e.git_sha === file.hash).map(e => e.version);
  const sameNameVersions = [...remote.values()].filter(e => e.name === name).map(e => e.version);
  return { version, file: file.name, exactInstalledVersions, sameNameVersions,
    classification: exactInstalledVersions.length ? 'exact_timestamp_alias' :
      sameNameVersions.length ? 'name_only_requires_review' : 'unmatched_requires_review' };
});
const parity = remoteOnly.length === 0 && activeOnly.length === 0 && activeDifferent.length === 0;
const report = {
  scope: 'local Git files against recorded ledger inventory; not a live database check',
  inventoryBaseline: inventory.baseline_commit,
  ledgerVersions: remote.size, activeFiles: active.size,
  activeVersionMatches, activeExact, archiveExact,
  remoteOnly, activeOnly, activeDifferent, archiveMissing, archiveCorrupt,
  activeOnlyDisposition,
  activeDirectoryParity: parity,
  deploymentAuthorized: false
};
console.log(JSON.stringify(report, null, 2));
if (archiveCorrupt.length || (process.argv.includes('--require-parity') && !parity)) process.exitCode = 1;
