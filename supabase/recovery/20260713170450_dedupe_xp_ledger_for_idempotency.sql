with ranked as (
  select id,
         row_number() over (
           partition by user_id,event_key,source_table,source_id
           order by created_at asc,id asc
         ) as rn
  from public.user_xp_ledger
  where source_id is not null
)
delete from public.user_xp_ledger l
using ranked r
where l.id=r.id and r.rn>1;