import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sha=process.env.RB_EXPECTED_COMMIT;
assert.match(sha??'',/^[0-9a-f]{40}$/,'Exact build commit required');
const manifest=JSON.parse(readFileSync('apps/web/dist/rb-section-release.json','utf8'));
assert.equal(manifest.release,sha,'Downloaded build does not match checked-out commit');
assert.equal(Object.keys(manifest.entries).length,56,'Downloaded build lost sections');
console.log('BROWSER_FIXTURE_EXACT_COMMIT_PASS',sha,56);
