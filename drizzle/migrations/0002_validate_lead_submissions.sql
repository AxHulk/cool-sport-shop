DROP POLICY IF EXISTS "Anyone can submit a lead" ON public.leads;
CREATE POLICY "Anyone can submit a valid lead" ON public.leads
FOR INSERT TO anon, authenticated
WITH CHECK (
  (email IS NOT NULL OR phone IS NOT NULL)
  AND (email IS NULL OR (char_length(email) <= 255 AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'))
  AND (phone IS NULL OR (char_length(phone) BETWEEN 5 AND 32 AND phone ~ '^[0-9+()\s-]+$'))
  AND source = 'popup_discount_10'
);
GRANT INSERT ON public.leads TO anon, authenticated;