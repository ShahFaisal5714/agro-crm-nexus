CREATE OR REPLACE FUNCTION public.can_insert_valid_cash_transaction(
  p_transaction_type text,
  p_amount numeric,
  p_reference_id text,
  p_reference_type text,
  p_transaction_date date,
  p_created_by uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  caller_id uuid := auth.uid();
  source_id uuid;
BEGIN
  IF caller_id IS NULL
    OR p_created_by IS DISTINCT FROM caller_id
    OR p_amount IS NULL
    OR p_amount <= 0
    OR p_reference_id IS NULL
    OR p_reference_id !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  THEN
    RETURN FALSE;
  END IF;

  IF NOT (
    public.has_role(caller_id, 'territory_sales_manager'::public.app_role)
    OR public.has_role(caller_id, 'accountant'::public.app_role)
  ) THEN
    RETURN FALSE;
  END IF;

  source_id := p_reference_id::uuid;

  IF p_transaction_type = 'sale_cash' AND p_reference_type = 'sales_order' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.sales_orders so
      WHERE so.id = source_id
        AND so.created_by = caller_id
        AND so.total_amount = p_amount
        AND so.order_date = p_transaction_date
        AND so.status <> 'cancelled'
    );
  END IF;

  IF p_transaction_type = 'supplier_payment' AND p_reference_type = 'supplier_payment' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.supplier_payments sp
      WHERE sp.id = source_id
        AND sp.created_by = caller_id
        AND sp.amount = p_amount
        AND sp.payment_date = p_transaction_date
    );
  END IF;

  RETURN FALSE;
END;
$function$;

REVOKE ALL ON FUNCTION public.can_insert_valid_cash_transaction(text, numeric, text, text, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_insert_valid_cash_transaction(text, numeric, text, text, date, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Accountants can insert cash transactions" ON public.cash_transactions;
DROP POLICY IF EXISTS "Territory managers can insert cash transactions" ON public.cash_transactions;

CREATE POLICY "Cash entries must match an authorized source"
ON public.cash_transactions
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR public.can_insert_valid_cash_transaction(
    transaction_type,
    amount,
    reference_id,
    reference_type,
    transaction_date,
    created_by
  )
);

DROP POLICY IF EXISTS "All authenticated users can view suppliers" ON public.suppliers;
DROP POLICY IF EXISTS "Admins can manage suppliers" ON public.suppliers;

CREATE POLICY "Operational roles can view suppliers"
ON public.suppliers
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (SELECT public.has_role((SELECT auth.uid()), 'territory_sales_manager'::public.app_role))
  OR (SELECT public.has_role((SELECT auth.uid()), 'employee'::public.app_role))
);

CREATE POLICY "Admins can insert suppliers"
ON public.suppliers
FOR INSERT
TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Admins can update suppliers"
ON public.suppliers
FOR UPDATE
TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Admins can delete suppliers"
ON public.suppliers
FOR DELETE
TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "All authenticated can view territory officers" ON public.territory_officers;
DROP POLICY IF EXISTS "Admins can manage territory officers" ON public.territory_officers;
DROP POLICY IF EXISTS "Accountants can manage territory officers" ON public.territory_officers;

CREATE POLICY "Admins and accountants can view territory officers"
ON public.territory_officers
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (SELECT public.has_role((SELECT auth.uid()), 'accountant'::public.app_role))
);

CREATE POLICY "Admins and accountants can insert territory officers"
ON public.territory_officers
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (SELECT public.has_role((SELECT auth.uid()), 'accountant'::public.app_role))
);

CREATE POLICY "Admins and accountants can update territory officers"
ON public.territory_officers
FOR UPDATE
TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (SELECT public.has_role((SELECT auth.uid()), 'accountant'::public.app_role))
)
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (SELECT public.has_role((SELECT auth.uid()), 'accountant'::public.app_role))
);

CREATE POLICY "Admins and accountants can delete territory officers"
ON public.territory_officers
FOR DELETE
TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (SELECT public.has_role((SELECT auth.uid()), 'accountant'::public.app_role))
);