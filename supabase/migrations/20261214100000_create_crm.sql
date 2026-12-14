-- CRM de prospección (portado de prospector-crm): leads de Google Maps vía treg,
-- historial de búsquedas y ajustes del CRM.

CREATE TABLE IF NOT EXISTS public.crm_leads (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  place_id text,
  nombre text NOT NULL,
  categoria text,
  direccion text,
  ciudad text,
  pais text,
  telefono text,
  tipo_tel text,          -- 'movil' | 'fijo' | '?'
  wa text,                -- número para wa.me, null si es fijo
  web text,
  email text,
  rating numeric,
  resenas integer,
  maps text,
  busqueda text,
  etapa text NOT NULL DEFAULT 'nuevo',  -- nuevo | contactado | reunion | cliente | descartado
  notas text NOT NULL DEFAULT '',
  venta numeric,
  prioridad integer NOT NULL DEFAULT 0,
  contactado_at timestamptz,
  seguimiento_at timestamptz,
  cerrado_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_leads_place_id_key ON public.crm_leads(place_id) WHERE place_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS crm_leads_etapa_idx ON public.crm_leads(etapa);
CREATE INDEX IF NOT EXISTS crm_leads_telefono_idx ON public.crm_leads(telefono);

CREATE TABLE IF NOT EXISTS public.crm_busquedas (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  busqueda text NOT NULL,
  encontrados integer NOT NULL DEFAULT 0,
  agregados integer NOT NULL DEFAULT 0,
  repetidos integer NOT NULL DEFAULT 0,
  costo_usd numeric NOT NULL DEFAULT 0,
  servido_por text,
  call_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.crm_ajustes (
  id integer NOT NULL PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  datos jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.crm_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_busquedas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_ajustes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view crm_leads" ON public.crm_leads;
CREATE POLICY "Anyone can view crm_leads" ON public.crm_leads FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can insert crm_leads" ON public.crm_leads;
CREATE POLICY "Anyone can insert crm_leads" ON public.crm_leads FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can update crm_leads" ON public.crm_leads;
CREATE POLICY "Anyone can update crm_leads" ON public.crm_leads FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can delete crm_leads" ON public.crm_leads;
CREATE POLICY "Anyone can delete crm_leads" ON public.crm_leads FOR DELETE USING (true);

DROP POLICY IF EXISTS "Anyone can view crm_busquedas" ON public.crm_busquedas;
CREATE POLICY "Anyone can view crm_busquedas" ON public.crm_busquedas FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can insert crm_busquedas" ON public.crm_busquedas;
CREATE POLICY "Anyone can insert crm_busquedas" ON public.crm_busquedas FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can view crm_ajustes" ON public.crm_ajustes;
CREATE POLICY "Anyone can view crm_ajustes" ON public.crm_ajustes FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can insert crm_ajustes" ON public.crm_ajustes;
CREATE POLICY "Anyone can insert crm_ajustes" ON public.crm_ajustes FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can update crm_ajustes" ON public.crm_ajustes;
CREATE POLICY "Anyone can update crm_ajustes" ON public.crm_ajustes FOR UPDATE USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_leads TO anon, authenticated;
GRANT SELECT, INSERT ON public.crm_busquedas TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.crm_ajustes TO anon, authenticated;
