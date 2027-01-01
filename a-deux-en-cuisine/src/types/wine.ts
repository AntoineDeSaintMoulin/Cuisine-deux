/** Types du Frigo à vin */

export type WineColor = 'rouge' | 'blanc' | 'rosé' | 'effervescent' | 'liquoreux' | 'autre';

export const WINE_COLORS: WineColor[] = ['rouge', 'blanc', 'rosé', 'effervescent', 'liquoreux', 'autre'];

export type BottleStatus = 'en_cave' | 'reservee' | 'ouverte';

export interface Wine {
  id: string;
  name: string;
  producer?: string | null;
  vintage?: number | null; // vide si non millésimé
  appellation?: string | null;
  region?: string | null;
  country?: string | null;
  color: WineColor;
  grapes?: string | null;
  format?: string | null; // ex. « 75 cl »
  photo_url?: string | null;
  drink_from?: number | null; // années
  drink_until?: number | null;
  peak_from?: number | null;
  peak_until?: number | null;
  serve_temp_min?: number | null; // °C
  serve_temp_max?: number | null;
  decant_minutes?: number | null; // 0 = pas de carafage
  notes?: string | null;
  /** Champs proposés par l'app (estimation) plutôt que lus sur l'étiquette ou saisis */
  estimated_fields: string[];
  created_at?: string;
}

export interface Bottle {
  id: string;
  wine_id: string;
  shelf?: number | null; // 1 = étage du haut ; null = hors frigo
  slot?: number | null; // 1 = place de gauche
  status: BottleStatus;
  purchase_date?: string | null; // 'YYYY-MM-DD'
  purchase_price?: number | null;
  purchase_place?: string | null;
  occasion?: string | null;
  opened_at?: string | null;
  created_at?: string;
}

export interface Valuation {
  id: string;
  wine_id: string;
  amount: number; // par bouteille
  valued_on: string; // 'YYYY-MM-DD'
  source?: string | null;
  created_at?: string;
}

export interface Tasting {
  id: string;
  bottle_id?: string | null;
  wine_id?: string | null;
  tasted_on: string; // 'YYYY-MM-DD'
  rating_1?: number | null; // note de la 1re personne (sur 5)
  rating_2?: number | null; // note de la 2e personne (sur 5)
  comment?: string | null;
  photo_url?: string | null;
  guests?: string | null;
  recipe_id?: string | null;
  meal_id?: string | null;
  dish?: string | null;
  created_at?: string;
}

export interface FridgeConfig {
  id: string; // toujours 'frigo'
  shelves: number[]; // nombre de places par étage, du haut vers le bas
  person_names: string[]; // [personne 1, personne 2]
  big_bottle_threshold: number; // € : au-delà, c'est une « grande bouteille »
  updated_at?: string;
}

export const DEFAULT_FRIDGE: FridgeConfig = {
  id: 'frigo',
  shelves: [4, 4, 4, 4],
  person_names: ['Antoine', 'Mathilde'],
  big_bottle_threshold: 40,
};

export type Maturity = 'a_garder' | 'pret' | 'apogee' | 'boire_vite' | 'passe' | 'inconnue';
