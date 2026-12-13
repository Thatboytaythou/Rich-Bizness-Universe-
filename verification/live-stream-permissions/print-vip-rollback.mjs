// Print a reviewable inverse for the two Live function bodies. No DB connection.
// The verified predecessor has the same signatures, owner and grants.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const old = read('../../supabase/migrations/20261130105700_v1_live_room_access_and_settled_metrics.sql');
const candidate = read('./vip-refund-access.sql');
if (createHash('sha256').update(old).digest('hex') !== 'e193559ba1d3b8dd6b1f4c137cc8c3cfefafe8aef9b38dbd30c7abb789ec1d91') {
  throw Error('Reviewed predecessor has changed');
}
function definition(sql, name) {
  const prefix = 'CREATE OR REPLACE FUNCTION public.' + name + '(';
  const start = sql.indexOf(prefix);
  const end = sql.indexOf('$function$;', start);
  if (start < 0 || start !== sql.lastIndexOf(prefix) || end < 0) throw Error('Unexpected definition for ' + name);
  return sql.slice(start, end + '$function$;'.length);
}
const guards = [], definitions = [];
for (const signature of ['rb_live_can_access(uuid,uuid)', 'rb_live_action(text,uuid,jsonb)']) {
  const name = signature.split('(')[0];
  const [header, body, tail] = definition(candidate, name).split('$function$');
  const previous = definition(old, name);
  if (!body || tail !== ';' || !previous.startsWith(header + '$function$')) throw Error('Function signature or settings changed');
  const hash = createHash('md5').update(body).digest('hex');
  guards.push("  if (select md5(prosrc) from pg_proc where oid='public." + signature + "'::regprocedure and prosecdef) is distinct from '" + hash +
    "' then raise exception 'Live function changed after deployment: " + name + "'; end if;");
  definitions.push(previous);
}
console.log(['begin;', 'do $guard$ begin', ...guards, 'end $guard$;', ...definitions, 'commit;'].join('\n'));
