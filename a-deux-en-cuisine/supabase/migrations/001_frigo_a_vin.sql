-- ==============================================================================
-- FRIGO À VIN — migration additive (à coller dans Supabase > SQL Editor > Run)
-- Ne supprime ni ne modifie aucune donnée existante. Peut être rejouée sans risque.
-- ==============================================================================

-- 1. RÉGLAGES DU FRIGO (une seule ligne, id = 'frigo')
CREATE TABLE IF NOT EXISTS wine_fridge (
    id TEXT PRIMARY KEY DEFAULT 'frigo',
    shelves INT[] NOT NULL DEFAULT '{4,4,4,4}',          -- places par étage, du haut vers le bas
    person_names TEXT[] NOT NULL DEFAULT '{Antoine,Mathilde}',
    big_bottle_threshold NUMERIC NOT NULL DEFAULT 40,     -- € : « grande bouteille » au-delà
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. VINS (la fiche, commune à plusieurs bouteilles identiques)
CREATE TABLE IF NOT EXISTS wines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    producer TEXT,
    vintage INT,                       -- NULL si non millésimé
    appellation TEXT,
    region TEXT,
    country TEXT,
    color TEXT NOT NULL DEFAULT 'rouge' CHECK (color IN ('rouge', 'blanc', 'rosé', 'effervescent', 'liquoreux', 'autre')),
    grapes TEXT,
    format TEXT,
    photo_url TEXT,
    drink_from INT,                    -- fenêtre de dégustation (années)
    drink_until INT,
    peak_from INT,                     -- apogée (années)
    peak_until INT,
    serve_temp_min INT,                -- °C
    serve_temp_max INT,
    decant_minutes INT,                -- 0 = pas de carafage
    notes TEXT,
    estimated_fields TEXT[] NOT NULL DEFAULT '{}',  -- champs estimés (et non lus sur l'étiquette)
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. BOUTEILLES (chaque bouteille physique est distincte)
CREATE TABLE IF NOT EXISTS wine_bottles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wine_id UUID NOT NULL REFERENCES wines(id) ON DELETE CASCADE,
    shelf INT,                         -- NULL = hors frigo
    slot INT,
    status TEXT NOT NULL DEFAULT 'en_cave' CHECK (status IN ('en_cave', 'reservee', 'ouverte')),
    purchase_date DATE,
    purchase_price NUMERIC,
    purchase_place TEXT,
    occasion TEXT,
    opened_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Une place ne contient qu'une bouteille (les bouteilles ouvertes ne comptent plus)
CREATE UNIQUE INDEX IF NOT EXISTS uq_wine_bottles_place
    ON wine_bottles (shelf, slot)
    WHERE shelf IS NOT NULL AND slot IS NOT NULL AND status <> 'ouverte';
CREATE INDEX IF NOT EXISTS idx_wine_bottles_wine_id ON wine_bottles(wine_id);

-- 4. VALEUR ESTIMÉE (historique conservé)
CREATE TABLE IF NOT EXISTS wine_valuations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wine_id UUID NOT NULL REFERENCES wines(id) ON DELETE CASCADE,
    amount NUMERIC NOT NULL CHECK (amount >= 0),   -- par bouteille
    valued_on DATE NOT NULL DEFAULT CURRENT_DATE,
    source TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wine_valuations_wine_id ON wine_valuations(wine_id);

-- 5. DÉGUSTATIONS
CREATE TABLE IF NOT EXISTS wine_tastings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bottle_id UUID REFERENCES wine_bottles(id) ON DELETE SET NULL,
    wine_id UUID REFERENCES wines(id) ON DELETE SET NULL,
    tasted_on DATE NOT NULL DEFAULT CURRENT_DATE,
    rating_1 NUMERIC CHECK (rating_1 BETWEEN 0 AND 5),  -- note de la 1re personne (Antoine)
    rating_2 NUMERIC CHECK (rating_2 BETWEEN 0 AND 5),  -- note de la 2e personne (Mathilde)
    comment TEXT,
    photo_url TEXT,
    guests TEXT,
    recipe_id UUID REFERENCES recipes(id) ON DELETE SET NULL,
    meal_id UUID REFERENCES meals(id) ON DELETE SET NULL,
    dish TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. ACCÈS (même règle que le reste de l'app : pas de comptes, clé anon)
ALTER TABLE wine_fridge ENABLE ROW LEVEL SECURITY;
ALTER TABLE wines ENABLE ROW LEVEL SECURITY;
ALTER TABLE wine_bottles ENABLE ROW LEVEL SECURITY;
ALTER TABLE wine_valuations ENABLE ROW LEVEL SECURITY;
ALTER TABLE wine_tastings ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['wine_fridge', 'wines', 'wine_bottles', 'wine_valuations', 'wine_tastings'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'Anon full access ' || t) THEN
            EXECUTE format('CREATE POLICY %I ON %I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)', 'Anon full access ' || t, t);
        END IF;
    END LOOP;
END $$;

-- 7. TEMPS RÉEL (synchronisation entre vos deux téléphones)
DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['wine_fridge', 'wines', 'wine_bottles', 'wine_valuations', 'wine_tastings'] LOOP
        IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
           AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', t);
        END IF;
    END LOOP;
END $$;

-- 8. PHOTOS (stockage Supabase, gratuit jusqu'à 1 Go ; photos réduites à ~1600 px)
-- Dossier public : chaque photo a une adresse aléatoire impossible à deviner.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('wine-photos', 'wine-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT DO NOTHING;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Anon upload wine photos') THEN
        CREATE POLICY "Anon upload wine photos" ON storage.objects
            FOR INSERT TO anon, authenticated
            WITH CHECK (bucket_id = 'wine-photos');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Anon read wine photos') THEN
        CREATE POLICY "Anon read wine photos" ON storage.objects
            FOR SELECT TO anon, authenticated
            USING (bucket_id = 'wine-photos');
    END IF;
END $$;

-- ==============================================================================
-- 9. VOTRE FRIGO ET VOS 14 VINS (saisis d'après vos photos)
-- Ce qui est lisible sur l'étiquette est saisi tel quel ; le reste est listé dans
-- estimated_fields et apparaît avec le badge « estimé » dans l'app.
-- Prix d'achat et valeur : non renseignés (jamais inventés).
-- Emplacements : provisoires, à corriger dans l'app (« Déplacer »).
-- ==============================================================================
INSERT INTO wine_fridge (id, shelves, person_names, big_bottle_threshold)
VALUES ('frigo', '{4,4,4,4}', '{Antoine,Mathilde}', 40)
ON CONFLICT DO NOTHING;

INSERT INTO wines (id, name, producer, vintage, appellation, region, country, color, grapes, format,
                   drink_from, peak_from, peak_until, drink_until, serve_temp_min, serve_temp_max, decant_minutes, notes, estimated_fields, created_at)
VALUES
('a1000000-0000-4000-8000-000000000001', 'Nizza Riserva', 'Tenuta Olim Bauda', 2020, 'Nizza DOCG Riserva', 'Piémont', 'Italie', 'rouge', 'Barbera', '75 cl',
  2024, 2026, 2031, 2035, 16, 17, 60, '15,5 % vol.',
  '{grapes,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now()),
('a1000000-0000-4000-8000-000000000002', 'Château Carteau Côtes Daugay', 'Vignobles Jacques Bertrand', 2020, 'Saint-Émilion Grand Cru', 'Bordeaux', 'France', 'rouge', 'Merlot, Cabernet franc', '75 cl',
  2025, 2027, 2032, 2036, 16, 17, 60, NULL,
  '{grapes,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '1 second'),
('a1000000-0000-4000-8000-000000000003', 'Château La Sablière — Cuvée Saint Vincent Vieilles Vignes', 'SCEA Vignobles Avezou', 2022, 'Saint-Émilion', 'Bordeaux', 'France', 'rouge', 'Merlot, Cabernet franc', '75 cl',
  2025, 2027, 2031, 2034, 16, 17, 45, 'Mis en bouteille au château. 14 % vol.',
  '{grapes,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '2 seconds'),
('a1000000-0000-4000-8000-000000000004', 'Château Roquetaillade La Grange', 'Guignard', 2016, 'Graves', 'Bordeaux', 'France', 'rouge', 'Merlot, Cabernet sauvignon', '75 cl',
  2020, 2022, 2027, 2030, 16, 17, 30, NULL,
  '{producer,grapes,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '3 seconds'),
('a1000000-0000-4000-8000-000000000005', 'Domaine de Courteillac', NULL, 2019, 'Bordeaux Supérieur', 'Bordeaux', 'France', 'rouge', 'Merlot, Cabernet', '75 cl',
  2022, 2024, 2028, 2030, 16, 17, 30, 'Étiquette : « Grand vin de Bordeaux ».',
  '{appellation,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '4 seconds'),
('a1000000-0000-4000-8000-000000000006', 'Château Vaugelas — Le Prieuré', 'Bonfils Domaines & Châteaux', 2022, 'Corbières', 'Languedoc', 'France', 'rouge', 'Syrah, Grenache, Carignan', '75 cl',
  2024, 2025, 2028, 2030, 16, 17, 30, 'Élevé en fûts de chêne. Médaille 2023.',
  '{color,grapes,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '5 seconds'),
('a1000000-0000-4000-8000-000000000007', 'Esprit des Arches', NULL, 2021, 'Côtes du Rhône', 'Vallée du Rhône', 'France', 'rouge', 'Grenache, Syrah', '75 cl',
  2023, 2023, 2025, 2027, 15, 16, 0, NULL,
  '{color,region,country,grapes,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '6 seconds'),
('a1000000-0000-4000-8000-000000000008', 'Meursault', 'Yvonnick Debray', 2020, 'Meursault', 'Bourgogne', 'France', 'blanc', 'Chardonnay', '75 cl',
  2023, 2025, 2030, 2032, 11, 13, 0, 'Étiquette : « Récolte 2020 ».',
  '{color,region,country,grapes,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '7 seconds'),
('a1000000-0000-4000-8000-000000000009', 'Chablis Premier Cru Fourchaume', 'Louis Jadot', 2020, 'Chablis Premier Cru', 'Bourgogne', 'France', 'blanc', 'Chardonnay', '75 cl',
  2023, 2025, 2029, 2032, 10, 12, 0, NULL,
  '{color,region,grapes,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '8 seconds'),
('a1000000-0000-4000-8000-000000000010', 'Santa Tierra Estate Chardonnay Reserva', 'Casa Silva', 2022, 'Valle de Colchagua', 'Colchagua', 'Chili', 'blanc', 'Chardonnay', '75 cl',
  2023, 2023, 2025, 2027, 10, 12, 0, NULL,
  '{color,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '9 seconds'),
('a1000000-0000-4000-8000-000000000011', 'Ultimate Provence', 'Ultimate Provence', 2024, 'Côtes de Provence', 'Provence', 'France', 'blanc', 'Rolle', '75 cl',
  2025, 2025, 2027, 2028, 8, 10, 0, '13 % vol.',
  '{grapes,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '10 seconds'),
('a1000000-0000-4000-8000-000000000012', 'UBY N°3', 'Domaine UBY', NULL, 'Côtes de Gascogne IGP', 'Sud-Ouest', 'France', 'blanc', 'Colombard, Sauvignon', '75 cl',
  2026, 2026, 2027, 2028, 8, 10, 0, 'Millésime non visible sur la photo : à compléter si indiqué au dos.',
  '{color,region,country,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '11 seconds'),
('a1000000-0000-4000-8000-000000000013', 'Madame Dubard — Tendresse', 'Famille Dubard', 2025, NULL, 'Sud-Ouest', 'France', 'blanc', NULL, '75 cl',
  2026, 2026, 2027, 2028, 8, 10, 0, 'Blanc « doux & fruité ».',
  '{producer,color,region,country,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '12 seconds'),
('a1000000-0000-4000-8000-000000000014', 'Coteaux Varois en Provence', 'Le Cellier de Saint Louis', 2024, 'Coteaux Varois en Provence', 'Provence', 'France', 'rosé', 'Grenache, Cinsault, Syrah', '75 cl',
  2025, 2025, 2026, 2027, 8, 10, 0, NULL,
  '{region,country,grapes,format,drink_from,peak_from,peak_until,drink_until,serve_temp_min,serve_temp_max,decant_minutes}', now() + interval '13 seconds')
ON CONFLICT DO NOTHING;

INSERT INTO wine_bottles (id, wine_id, shelf, slot, status, created_at)
VALUES
('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 1, 1, 'en_cave', now()),
('b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002', 1, 2, 'en_cave', now() + interval '1 second'),
('b1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000003', 1, 3, 'en_cave', now() + interval '2 seconds'),
('b1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000004', 1, 4, 'en_cave', now() + interval '3 seconds'),
('b1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000005', 2, 1, 'en_cave', now() + interval '4 seconds'),
('b1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000006', 2, 2, 'en_cave', now() + interval '5 seconds'),
('b1000000-0000-4000-8000-000000000007', 'a1000000-0000-4000-8000-000000000007', 2, 3, 'en_cave', now() + interval '6 seconds'),
('b1000000-0000-4000-8000-000000000008', 'a1000000-0000-4000-8000-000000000008', 2, 4, 'en_cave', now() + interval '7 seconds'),
('b1000000-0000-4000-8000-000000000009', 'a1000000-0000-4000-8000-000000000009', 3, 1, 'en_cave', now() + interval '8 seconds'),
('b1000000-0000-4000-8000-000000000010', 'a1000000-0000-4000-8000-000000000010', 3, 2, 'en_cave', now() + interval '9 seconds'),
('b1000000-0000-4000-8000-000000000011', 'a1000000-0000-4000-8000-000000000011', 3, 3, 'en_cave', now() + interval '10 seconds'),
('b1000000-0000-4000-8000-000000000012', 'a1000000-0000-4000-8000-000000000012', 3, 4, 'en_cave', now() + interval '11 seconds'),
('b1000000-0000-4000-8000-000000000013', 'a1000000-0000-4000-8000-000000000013', 4, 1, 'en_cave', now() + interval '12 seconds'),
('b1000000-0000-4000-8000-000000000014', 'a1000000-0000-4000-8000-000000000014', 4, 2, 'en_cave', now() + interval '13 seconds')
ON CONFLICT DO NOTHING;
