-- DEVELOPMENT PROPOSAL ONLY. Review on isolated database before applying.
-- Attendance and entitlements are distinct. Keep attendance records intact.
begin;
create or replace function public.rb_live_can_access(p_stream_id uuid,p_user_id uuid default auth.uid())
returns boolean language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid(); subject uuid:=coalesce(p_user_id,caller);
begin
 if caller is null or subject is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return false;end if;
 if subject is distinct from caller and not coalesce(public.rb_is_admin(1),false) then return false;end if;
 return exists(select 1 from public.live_streams s where s.id=p_stream_id
 and not exists(select 1 from public.live_stream_bans b where b.stream_id=s.id and b.banned_user_id=subject and (b.expires_at is null or b.expires_at>now()))
 and (
 s.creator_id=subject or coalesce(s.access_type,'free') in ('free','public')
 or (s.access_type in ('vip','subscriber','private') and exists(select 1 from public.vip_live_access a where a.stream_id=s.id and a.user_id=subject and a.access_status='active' and (a.expires_at is null or a.expires_at>now())))
 or (s.access_type='paid' and exists(select 1 from public.live_stream_purchases p where p.stream_id=s.id and p.user_id=subject and p.status='paid' and p.stripe_payment_intent_id~'^pi_[A-Za-z0-9]+$' and p.purchased_at is not null and coalesce(p.refunded_amount_cents,0)=0 and not exists(select 1 from public.rb_stripe_refund_review r where r.payment_intent_id=p.stripe_payment_intent_id and r.refunded_cents>0)))
 ));
end$$;
revoke all on function public.rb_live_can_access(uuid,uuid) from public,anon;
grant execute on function public.rb_live_can_access(uuid,uuid) to authenticated;
-- Audit grants and RPC callers before applying. The legacy room-name-only signer
-- is retired in the development API; its database RPC must not be reused as authority.
revoke execute on function public.rb_authorize_livekit_room(text) from public,anon,authenticated;
commit;
