-- Candidate for review. Exercise only in the disconnected PostgreSQL fixture.
-- No live backfill, automatic payout recovery or partial refund allocation.
DO $$ BEGIN
 IF current_database()<>'rb_store_integrated_fixture' OR current_user<>'postgres'
    OR inet_server_addr() IS NOT NULL THEN RAISE EXCEPTION 'Disposable fixture only'; END IF;
END $$;
CREATE SCHEMA rb_refund_fixture;
REVOKE ALL ON SCHEMA rb_refund_fixture FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA rb_refund_fixture TO service_role;
CREATE TABLE rb_refund_fixture.pending_reversals(
 order_id uuid PRIMARY KEY REFERENCES public.store_orders(id),
 payment_intent_id text NOT NULL, seller_id uuid NOT NULL,
 currency text NOT NULL, amount_cents bigint NOT NULL CHECK(amount_cents>0),
 event_id text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT ON rb_refund_fixture.pending_reversals TO service_role;

CREATE FUNCTION rb_refund_fixture.reverse_pending(p_intent text)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 receipt public.rb_stripe_refund_review%ROWTYPE;
 balance public.creator_available_balances%ROWTYPE;
 seller record;
 valid boolean;
 total bigint;
 affected integer;
BEGIN
 IF current_database()<>'rb_store_integrated_fixture' OR inet_server_addr() IS NOT NULL
    OR auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Fixture service only'; END IF;
 -- Coordinate with the existing settlement and entitlement functions.
 PERFORM pg_advisory_xact_lock(hashtextextended('rb-stripe-settlement-v1',0));
 SELECT * INTO receipt FROM public.rb_stripe_refund_review
 WHERE payment_intent_id=p_intent FOR UPDATE;
 IF NOT FOUND OR receipt.refunded_cents<>receipt.amount_cents THEN RETURN 'review'; END IF;
 IF EXISTS(SELECT FROM rb_refund_fixture.pending_reversals WHERE payment_intent_id=p_intent)
 THEN RETURN 'already_reversed'; END IF;
 IF receipt.review_status IS DISTINCT FROM 'pending' THEN RETURN 'review'; END IF;
 PERFORM 1 FROM public.store_orders WHERE stripe_payment_intent_id=p_intent ORDER BY id FOR UPDATE;
 SELECT sum(amount_total),bool_and((
   payment_status='refunded' AND order_status='refunded' AND paid_at IS NOT NULL
   AND lower(currency)=receipt.currency AND seller_id IS NOT NULL
   AND metadata->>'settlement_contract'='rb_settle_store_payment_v2'
   AND amount_total>0 AND platform_fee_cents>=0 AND seller_amount_cents>0
   AND amount_total::bigint=platform_fee_cents::bigint+seller_amount_cents
 ) IS TRUE) INTO total,valid FROM public.store_orders WHERE stripe_payment_intent_id=p_intent;
 IF valid IS NOT TRUE OR total IS DISTINCT FROM receipt.amount_cents THEN RETURN 'review'; END IF;
 -- Require the entire seller balance to consist of these pending credits.
 -- A mixed balance needs per-credit provenance. Never debit another order or a payout.
 FOR seller IN SELECT seller_id,sum(seller_amount_cents) AS amount FROM public.store_orders
   WHERE stripe_payment_intent_id=p_intent GROUP BY seller_id ORDER BY seller_id LOOP
   SELECT * INTO balance FROM public.creator_available_balances
    WHERE artist_user_id=seller.seller_id FOR UPDATE;
   IF NOT FOUND OR lower(balance.currency) IS DISTINCT FROM receipt.currency
     OR balance.pending_cents IS DISTINCT FROM seller.amount
     OR balance.earned_cents IS DISTINCT FROM seller.amount
     OR balance.available_cents IS DISTINCT FROM 0 OR balance.paid_out_cents IS DISTINCT FROM 0
     OR EXISTS(SELECT FROM public.store_orders o WHERE o.seller_id=seller.seller_id
       AND o.stripe_payment_intent_id IS DISTINCT FROM p_intent AND o.payment_status IN ('paid','refunded')
       AND NOT EXISTS(SELECT FROM rb_refund_fixture.pending_reversals a WHERE a.order_id=o.id))
     THEN RETURN 'review'; END IF;
 END LOOP;
 -- Validate every seller before making the first adjustment. Never recompute a fee.
 INSERT INTO rb_refund_fixture.pending_reversals(order_id,payment_intent_id,seller_id,currency,amount_cents,event_id)
 SELECT id,p_intent,seller_id,receipt.currency,seller_amount_cents,receipt.event_id
 FROM public.store_orders WHERE stripe_payment_intent_id=p_intent;
 UPDATE public.creator_available_balances b
 SET earned_cents=b.earned_cents-s.amount,pending_cents=b.pending_cents-s.amount,updated_at=now()
 FROM (SELECT seller_id,sum(amount_cents) AS amount FROM rb_refund_fixture.pending_reversals
       WHERE payment_intent_id=p_intent GROUP BY seller_id) s
 WHERE b.artist_user_id=s.seller_id;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>(SELECT count(DISTINCT seller_id) FROM rb_refund_fixture.pending_reversals
              WHERE payment_intent_id=p_intent) THEN RAISE EXCEPTION 'Incomplete reversal'; END IF;
 -- Preserve the original review record for independent approval.
 RETURN 'reversed';
END $$;
REVOKE ALL ON FUNCTION rb_refund_fixture.reverse_pending(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION rb_refund_fixture.reverse_pending(text) TO service_role;
