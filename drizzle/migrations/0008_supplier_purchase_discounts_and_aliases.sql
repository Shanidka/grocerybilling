ALTER TABLE public.purchase_entries
  ADD COLUMN supplier_discount_mode text NOT NULL DEFAULT 'fixed',
  ADD COLUMN supplier_discount_input numeric NOT NULL DEFAULT 0,
  ADD COLUMN supplier_discount_amount numeric NOT NULL DEFAULT 0,
  ADD CONSTRAINT purchase_entries_supplier_discount_mode_check CHECK (supplier_discount_mode IN ('fixed', 'percent')),
  ADD CONSTRAINT purchase_entries_supplier_discount_input_check CHECK (supplier_discount_input >= 0),
  ADD CONSTRAINT purchase_entries_supplier_discount_amount_check CHECK (supplier_discount_amount >= 0);

ALTER TABLE public.purchase_items
  ADD COLUMN billing_name text,
  ADD COLUMN purchase_rate numeric,
  ADD COLUMN supplier_discount numeric NOT NULL DEFAULT 0,
  ADD COLUMN invoice_discount_allocated numeric NOT NULL DEFAULT 0,
  ADD CONSTRAINT purchase_items_supplier_discount_check CHECK (supplier_discount >= 0),
  ADD CONSTRAINT purchase_items_invoice_discount_check CHECK (invoice_discount_allocated >= 0);

UPDATE public.purchase_items SET purchase_rate = cost WHERE purchase_rate IS NULL;