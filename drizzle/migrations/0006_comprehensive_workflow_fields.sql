ALTER TABLE public.purchase_entries
  ADD COLUMN IF NOT EXISTS supplier_id uuid REFERENCES public.suppliers(id),
  ADD COLUMN IF NOT EXISTS purchased_on date,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS due_date date;

ALTER TABLE public.purchase_entries
  ADD CONSTRAINT purchase_entries_payment_status_check
  CHECK (payment_status IN ('paid', 'supplier_credit'));

ALTER TABLE public.purchase_items
  ADD COLUMN IF NOT EXISTS batch_no text,
  ADD COLUMN IF NOT EXISTS expiry_date date;

CREATE TABLE public.cash_drops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id),
  business_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  amount numeric NOT NULL CHECK (amount > 0),
  destination text NOT NULL DEFAULT 'safe',
  notes text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.cash_drops TO authenticated;
GRANT ALL ON public.cash_drops TO service_role;
ALTER TABLE public.cash_drops ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view cash drops for accessible stores"
  ON public.cash_drops FOR SELECT TO authenticated
  USING (is_staff((SELECT auth.uid())) AND can_access_store((SELECT auth.uid()), store_id));
CREATE POLICY "Staff can record cash drops for accessible stores"
  ON public.cash_drops FOR INSERT TO authenticated
  WITH CHECK (
    is_staff((SELECT auth.uid()))
    AND created_by = (SELECT auth.uid())
    AND can_access_store((SELECT auth.uid()), store_id)
  );
CREATE INDEX IF NOT EXISTS cash_drops_store_day_idx ON public.cash_drops (store_id, business_date DESC);
CREATE INDEX IF NOT EXISTS purchase_entries_supplier_invoice_idx ON public.purchase_entries (store_id, supplier_id, invoice_no);