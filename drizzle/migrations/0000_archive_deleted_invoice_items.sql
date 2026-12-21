CREATE TABLE public.deleted_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL,
  invoice_item_id uuid NOT NULL UNIQUE,
  invoice_number text NOT NULL,
  invoice_date date NOT NULL,
  invoice_status text NOT NULL,
  invoice_source text,
  dealer_id uuid NOT NULL,
  dealer_name text,
  territory_id uuid,
  product_id uuid NOT NULL,
  product_name text,
  product_sku text,
  description text,
  quantity integer NOT NULL,
  unit_price numeric NOT NULL,
  total numeric NOT NULL,
  created_by uuid,
  deleted_by uuid,
  deleted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX deleted_invoice_items_product_date_idx
  ON public.deleted_invoice_items (product_id, invoice_date DESC, deleted_at DESC);
CREATE INDEX deleted_invoice_items_dealer_idx
  ON public.deleted_invoice_items (dealer_id);
CREATE INDEX deleted_invoice_items_territory_idx
  ON public.deleted_invoice_items (territory_id);

GRANT SELECT ON public.deleted_invoice_items TO authenticated;
GRANT ALL ON public.deleted_invoice_items TO service_role;
ALTER TABLE public.deleted_invoice_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authorized users can view deleted invoice history"
ON public.deleted_invoice_items
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'accountant'::app_role)
  OR (
    has_role(auth.uid(), 'territory_sales_manager'::app_role)
    AND territory_id IN (
      SELECT d.territory_id
      FROM public.dealers d
      JOIN public.user_roles ur
        ON ur.territory = (
          SELECT t.code FROM public.territories t WHERE t.id = d.territory_id
        )
      WHERE ur.user_id = auth.uid()
    )
  )
  OR (
    has_role(auth.uid(), 'dealer'::app_role)
    AND dealer_id IN (
      SELECT d.id FROM public.dealers d WHERE d.user_id = auth.uid()
    )
  )
);

CREATE OR REPLACE FUNCTION public.archive_invoice_items_before_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.deleted_invoice_items (
    invoice_id, invoice_item_id, invoice_number, invoice_date, invoice_status,
    invoice_source, dealer_id, dealer_name, territory_id, product_id,
    product_name, product_sku, description, quantity, unit_price, total,
    created_by, deleted_by
  )
  SELECT
    OLD.id,
    ii.id,
    OLD.invoice_number,
    OLD.invoice_date,
    OLD.status,
    OLD.source,
    OLD.dealer_id,
    d.dealer_name,
    d.territory_id,
    ii.product_id,
    p.name,
    p.sku,
    ii.description,
    ii.quantity,
    ii.unit_price,
    ii.total,
    OLD.created_by,
    auth.uid()
  FROM public.invoice_items ii
  LEFT JOIN public.dealers d ON d.id = OLD.dealer_id
  LEFT JOIN public.products p ON p.id = ii.product_id
  WHERE ii.invoice_id = OLD.id
  ON CONFLICT (invoice_item_id) DO NOTHING;

  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.archive_invoice_items_before_delete() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER archive_invoice_items_before_delete
BEFORE DELETE ON public.invoices
FOR EACH ROW
EXECUTE FUNCTION public.archive_invoice_items_before_delete();