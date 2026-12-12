#!/usr/bin/env python3
from pathlib import Path
import re
root=Path(__file__).resolve().parent
specs=[
 ("profile","rb_profile_fixture","setup.sql","proposal.sql",True,"SELECT 1 / (to_regclass('rb_profile_xp_private.reward_state') IS NOT NULL)::int;"),
 ("dm","rb_dm_admission_fixture","dm-setup.sql","admission.sql",True,"SELECT 1 / (position('Existing thread requires review' in pg_get_functiondef('public.rb_create_direct_thread(uuid)'::regprocedure))>0)::int;"),
 ("store","rb_store_integrated_fixture","store-integrated.sql","../../supabase/migrations/20261212000858_v1_store_checkout_v2_guard.sql",True,"SELECT 1 / (public.rb_store_checkout_v2_ready()='owner-bound-digital-v2')::int;"),
 ("academy","rb_academy_combined_fixture","academy-integrated.sql","academy-corrections.sql",False,"SELECT 1 / (position('Only newly issued certificates' in pg_get_functiondef('rb_learning_internal.approve_review(uuid)'::regprocedure))>0)::int;"),
]
for tag,db,setup,target,wrapped,assertion in specs:
    text=(root/setup).read_text()
    proposal=(root/target).read_text()
    pattern=r"(?im)^\s*(begin|commit)\s*;\s*$"
    boundaries=re.findall(pattern,proposal)
    if [v.lower() for v in boundaries] != (["begin","commit"] if wrapped else []):
        raise SystemExit(f"Unexpected transaction boundaries: {tag}: {boundaries}")
    proposal=re.sub(pattern,"",proposal)
    needle="\\ir "+target
    if text.count(needle)!=1: raise SystemExit(f"Unexpected include: {tag}")
    def dump(side):
        path=f"/tmp/rb-{tag}-{side}"
        return f"\\! pg_dump -U postgres -d {db} --file={path}.sql && touch {path}.ok"
    exercise="\n".join([
      dump("before"),"BEGIN;",proposal,assertion,
      r"\set ON_ERROR_STOP off",
      "DO $$BEGIN RAISE EXCEPTION 'intentional fixture rollback probe' USING ERRCODE='P0001'; END$$;",
      r"\set rollback_state :SQLSTATE",
      r"\set ON_ERROR_STOP on","ROLLBACK;",
      "SELECT 1 / (:'rollback_state'='P0001')::int;",
      dump("after"),needle,
    ])
    (root/f"generated-{tag}-rollback.sql").write_text(text.replace(needle,exercise))
