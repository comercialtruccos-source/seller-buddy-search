-- Buffer de producción: tamaño objetivo de inventario por referencia esencial
CREATE TABLE IF NOT EXISTS public.production_buffers (
  referencia text NOT NULL PRIMARY KEY,
  buffer_size integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.production_buffers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view production_buffers" ON public.production_buffers;
CREATE POLICY "Anyone can view production_buffers" ON public.production_buffers FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can insert production_buffers" ON public.production_buffers;
CREATE POLICY "Anyone can insert production_buffers" ON public.production_buffers FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can update production_buffers" ON public.production_buffers;
CREATE POLICY "Anyone can update production_buffers" ON public.production_buffers FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can delete production_buffers" ON public.production_buffers;
CREATE POLICY "Anyone can delete production_buffers" ON public.production_buffers FOR DELETE USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.production_buffers TO anon, authenticated;
