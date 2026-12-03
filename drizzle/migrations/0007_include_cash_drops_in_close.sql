CREATE OR REPLACE FUNCTION public.submit_cash_closing(_store uuid, _day date, _opening numeric, _counted numeric, _payouts numeric, _notes text DEFAULT NULL::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE cs numeric; cc numeric; ce numeric; cd numeric; expected numeric; close_id uuid; start_at timestamptz; end_at timestamptz;
BEGIN
 IF NOT public.is_staff(auth.uid()) OR NOT public.can_access_store(auth.uid(),_store) THEN RAISE EXCEPTION 'Not permitted'; END IF;
 IF _day IS NULL OR _day>(now() AT TIME ZONE 'Asia/Kolkata')::date OR _opening IS NULL OR _counted IS NULL OR _payouts IS NULL OR _opening<0 OR _counted<0 OR _payouts<0 OR _opening::text IN ('NaN','Infinity') OR _counted::text IN ('NaN','Infinity') OR _payouts::text IN ('NaN','Infinity') THEN RAISE EXCEPTION 'Enter a valid date and non-negative cash amounts'; END IF;
 start_at=_day::timestamp AT TIME ZONE 'Asia/Kolkata'; end_at=(_day+1)::timestamp AT TIME ZONE 'Asia/Kolkata';
 SELECT coalesce(sum(amount_cash),0) INTO cs FROM public.sales WHERE store_id=_store AND created_at>=start_at AND created_at<end_at AND status IN ('completed','credit');
 SELECT coalesce(sum(amount),0) INTO cc FROM public.credit_collections WHERE store_id=_store AND collected_at>=start_at AND collected_at<end_at AND payment_mode='cash';
 SELECT coalesce(sum(amount),0) INTO ce FROM public.expenses WHERE store_id=_store AND spent_on=_day AND payment_mode='cash';
 SELECT coalesce(sum(amount),0) INTO cd FROM public.cash_drops WHERE store_id=_store AND business_date=_day;
 expected=_opening+cs+cc-ce-_payouts-cd;
 INSERT INTO public.cash_closings(store_id,business_date,opening_float,counted_cash,cash_payouts,cash_sales,cash_collections,cash_expenses,expected_cash,variance,notes,created_by) VALUES(_store,_day,_opening,_counted,_payouts,cs,cc,ce,expected,_counted-expected,nullif(trim(_notes),''),auth.uid()) RETURNING id INTO close_id;
 RETURN close_id;
END $function$;