import type { Bottle, FridgeConfig, Maturity, Valuation, Wine, WineColor } from '../types/wine';

/* ============================================================================
 * Règles intégrées (sans IA) : profil de garde par appellation / couleur.
 * Tout ce qui sort d'ici est présenté comme une ESTIMATION modifiable.
 * ========================================================================== */

export type Body = 'leger' | 'moyen' | 'corse';

interface Profile {
  /** mots-clés cherchés dans appellation + nom + région (sans accents, minuscules) */
  keys: string[];
  color?: WineColor;
  /** années après le millésime : début fenêtre, début apogée, fin apogée, fin fenêtre */
  ages: [number, number, number, number];
  body: Body;
  /** vin de garde / prestigieux : compte comme « grande bouteille » si la valeur est inconnue */
  prestige?: boolean;
  temp: [number, number];
  decant: number; // minutes, quand le vin est jeune
}

// L'ordre compte : le premier profil qui correspond gagne (du plus précis au plus général).
const PROFILES: Profile[] = [
  // Rouges de grande garde
  { keys: ['pauillac', 'margaux', 'saint-julien', 'saint julien', 'saint-estephe', 'pomerol'], color: 'rouge', ages: [8, 12, 20, 30], body: 'corse', prestige: true, temp: [16, 18], decant: 90 },
  { keys: ['barolo', 'barbaresco', 'brunello', 'hermitage', 'cote-rotie', 'cote rotie'], color: 'rouge', ages: [7, 10, 18, 25], body: 'corse', prestige: true, temp: [16, 18], decant: 90 },
  { keys: ['saint-emilion grand cru', 'saint emilion grand cru'], color: 'rouge', ages: [5, 7, 12, 16], body: 'corse', prestige: true, temp: [16, 17], decant: 60 },
  { keys: ['grand cru'], color: 'rouge', ages: [6, 8, 15, 20], body: 'corse', prestige: true, temp: [16, 17], decant: 60 },
  { keys: ['chateauneuf', 'gigondas', 'vacqueyras', 'cornas', 'bandol', 'madiran', 'cahors'], color: 'rouge', ages: [4, 6, 12, 15], body: 'corse', temp: [16, 18], decant: 60 },
  { keys: ['nizza', 'barbera d\'asti superiore', 'amarone', 'chianti classico riserva', 'rioja reserva', 'ribera del duero'], color: 'rouge', ages: [4, 6, 11, 15], body: 'corse', temp: [16, 17], decant: 60 },
  { keys: ['saint-emilion', 'saint emilion', 'graves', 'pessac', 'medoc', 'haut-medoc', 'fronsac', 'listrac', 'moulis', 'lalande'], color: 'rouge', ages: [3, 5, 10, 14], body: 'corse', temp: [16, 17], decant: 45 },
  { keys: ['premier cru', '1er cru', 'pommard', 'volnay', 'gevrey', 'nuits', 'chambolle', 'vosne', 'morey'], color: 'rouge', ages: [4, 6, 12, 16], body: 'moyen', prestige: true, temp: [15, 16], decant: 30 },
  { keys: ['bordeaux superieur', 'bordeaux', 'cotes de bourg', 'blaye', 'castillon', 'bergerac', 'buzet', 'cotes de duras'], color: 'rouge', ages: [2, 3, 7, 10], body: 'moyen', temp: [16, 17], decant: 30 },
  { keys: ['corbieres', 'minervois', 'languedoc', 'saint-chinian', 'faugeres', 'fitou', 'roussillon', 'pic saint-loup', 'costieres'], color: 'rouge', ages: [2, 3, 6, 8], body: 'moyen', temp: [16, 17], decant: 30 },
  { keys: ['crozes', 'saint-joseph', 'saint joseph', 'cotes du rhone villages', 'rasteau', 'lirac'], color: 'rouge', ages: [2, 3, 7, 10], body: 'moyen', temp: [16, 17], decant: 30 },
  { keys: ['cotes du rhone', 'ventoux', 'luberon', 'grignan'], color: 'rouge', ages: [1, 2, 4, 6], body: 'moyen', temp: [15, 16], decant: 0 },
  { keys: ['bourgogne', 'mercurey', 'givry', 'beaune', 'santenay', 'pinot noir'], color: 'rouge', ages: [2, 3, 7, 10], body: 'leger', temp: [15, 16], decant: 0 },
  { keys: ['beaujolais', 'morgon', 'fleurie', 'brouilly', 'julienas', 'moulin-a-vent', 'chiroubles', 'gamay'], color: 'rouge', ages: [1, 1, 3, 5], body: 'leger', temp: [13, 15], decant: 0 },
  { keys: ['chinon', 'bourgueil', 'saumur', 'anjou'], color: 'rouge', ages: [2, 3, 7, 10], body: 'moyen', temp: [15, 16], decant: 30 },
  // Grands blancs
  { keys: ['montrachet', 'corton-charlemagne', 'chablis grand cru'], color: 'blanc', ages: [4, 6, 14, 20], body: 'corse', prestige: true, temp: [12, 13], decant: 0 },
  { keys: ['chablis premier cru', 'chablis 1er cru', 'fourchaume', 'vaillons', 'montee de tonnerre', 'mont de milieu'], color: 'blanc', ages: [3, 5, 10, 12], body: 'moyen', prestige: true, temp: [11, 13], decant: 0 },
  { keys: ['meursault', 'puligny', 'chassagne'], color: 'blanc', ages: [3, 5, 10, 12], body: 'corse', prestige: true, temp: [11, 13], decant: 0 },
  { keys: ['chablis', 'pouilly-fuisse', 'pouilly fuisse', 'saint-veran', 'macon', 'bourgogne'], color: 'blanc', ages: [1, 2, 5, 7], body: 'moyen', temp: [10, 12], decant: 0 },
  { keys: ['sancerre', 'pouilly-fume', 'pouilly fume', 'menetou', 'quincy', 'reuilly'], color: 'blanc', ages: [1, 1, 3, 5], body: 'leger', temp: [9, 11], decant: 0 },
  { keys: ['savennieres', 'vouvray', 'montlouis', 'alsace grand cru', 'riesling'], color: 'blanc', ages: [2, 4, 10, 15], body: 'moyen', temp: [10, 12], decant: 0 },
  { keys: ['pessac-leognan', 'graves'], color: 'blanc', ages: [2, 3, 8, 12], body: 'moyen', temp: [10, 12], decant: 0 },
  { keys: ['sauternes', 'barsac', 'monbazillac', 'loupiac', 'jurancon', 'coteaux du layon', 'tokaji'], ages: [3, 8, 25, 40], body: 'corse', prestige: true, temp: [8, 10], decant: 0, color: 'liquoreux' },
  // Effervescents
  { keys: ['champagne', 'millesime'], color: 'effervescent', ages: [0, 1, 5, 8], body: 'moyen', prestige: true, temp: [7, 9], decant: 0 },
  { keys: ['cremant', 'prosecco', 'cava', 'petillant', 'blanquette'], color: 'effervescent', ages: [0, 0, 2, 3], body: 'leger', temp: [6, 8], decant: 0 },
  // Rosés
  { keys: ['tavel', 'bandol'], color: 'rosé', ages: [0, 1, 3, 4], body: 'moyen', temp: [10, 12], decant: 0 },
];

// Par défaut, selon la couleur (vins simples, de consommation rapide)
const COLOR_DEFAULTS: Record<WineColor, Omit<Profile, 'keys'>> = {
  rouge: { ages: [1, 2, 5, 7], body: 'moyen', temp: [15, 17], decant: 0 },
  blanc: { ages: [0, 1, 2, 4], body: 'leger', temp: [8, 10], decant: 0 },
  rosé: { ages: [0, 0, 1, 2], body: 'leger', temp: [8, 10], decant: 0 },
  effervescent: { ages: [0, 0, 2, 3], body: 'leger', temp: [6, 8], decant: 0 },
  liquoreux: { ages: [2, 4, 12, 20], body: 'corse', temp: [8, 10], decant: 0 },
  autre: { ages: [0, 1, 3, 5], body: 'moyen', temp: [10, 14], decant: 0 },
};

export const normalize = (s: string | null | undefined) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export function profileFor(wine: Pick<Wine, 'color' | 'appellation' | 'name' | 'region' | 'grapes'>): Omit<Profile, 'keys'> {
  const hay = normalize([wine.appellation, wine.name, wine.region, wine.grapes].filter(Boolean).join(' '));
  const found = PROFILES.find((p) => (!p.color || p.color === wine.color) && p.keys.some((k) => hay.includes(k)));
  return found || COLOR_DEFAULTS[wine.color] || COLOR_DEFAULTS.autre;
}

/** Champs que l'app sait estimer */
export const ESTIMABLE_FIELDS = ['drink_from', 'peak_from', 'peak_until', 'drink_until', 'serve_temp_min', 'serve_temp_max', 'decant_minutes'] as const;

/**
 * Estime la fenêtre de dégustation, l'apogée, la température et le carafage.
 * Sans millésime, on part de l'année d'achat (ou de l'année en cours).
 */
export function estimateWine(
  wine: Pick<Wine, 'color' | 'appellation' | 'name' | 'region' | 'grapes' | 'vintage'>,
  baseYearIfNoVintage = new Date().getFullYear()
): Partial<Wine> {
  const p = profileFor(wine);
  const base = wine.vintage || baseYearIfNoVintage;
  const [a, b, c, d] = wine.vintage ? p.ages : [0, 0, Math.max(1, p.ages[2] - p.ages[1]), Math.max(2, p.ages[3] - p.ages[0])];
  return {
    drink_from: base + a,
    peak_from: base + b,
    peak_until: base + c,
    drink_until: base + d,
    serve_temp_min: p.temp[0],
    serve_temp_max: p.temp[1],
    decant_minutes: p.decant,
  };
}

/* ============================================================================
 * Maturité
 * ========================================================================== */

export function maturityOf(wine: Wine | undefined, year = new Date().getFullYear()): Maturity {
  if (!wine || wine.drink_from == null || wine.drink_until == null) return 'inconnue';
  if (year < wine.drink_from) return 'a_garder';
  if (year > wine.drink_until) return 'passe';
  if (year >= wine.drink_until) return 'boire_vite'; // dernière année de la fenêtre
  if (wine.peak_from != null && wine.peak_until != null && year >= wine.peak_from && year <= wine.peak_until) return 'apogee';
  return 'pret';
}

export const MATURITY_META: Record<Maturity, { label: string; className: string; dot: string; order: number }> = {
  boire_vite: { label: 'À boire vite', className: 'bg-red-50 text-red-700 border-red-200', dot: 'bg-red-500', order: 0 },
  passe: { label: 'Passé', className: 'bg-stone-100 text-stone-600 border-stone-300', dot: 'bg-stone-400', order: 1 },
  apogee: { label: 'À son apogée', className: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500', order: 2 },
  pret: { label: 'Prêt', className: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500', order: 3 },
  a_garder: { label: 'À garder', className: 'bg-sky-50 text-sky-700 border-sky-200', dot: 'bg-sky-500', order: 4 },
  inconnue: { label: 'Dates non renseignées', className: 'bg-[#FBF6EE] text-[#7E6F65] border-[#E8DDD2]', dot: 'bg-[#C9BBAE]', order: 5 },
};

export const MATURITY_ORDER: Maturity[] = ['boire_vite', 'apogee', 'pret', 'a_garder', 'passe', 'inconnue'];

/* ============================================================================
 * Valeur (jamais inventée : dernière estimation saisie, sinon prix d'achat)
 * ========================================================================== */

export function latestValuation(wineId: string, valuations: Valuation[]): Valuation | undefined {
  return valuations
    .filter((v) => v.wine_id === wineId)
    .sort((a, b) => b.valued_on.localeCompare(a.valued_on) || (b.created_at || '').localeCompare(a.created_at || ''))[0];
}

/** Valeur connue d'une bouteille, ou null (« non estimé ») */
export function bottleValue(bottle: Bottle, valuations: Valuation[]): number | null {
  const v = latestValuation(bottle.wine_id, valuations);
  if (v) return Number(v.amount);
  return bottle.purchase_price != null ? Number(bottle.purchase_price) : null;
}

/** « Grande bouteille » : valeur au-dessus du seuil ; si valeur inconnue, vin de prestige */
export function isBigBottle(wine: Wine, bottle: Bottle, valuations: Valuation[], fridge: FridgeConfig): boolean {
  const value = bottleValue(bottle, valuations);
  if (value != null) return value >= fridge.big_bottle_threshold;
  return Boolean((profileFor(wine) as Profile).prestige);
}

/* ============================================================================
 * Affichage
 * ========================================================================== */

export const COLOR_META: Record<WineColor, { label: string; swatch: string; text: string }> = {
  rouge: { label: 'Rouge', swatch: 'bg-[#7B1E2B]', text: 'text-white' },
  blanc: { label: 'Blanc', swatch: 'bg-[#EAD98B]', text: 'text-[#3E2C23]' },
  rosé: { label: 'Rosé', swatch: 'bg-[#F2A7A0]', text: 'text-[#3E2C23]' },
  effervescent: { label: 'Effervescent', swatch: 'bg-[#F3E7B3]', text: 'text-[#3E2C23]' },
  liquoreux: { label: 'Liquoreux', swatch: 'bg-[#D9A441]', text: 'text-[#3E2C23]' },
  autre: { label: 'Autre', swatch: 'bg-[#B8A99C]', text: 'text-white' },
};

export const formatEuro = (n: number | null | undefined) =>
  n == null ? 'non estimé' : `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;

export const formatTemp = (w: Wine) =>
  w.serve_temp_min == null && w.serve_temp_max == null
    ? 'non renseignée'
    : w.serve_temp_min != null && w.serve_temp_max != null && w.serve_temp_min !== w.serve_temp_max
    ? `${w.serve_temp_min}–${w.serve_temp_max} °C`
    : `${w.serve_temp_min ?? w.serve_temp_max} °C`;

export const formatDecant = (w: Wine) =>
  w.decant_minutes == null ? 'non renseigné' : w.decant_minutes === 0 ? 'Pas de carafage' : `Carafer ${w.decant_minutes} min`;

export const formatLocation = (b: Bottle) =>
  b.shelf != null && b.slot != null ? `Étage ${b.shelf}, place ${b.slot}` : 'Hors frigo';

export const wineTitle = (w: Wine) => `${w.name}${w.vintage ? ` ${w.vintage}` : ''}`;

export const formatRange = (a?: number | null, b?: number | null) =>
  a == null && b == null ? '—' : a != null && b != null ? (a === b ? `${a}` : `${a} – ${b}`) : `${a ?? '?'} – ${b ?? '?'}`;
