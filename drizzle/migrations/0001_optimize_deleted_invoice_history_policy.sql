DROP POLICY "Authorized users can view deleted invoice history" ON public.deleted_invoice_items;

CREATE POLICY "Authorized users can view deleted invoice history"
ON public.deleted_invoice_items
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::app_role))
  OR (SELECT public.has_role((SELECT auth.uid()), 'accountant'::app_role))
  OR (
    (SELECT public.has_role((SELECT auth.uid()), 'territory_sales_manager'::app_role))
    AND territory_id IN (
      SELECT d.territory_id
      FROM public.dealers d
      JOIN public.user_roles ur
        ON ur.territory = (
          SELECT t.code FROM public.territories t WHERE t.id = d.territory_id
        )
      WHERE ur.user_id = (SELECT auth.uid())
    )
  )
  OR (
    (SELECT public.has_role((SELECT auth.uid()), 'dealer'::app_role))
    AND dealer_id IN (
      SELECT d.id FROM public.dealers d WHERE d.user_id = (SELECT auth.uid())
    )
  )
);