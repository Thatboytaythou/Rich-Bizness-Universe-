-- Both the synthetic and the recorded Stripe replay supply a single $15 checkout.
DO $$ DECLARE intent text; BEGIN
 IF current_database()<>'rb_store_integrated_fixture' OR inet_server_addr() IS NOT NULL
   OR current_user<>'service_role' THEN RAISE EXCEPTION 'Disposable fixture only'; END IF;
 SELECT payment_intent_id INTO STRICT intent FROM public.rb_stripe_refund_review;
 IF (SELECT pending_cents FROM public.creator_available_balances) IS DISTINCT FROM 1275
   THEN RAISE EXCEPTION 'Missing pre-adjustment seller credit'; END IF;
 -- Previous payout and mixed proceeds must remain for manual review.
 UPDATE public.creator_available_balances SET pending_cents=975,paid_out_cents=300;
 IF rb_refund_fixture.reverse_pending(intent)<>'review' THEN RAISE EXCEPTION 'Prior payout'; END IF;
 UPDATE public.creator_available_balances SET paid_out_cents=0,pending_cents=1475,earned_cents=1475;
 IF rb_refund_fixture.reverse_pending(intent)<>'review' THEN RAISE EXCEPTION 'Mixed proceeds'; END IF;
 UPDATE public.creator_available_balances SET pending_cents=1275,earned_cents=1275,currency='eur';
 IF rb_refund_fixture.reverse_pending(intent)<>'review' THEN RAISE EXCEPTION 'Currency mismatch'; END IF;
 UPDATE public.creator_available_balances SET currency='usd';
 IF EXISTS(SELECT FROM rb_refund_fixture.pending_reversals) THEN RAISE EXCEPTION 'Premature reversal'; END IF;
 IF rb_refund_fixture.reverse_pending(intent)<>'reversed' THEN RAISE EXCEPTION 'Full refund missed'; END IF;
 IF rb_refund_fixture.reverse_pending(intent)<>'already_reversed' THEN RAISE EXCEPTION 'Duplicate reversal'; END IF;
 IF (SELECT count(*) FROM rb_refund_fixture.pending_reversals)<>2
    OR (SELECT sum(amount_cents) FROM rb_refund_fixture.pending_reversals) IS DISTINCT FROM 1275
    OR (SELECT count(*) FROM public.creator_available_balances WHERE pending_cents=0 AND earned_cents=0 AND paid_out_cents=0 AND available_cents=0)<>1
    OR (SELECT count(*) FROM public.store_orders WHERE payment_status='refunded')<>2
    OR EXISTS(SELECT FROM public.user_product_unlocks WHERE expires_at IS NULL OR expires_at>now())
    OR (SELECT review_status FROM public.rb_stripe_refund_review) IS DISTINCT FROM 'pending'
 THEN RAISE EXCEPTION 'Seller reversal integrity'; END IF;
END $$;
