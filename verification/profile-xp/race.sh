#!/usr/bin/env bash
set -euo pipefail
cid=${1:?disposable container required}
p() { docker exec "$cid" psql -X -U postgres -d rb_profile_fixture -v ON_ERROR_STOP=1 "$@"; }
p -f /candidate/verification/profile-xp/race-setup.sql
race() {
  p -c "$1" > /tmp/rb-race-left.log 2>&1 & left=$!
  p -c "$2" > /tmp/rb-race-right.log 2>&1 & right=$!
  status=0
  wait "$left" || status=1
  wait "$right" || status=1
  cat /tmp/rb-race-left.log /tmp/rb-race-right.log
  test "$status" = 0
}
a=44444444-4444-4444-8444-444444444444
b=55555555-5555-4555-8555-555555555555
prefix="SET statement_timeout='15s';"
race "$prefix SELECT set_config('request.jwt.claim.sub','$a',false); UPDATE public.profiles SET website_url='https://example.test/website' WHERE id='$a'; SELECT pg_sleep(0.3);" "$prefix SELECT set_config('request.jwt.claim.sub','$a',false); UPDATE public.profiles SET banner_url='https://example.test/banner' WHERE id='$a';"
race "$prefix SELECT set_config('request.jwt.claim.sub','$b',false); UPDATE public.profiles SET has_profile_identity=true,onboarding_state='complete' WHERE id='$b'; SELECT pg_sleep(0.3);" "$prefix SELECT set_config('request.jwt.claim.sub','$b',false); UPDATE public.profiles SET has_profile_identity=true,onboarding_state='complete' WHERE id='$b';"
race "$prefix INSERT INTO public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key) VALUES('$a','fixture_concurrent_reward','profile','fixture',gen_random_uuid(),'fixture-race-event-1'); SELECT pg_sleep(0.3);" "$prefix INSERT INTO public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key) VALUES('$a','fixture_concurrent_reward','profile','fixture',gen_random_uuid(),'fixture-race-event-2');"
p -f /candidate/verification/profile-xp/race-check.sql
