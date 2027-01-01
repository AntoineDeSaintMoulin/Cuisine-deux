import type { Bottle, FridgeConfig, Maturity, Tasting, Valuation, Wine, WineColor } from '../types/wine';
import type { Recipe } from '../types';
import { bottleValue, formatDecant, formatLocation, formatTemp, isBigBottle, maturityOf, normalize, profileFor, type Body } from './wineRules';

/* ============================================================================
 * « Qu'est-ce que j'ouvre ce soir ? » — moteur de règles (sans IA)
 * Ne propose QUE des bouteilles en stock et non réservées.
 * ========================================================================== */

export type TonightContext = 'semaine' | 'diner' | 'occasion';

export const CONTEXT_LABELS: Record<TonightContext, string> = {
  semaine: 'Soir de semaine',
  diner: 'Dîner',
  occasion: 'Grande occasion',
};

interface DishRule {
  id: string;
  label: string; // « viande rouge », affiché dans l'explication
  keys: string[];
  /** préférences : couleur + corps → points d'accord (0 à 40) */
  wants: { color: WineColor; body?: Body[]; points: number }[];
}

const DISH_RULES: DishRule[] = [
  { id: 'dessert', label: 'dessert', keys: ['dessert', 'gateau', 'tarte aux', 'chocolat', 'fraise', 'framboise', 'creme brulee', 'mousse au', 'fondant', 'crumble', 'tiramisu', 'clafoutis', 'sucre'],
    wants: [{ color: 'liquoreux', points: 40 }, { color: 'effervescent', points: 28 }, { color: 'blanc', points: 10 }] },
  { id: 'gibier', label: 'gibier ou plat mijoté', keys: ['gibier', 'chevreuil', 'sanglier', 'civet', 'daube', 'bourguignon', 'pot-au-feu', 'joue', 'confit', 'cassoulet', 'lievre'],
    wants: [{ color: 'rouge', body: ['corse'], points: 40 }, { color: 'rouge', body: ['moyen'], points: 30 }, { color: 'rouge', body: ['leger'], points: 12 }] },
  { id: 'viande_rouge', label: 'viande rouge', keys: ['boeuf', 'bœuf', 'entrecote', 'cote de', 'steak', 'bavette', 'onglet', 'agneau', 'gigot', 'canard', 'magret', 'rosbif', 'burger', 'hamburger', 'carpaccio', 'tartare', 'filet mignon de boeuf'],
    wants: [{ color: 'rouge', body: ['corse'], points: 40 }, { color: 'rouge', body: ['moyen'], points: 34 }, { color: 'rouge', body: ['leger'], points: 18 }] },
  { id: 'grillade', label: 'grillade / barbecue', keys: ['barbecue', 'bbq', 'grillade', 'brochette', 'merguez', 'saucisse', 'chipolata', 'plancha'],
    wants: [{ color: 'rouge', body: ['moyen', 'leger'], points: 36 }, { color: 'rosé', points: 32 }, { color: 'rouge', body: ['corse'], points: 24 }] },
  { id: 'fromage_fondu', label: 'fromage fondu (raclette, fondue…)', keys: ['raclette', 'fondue', 'tartiflette', 'reblochon', 'croziflette', 'mont d\'or'],
    wants: [{ color: 'blanc', body: ['leger', 'moyen'], points: 40 }, { color: 'blanc', body: ['corse'], points: 30 }, { color: 'rouge', body: ['leger'], points: 24 }] },
  { id: 'huitres', label: 'huîtres et coquillages', keys: ['huitre', 'huître', 'moule', 'coquillage', 'bulot', 'palourde', 'plateau de fruits de mer'],
    wants: [{ color: 'blanc', body: ['leger', 'moyen'], points: 40 }, { color: 'effervescent', points: 34 }, { color: 'blanc', body: ['corse'], points: 26 }] },
  { id: 'poisson', label: 'poisson ou fruits de mer', keys: ['poisson', 'saumon', 'cabillaud', 'dorade', 'daurade', 'bar ', 'loup', 'sole', 'thon', 'truite', 'lotte', 'colin', 'merlu', 'crevette', 'gambas', 'saint-jacques', 'st jacques', 'homard', 'langoustine', 'crabe', 'poulpe', 'calamar', 'seiche', 'sushi', 'maquereau', 'sardine', 'fruits de mer'],
    wants: [{ color: 'blanc', body: ['moyen', 'corse'], points: 40 }, { color: 'blanc', body: ['leger'], points: 34 }, { color: 'rosé', points: 24 }, { color: 'effervescent', points: 24 }, { color: 'rouge', body: ['leger'], points: 10 }] },
  { id: 'epice', label: 'plat épicé ou asiatique', keys: ['curry', 'epice', 'épicé', 'thai', 'thaï', 'indien', 'tajine', 'couscous', 'chili', 'asiatique', 'wok', 'nem', 'pad thai', 'massala', 'tandoori', 'coco', 'gingembre', 'mexicain', 'tacos'],
    wants: [{ color: 'blanc', body: ['leger'], points: 32 }, { color: 'rosé', points: 34 }, { color: 'rouge', body: ['leger'], points: 22 }, { color: 'blanc', body: ['moyen'], points: 24 }] },
  { id: 'italien', label: 'pâtes, pizza ou tomate', keys: ['pates', 'pâtes', 'pizza', 'lasagne', 'bolognaise', 'spaghetti', 'penne', 'tagliatelle', 'risotto', 'gnocchi', 'tomate', 'ratatouille', 'parmigiana', 'ravioli'],
    wants: [{ color: 'rouge', body: ['leger', 'moyen'], points: 36 }, { color: 'rosé', points: 26 }, { color: 'blanc', body: ['moyen'], points: 22 }, { color: 'rouge', body: ['corse'], points: 20 }] },
  { id: 'volaille', label: 'volaille, porc ou veau', keys: ['poulet', 'volaille', 'dinde', 'pintade', 'chapon', 'caille', 'porc', 'filet mignon', 'roti', 'rôti', 'veau', 'blanquette', 'escalope', 'jambon', 'lapin', 'quiche', 'tourte'],
    wants: [{ color: 'rouge', body: ['leger', 'moyen'], points: 34 }, { color: 'blanc', body: ['moyen', 'corse'], points: 36 }, { color: 'blanc', body: ['leger'], points: 24 }, { color: 'rosé', points: 20 }] },
  { id: 'fromage', label: 'fromages', keys: ['fromage', 'camembert', 'comte', 'comté', 'brie', 'roquefort', 'chevre', 'chèvre', 'plateau de fromage'],
    wants: [{ color: 'rouge', body: ['moyen'], points: 32 }, { color: 'blanc', body: ['moyen', 'corse'], points: 34 }, { color: 'liquoreux', points: 30 }] },
  { id: 'leger', label: 'plat léger ou végétarien', keys: ['salade', 'legume', 'légume', 'vegetarien', 'végétarien', 'soupe', 'veloute', 'velouté', 'gaspacho', 'omelette', 'oeuf', 'œuf', 'asperge', 'courgette', 'champignon', 'poke', 'bowl', 'buddha'],
    wants: [{ color: 'blanc', body: ['leger', 'moyen'], points: 34 }, { color: 'rosé', points: 32 }, { color: 'rouge', body: ['leger'], points: 22 }] },
  { id: 'apero', label: 'apéritif', keys: ['apero', 'apéro', 'aperitif', 'apéritif', 'tapas', 'charcuterie', 'planche', 'toast', 'blinis'],
    wants: [{ color: 'effervescent', points: 38 }, { color: 'blanc', body: ['leger'], points: 32 }, { color: 'rosé', points: 32 }, { color: 'rouge', body: ['leger'], points: 24 }] },
];

const MATURITY_POINTS: Record<Maturity, number> = {
  boire_vite: 26,
  apogee: 22,
  pret: 14,
  inconnue: 6,
  passe: -6,
  a_garder: -40,
};

export interface TonightInput {
  dish: string;
  context: TonightContext;
  guests: number;
  /** heure du repas, 'HH:MM' */
  mealTime: string;
}

export interface TonightSuggestion {
  bottle: Bottle;
  wine: Wine;
  score: number;
  explanation: string[];
  location: string;
  temperature: string;
  decant: string;
  takeOut: string; // ex. « Sortir à 19 h 00 »
  bottlesNeeded: number;
}

export interface TonightResult {
  suggestions: TonightSuggestion[];
  /** message quand rien ne convient */
  nothing?: string;
  dishLabel?: string;
}

export function detectDish(dish: string): DishRule | undefined {
  const hay = ` ${normalize(dish)} `;
  return DISH_RULES.find((r) => r.keys.some((k) => hay.includes(normalize(k))));
}

/** Blanc doux / moelleux repéré dans le nom, l'appellation ou les notes */
const isSweetWhite = (wine: Wine) =>
  wine.color === 'blanc' && /\b(doux|moelleux|tendresse|vendanges tardives|sweet|demi-sec)\b/.test(normalize([wine.name, wine.appellation, wine.notes].join(' ')));

export function pairingScore(rule: DishRule | undefined, wine: Wine): number {
  if (!rule) return 18; // plat inconnu : accord neutre
  const body = profileFor(wine).body;
  let best = 0;
  if (isSweetWhite(wine)) {
    if (rule.id === 'dessert') best = 32;
    if (rule.id === 'epice' || rule.id === 'apero' || rule.id === 'fromage') best = 30;
    return best; // un moelleux ne va ni avec les huîtres ni avec le poisson
  }
  for (const w of rule.wants) {
    if (w.color === wine.color && (!w.body || w.body.includes(body))) best = Math.max(best, w.points);
  }
  return best;
}

const pad = (n: number) => String(n).padStart(2, '0');

function shiftTime(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (((h || 20) * 60 + (m || 0) - minutes) % 1440 + 1440) % 1440;
  return `${Math.floor(total / 60)} h ${pad(total % 60)}`;
}

/** Quand sortir la bouteille du frigo à vin (réglé vers 12 °C) */
function takeOutAdvice(wine: Wine, mealTime: string): string {
  const target = wine.serve_temp_max ?? wine.serve_temp_min ?? 14;
  const decant = wine.decant_minutes ?? 0;
  if (target >= 15) {
    const lead = Math.max(60, decant);
    return decant > 0
      ? `Sortir et ouvrir à ${shiftTime(mealTime, lead)}, puis carafer`
      : `Sortir à ${shiftTime(mealTime, lead)}`;
  }
  if (target >= 12) return `Sortir à ${shiftTime(mealTime, 15)}`;
  // vins à servir frais : un passage au réfrigérateur
  const fridgeLead = target <= 8 ? 60 : 30;
  return `Mettre au réfrigérateur à ${shiftTime(mealTime, fridgeLead)}`;
}

const MATURITY_PHRASE: Record<Maturity, string> = {
  boire_vite: 'C\'est sa dernière année idéale : le bon moment pour l\'ouvrir.',
  apogee: 'Il est à son apogée.',
  pret: 'Il est prêt à boire.',
  inconnue: 'Ses dates de dégustation ne sont pas renseignées.',
  passe: 'Il a dépassé sa fenêtre idéale : à ouvrir sans tarder.',
  a_garder: 'Il est encore jeune.',
};

export function suggestTonight(
  input: TonightInput,
  data: { wines: Wine[]; bottles: Bottle[]; valuations: Valuation[]; fridge: FridgeConfig; tastings?: Tasting[] },
  year = new Date().getFullYear()
): TonightResult {
  const rule = detectDish(input.dish);
  const wineById = new Map(data.wines.map((w) => [w.id, w]));

  // Uniquement les bouteilles réellement en stock et non réservées
  const available = data.bottles.filter((b) => b.status === 'en_cave' && wineById.has(b.wine_id));
  if (available.length === 0) {
    const reserved = data.bottles.filter((b) => b.status === 'reservee').length;
    return {
      suggestions: [],
      dishLabel: rule?.label,
      nothing: reserved > 0 ? 'Toutes les bouteilles restantes sont réservées.' : 'Le frigo est vide : aucune bouteille à proposer.',
    };
  }

  // Une seule bouteille par vin (on préfère celle qui est dans le frigo)
  const byWine = new Map<string, Bottle>();
  for (const b of available) {
    const cur = byWine.get(b.wine_id);
    if (!cur || (cur.slot == null && b.slot != null)) byWine.set(b.wine_id, b);
  }

  const bottlesNeeded = Math.max(1, Math.ceil(((Math.max(1, input.guests) + 0) * 2.5) / 6)); // ~2,5 verres par personne, 6 verres par bouteille
  let excludedBig = 0;
  let excludedYoung = 0;
  const scored: TonightSuggestion[] = [];

  for (const bottle of byWine.values()) {
    const wine = wineById.get(bottle.wine_id)!;
    const maturity = maturityOf(wine, year);
    const big = isBigBottle(wine, bottle, data.valuations, data.fridge);
    const value = bottleValue(bottle, data.valuations);

    if (maturity === 'a_garder') {
      excludedYoung++;
      continue;
    }
    // Pas de grande bouteille un soir de semaine, sauf si elle doit être bue vite
    if (input.context === 'semaine' && big && maturity !== 'boire_vite' && maturity !== 'passe') {
      excludedBig++;
      continue;
    }

    const pairing = pairingScore(rule, wine);
    let score = pairing + MATURITY_POINTS[maturity];
    const why: string[] = [];

    if (rule) {
      if (pairing >= 34) why.push(`Très bel accord avec ${rule.label}.`);
      else if (pairing >= 22) why.push(`Accord correct avec ${rule.label}.`);
      else if (pairing > 0) why.push(`Accord possible avec ${rule.label}, sans être idéal.`);
    } else {
      why.push('Plat non reconnu : choix fondé surtout sur la maturité.');
    }
    why.push(MATURITY_PHRASE[maturity]);

    if (input.context === 'occasion') {
      if (big) {
        score += 18;
        why.push('Une belle bouteille pour une grande occasion.');
      }
    } else if (input.context === 'semaine') {
      if (big) why.push('Bouteille de valeur, mais à boire vite : autant en profiter.');
      else score += 6;
    } else if (big) {
      score += 4;
    }
    if (value == null) score -= 1; // à égalité, on préfère une bouteille dont on connaît la valeur

    // Vos notes de dégustation affinent le choix
    const taste = tasteBonus(wine, data.tastings || [], wineById);
    if (taste.bonus !== 0) {
      score += taste.bonus;
      if (taste.reason) why.push(taste.reason);
    }

    if (input.guests > 0 && bottlesNeeded > 1) {
      const count = available.filter((b) => b.wine_id === wine.id).length;
      if (count >= bottlesNeeded) {
        score += 4;
        why.push(`Vous en avez ${count} : assez pour ${input.guests} personnes.`);
      }
    }

    scored.push({
      bottle,
      wine,
      score,
      explanation: why,
      location: formatLocation(bottle),
      temperature: formatTemp(wine),
      decant: formatDecant(wine),
      takeOut: takeOutAdvice(wine, input.mealTime || '20:00'),
      bottlesNeeded,
    });
  }

  // Seuil : en dessous, l'accord ne convient pas vraiment
  const MIN_SCORE = 30;
  const good = scored.filter((s) => s.score >= MIN_SCORE && (!rule || pairingScore(rule, s.wine) >= 18)).sort((a, b) => b.score - a.score);

  // Contrôle final : chaque identifiant proposé doit être une bouteille en stock, non réservée
  const validIds = new Set(available.map((b) => b.id));
  const suggestions = good.filter((s) => validIds.has(s.bottle.id)).slice(0, 3);

  if (suggestions.length === 0) {
    const reasons: string[] = [];
    if (rule) reasons.push(`Aucune bouteille disponible ne s'accorde bien avec ${rule.label}.`);
    else reasons.push('Aucune bouteille disponible ne convient vraiment.');
    if (excludedBig) reasons.push(`${excludedBig} grande(s) bouteille(s) écartée(s) car c'est un soir de semaine.`);
    if (excludedYoung) reasons.push(`${excludedYoung} vin(s) encore trop jeune(s), à garder.`);
    return { suggestions: [], dishLabel: rule?.label, nothing: reasons.join(' ') };
  }

  return { suggestions, dishLabel: rule?.label };
}

/* ============================================================================
 * Préférences tirées du journal de dégustation
 * ========================================================================== */

const tastingAvg = (t: Tasting): number | null => {
  const notes = [t.rating_1, t.rating_2].filter((n): n is number => n != null).map(Number);
  return notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null;
};

const fmtNote = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Bonus (−10 à +10) selon vos notes sur ce vin, sinon sur des vins du même style (couleur + région) */
export function tasteBonus(wine: Wine, tastings: Tasting[], wineById: Map<string, Wine>): { bonus: number; reason?: string } {
  const own = tastings.filter((t) => t.wine_id === wine.id).map(tastingAvg).filter((n): n is number => n != null);
  if (own.length) {
    const avg = own.reduce((a, b) => a + b, 0) / own.length;
    const bonus = Math.max(-10, Math.min(10, Math.round((avg - 3) * 5)));
    return {
      bonus,
      reason: avg >= 3.5 ? `Vous l'aviez noté ${fmtNote(avg)}/5.` : avg < 2.5 ? `Vous l'aviez noté seulement ${fmtNote(avg)}/5.` : undefined,
    };
  }
  if (!wine.region) return { bonus: 0 };
  const style = tastings
    .filter((t) => {
      const w = t.wine_id ? wineById.get(t.wine_id) : undefined;
      return w && w.id !== wine.id && w.color === wine.color && normalize(w.region) === normalize(wine.region);
    })
    .map(tastingAvg)
    .filter((n): n is number => n != null);
  if (!style.length) return { bonus: 0 };
  const avg = style.reduce((a, b) => a + b, 0) / style.length;
  const bonus = Math.max(-6, Math.min(6, Math.round((avg - 3) * 3)));
  const colorLabel = wine.color === 'rosé' ? 'rosés' : wine.color === 'blanc' ? 'blancs' : wine.color === 'rouge' ? 'rouges' : 'vins';
  return {
    bonus,
    reason: avg >= 3.5 ? `Vous aimez les ${colorLabel} de ${wine.region} (${fmtNote(avg)}/5 en moyenne).` : undefined,
  };
}

/* ============================================================================
 * Accord inversé : avec quoi boire cette bouteille ?
 * ========================================================================== */

export interface ReversePairing {
  /** familles de plats, du meilleur accord au moins bon */
  dishes: { label: string; strong: boolean }[];
  /** recettes de l'app qui s'accordent */
  recipes: { recipe: Recipe; label: string; strong: boolean }[];
}

export function pairingsForWine(wine: Wine, recipes: Recipe[]): ReversePairing {
  const dishes = DISH_RULES.map((rule) => ({ rule, score: pairingScore(rule, wine) }))
    .filter((d) => d.score >= 24)
    .sort((a, b) => b.score - a.score)
    .map((d) => ({ label: d.rule.label, strong: d.score >= 34 }));

  const recipeMatches = recipes
    .map((recipe) => {
      const text = `${recipe.name} ${(recipe.ingredients || []).map((i) => i.name).join(' ')} ${(recipe.tags || []).join(' ')}`;
      const rule = detectDish(text);
      return rule ? { recipe, label: rule.label, score: pairingScore(rule, wine) } : null;
    })
    .filter((r): r is { recipe: Recipe; label: string; score: number } => r != null && r.score >= 24)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((r) => ({ recipe: r.recipe, label: r.label, strong: r.score >= 34 }));

  return { dishes, recipes: recipeMatches };
}

/** Contexte déduit du jour : vendredi et samedi = dîner, sinon soir de semaine */
export function contextForDate(dateIso: string): TonightContext {
  const d = new Date(`${dateIso}T12:00:00`).getDay();
  return d === 5 || d === 6 ? 'diner' : 'semaine';
}
