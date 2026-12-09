-- Migración para agregar la columna pvp_usd (precio detal en dólares) a la tabla inventory
ALTER TABLE public.inventory ADD COLUMN IF NOT EXISTS pvp_usd numeric DEFAULT 0;
