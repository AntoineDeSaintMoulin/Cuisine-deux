-- ============================================================================
-- Frigo à vin — V2 : liens « carte des vins » pour les invités
-- Migration ADDITIVE : crée une seule table, ne modifie ni ne supprime rien.
-- Peut être exécutée plusieurs fois sans risque.
-- À coller dans Supabase : SQL Editor → New query → Run.
-- ============================================================================

-- Un lien = un identifiant aléatoire (non devinable), désactivable à tout moment.
CREATE TABLE IF NOT EXISTS public.wine_guest_links (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    label       TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at  TIMESTAMPTZ
);

ALTER TABLE public.wine_guest_links ENABLE ROW LEVEL SECURITY;

-- Lire, créer et désactiver un lien. Pas de règle de suppression : un lien se désactive, il ne s'efface pas.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'wine_guest_links' AND policyname = 'Anon read guest links') THEN
        CREATE POLICY "Anon read guest links" ON public.wine_guest_links FOR SELECT TO anon, authenticated USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'wine_guest_links' AND policyname = 'Anon create guest links') THEN
        CREATE POLICY "Anon create guest links" ON public.wine_guest_links FOR INSERT TO anon, authenticated WITH CHECK (revoked_at IS NULL);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'wine_guest_links' AND policyname = 'Anon revoke guest links') THEN
        CREATE POLICY "Anon revoke guest links" ON public.wine_guest_links FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
    END IF;
END $$;
