import type { Bottle, FridgeConfig, Maturity, Tasting, Valuation, Wine } from '../types/wine';
import { COLOR_META, MATURITY_META, MATURITY_ORDER, isBigBottle, latestValuation, maturityOf } from './wineRules';

/* ============================================================================
 * Valeur de la cave — jamais inventée : seules les valeurs saisies comptent
 * ========================================================================== */

export interface BottleGain {
  bottle: Bottle;
  wine: Wine;
  purchase: number;
  value: number;
  gain: number; // valeur estimée − prix d'achat
}

export interface CellarValue {
  /** somme des valeurs connues (dernière estimation, sinon prix d'achat) */
  total: number;
  /** bouteilles dont la valeur est connue */
  known: number;
  /** bouteilles « non estimé » (ni estimation ni prix d'achat) */
  unknown: number;
  /** total des prix d'achat connus */
  purchaseTotal: number;
  /** plus-value globale sur les bouteilles qui ont À LA FOIS un prix d'achat et une estimation */
  gainTotal: number;
  gains: BottleGain[];
}

export function cellarValue(active: Bottle[], wines: Wine[], valuations: Valuation[]): CellarValue {
  const wineById = new Map(wines.map((w) => [w.id, w]));
  let total = 0;
  let known = 0;
  let purchaseTotal = 0;
  const gains: BottleGain[] = [];
  for (const b of active) {
    const wine = wineById.get(b.wine_id);
    if (!wine) continue;
    const est = latestValuation(b.wine_id, valuations);
    const purchase = b.purchase_price != null ? Number(b.purchase_price) : null;
    if (purchase != null) purchaseTotal += purchase;
    const value = est ? Number(est.amount) : purchase;
    if (value != null) {
      total += value;
      known++;
    }
    if (est && purchase != null) gains.push({ bottle: b, wine, purchase, value: Number(est.amount), gain: Number(est.amount) - purchase });
  }
  gains.sort((a, b) => b.gain - a.gain);
  return {
    total,
    known,
    unknown: active.length - known,
    purchaseTotal,
    gainTotal: gains.reduce((s, g) => s + g.gain, 0),
    gains,
  };
}

/* ============================================================================
 * Répartitions
 * ========================================================================== */

export interface Share {
  key: string;
  label: string;
  count: number;
  swatch?: string; // classe de couleur (couleur du vin ou de la maturité)
}

const countBy = (items: string[]): Map<string, number> => {
  const m = new Map<string, number>();
  for (const k of items) m.set(k, (m.get(k) || 0) + 1);
  return m;
};

export function distributions(active: Bottle[], wines: Wine[], year = new Date().getFullYear()) {
  const wineById = new Map(wines.map((w) => [w.id, w]));
  const list = active.map((b) => wineById.get(b.wine_id)).filter((w): w is Wine => !!w);

  const byRegion = Array.from(countBy(list.map((w) => w.region || 'Non renseignée')))
    .map(([k, n]) => ({ key: k, label: k, count: n }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));

  const byColor = Array.from(countBy(list.map((w) => w.color)))
    .map(([k, n]) => ({ key: k, label: COLOR_META[k as Wine['color']].label, count: n, swatch: COLOR_META[k as Wine['color']].swatch }))
    .sort((a, b) => b.count - a.count);

  const byVintage = Array.from(countBy(list.map((w) => (w.vintage ? String(w.vintage) : 'Non millésimé'))))
    .map(([k, n]) => ({ key: k, label: k, count: n }))
    .sort((a, b) => (a.key === 'Non millésimé' ? 1 : b.key === 'Non millésimé' ? -1 : Number(a.key) - Number(b.key)));

  const matCounts = countBy(list.map((w) => maturityOf(w, year)));
  const byMaturity = MATURITY_ORDER.filter((m) => matCounts.has(m)).map((m) => ({
    key: m,
    label: MATURITY_META[m].label,
    count: matCounts.get(m) || 0,
    swatch: MATURITY_META[m].dot,
  }));

  return { byRegion, byColor, byVintage, byMaturity };
}

/* ============================================================================
 * Matrice valeur × urgence
 * ========================================================================== */

export type UrgencyBand = 'vite' | 'maintenant' | 'attendre';
export type ValueBand = 'grande' | 'courante' | 'inconnue';

export const URGENCY_LABELS: Record<UrgencyBand, string> = {
  vite: 'À boire vite',
  maintenant: 'Prête',
  attendre: 'À garder',
};

export const VALUE_LABELS: Record<ValueBand, string> = {
  grande: 'Grande bouteille',
  courante: 'Courante',
  inconnue: 'Non estimée',
};

const urgencyOf = (m: Maturity): UrgencyBand => (m === 'boire_vite' || m === 'passe' ? 'vite' : m === 'apogee' || m === 'pret' ? 'maintenant' : 'attendre');

export function valueUrgencyMatrix(active: Bottle[], wines: Wine[], valuations: Valuation[], fridge: FridgeConfig, year = new Date().getFullYear()) {
  const wineById = new Map(wines.map((w) => [w.id, w]));
  const cells = new Map<string, Bottle[]>();
  for (const b of active) {
    const w = wineById.get(b.wine_id);
    if (!w) continue;
    const est = latestValuation(b.wine_id, valuations);
    const hasValue = est != null || b.purchase_price != null;
    const vb: ValueBand = !hasValue ? 'inconnue' : isBigBottle(w, b, valuations, fridge) ? 'grande' : 'courante';
    const key = `${urgencyOf(maturityOf(w, year))}|${vb}`;
    cells.set(key, [...(cells.get(key) || []), b]);
  }
  return cells;
}

/** Conseil affiché dans chaque case de la matrice */
export const MATRIX_ADVICE: Record<string, string> = {
  'vite|grande': 'À ouvrir en priorité pour une belle occasion',
  'vite|courante': 'À boire ces prochaines semaines',
  'vite|inconnue': 'À boire ces prochaines semaines',
  'maintenant|grande': 'Pour les grandes occasions',
  'maintenant|courante': 'Pour tous les jours',
  'maintenant|inconnue': 'Prête à boire',
  'attendre|grande': 'Votre garde : patience',
  'attendre|courante': 'À laisser vieillir un peu',
  'attendre|inconnue': 'À laisser vieillir',
};

/* ============================================================================
 * Alertes dans l'app
 * ========================================================================== */

export interface WineAlert {
  id: string;
  tone: 'urgent' | 'info' | 'warning';
  title: string;
  detail?: string;
  bottles?: Bottle[];
  action?: 'noter' | 'reservees' | 'reglages' | 'liste';
}

export function wineAlerts(
  state: { wines: Wine[]; bottles: Bottle[]; tastings: Tasting[]; fridge: FridgeConfig },
  freeCount: number,
  now = new Date()
): WineAlert[] {
  const year = now.getFullYear();
  const wineById = new Map(state.wines.map((w) => [w.id, w]));
  const active = state.bottles.filter((b) => b.status !== 'ouverte');
  const names = (bs: Bottle[]) =>
    Array.from(new Set(bs.map((b) => wineById.get(b.wine_id)?.name).filter(Boolean))).slice(0, 3).join(', ') + (new Set(bs.map((b) => b.wine_id)).size > 3 ? '…' : '');
  const alerts: WineAlert[] = [];

  const passed = active.filter((b) => maturityOf(wineById.get(b.wine_id), year) === 'passe');
  const lastYear = active.filter((b) => maturityOf(wineById.get(b.wine_id), year) === 'boire_vite');
  if (passed.length) alerts.push({ id: 'passe', tone: 'urgent', title: `${passed.length} bouteille${passed.length > 1 ? 's ont' : ' a'} dépassé sa fenêtre idéale`, detail: names(passed), bottles: passed, action: 'liste' });
  if (lastYear.length) alerts.push({ id: 'vite', tone: 'urgent', title: `${lastYear.length} bouteille${lastYear.length > 1 ? 's' : ''} à boire cette année`, detail: names(lastYear), bottles: lastYear, action: 'liste' });

  const opening = active.filter((b) => {
    const w = wineById.get(b.wine_id);
    const m = maturityOf(w, year);
    return w && m !== 'boire_vite' && m !== 'passe' && (w.drink_from === year || w.peak_from === year);
  });
  if (opening.length) alerts.push({ id: 'ouverture', tone: 'info', title: `${opening.length} bouteille${opening.length > 1 ? 's entrent' : ' entre'} dans leur fenêtre ou leur apogée cette année`, detail: names(opening), bottles: opening, action: 'liste' });

  const reserved = active.filter((b) => b.status === 'reservee');
  if (reserved.length) alerts.push({ id: 'reservees', tone: 'info', title: `${reserved.length} bouteille${reserved.length > 1 ? 's réservées' : ' réservée'}`, detail: reserved.map((b) => `${wineById.get(b.wine_id)?.name ?? '?'}${b.occasion ? ` (${b.occasion})` : ''}`).slice(0, 3).join(', '), bottles: reserved, action: 'reservees' });

  const twoWeeksAgo = now.getTime() - 14 * 86400000;
  const rated = new Set(state.tastings.map((t) => t.bottle_id).filter(Boolean));
  const unrated = state.bottles.filter((b) => b.status === 'ouverte' && b.opened_at && new Date(b.opened_at).getTime() >= twoWeeksAgo && !rated.has(b.id));
  if (unrated.length) alerts.push({ id: 'noter', tone: 'info', title: `${unrated.length} bouteille${unrated.length > 1 ? 's ouvertes' : ' ouverte'} à noter`, detail: names(unrated), bottles: unrated, action: 'noter' });

  const total = state.fridge.shelves.reduce((a, b) => a + b, 0);
  if (total > 0 && freeCount === 0) alerts.push({ id: 'plein', tone: 'warning', title: 'Le frigo est plein', detail: 'Les nouvelles bouteilles iront « hors frigo ».', action: 'reglages' });
  else if (total > 0 && freeCount <= 2) alerts.push({ id: 'presque-plein', tone: 'warning', title: `Plus que ${freeCount} place${freeCount > 1 ? 's' : ''} libre${freeCount > 1 ? 's' : ''} dans le frigo` });

  const noDates = active.filter((b) => maturityOf(wineById.get(b.wine_id), year) === 'inconnue');
  if (noDates.length) alerts.push({ id: 'dates', tone: 'info', title: `${noDates.length} bouteille${noDates.length > 1 ? 's' : ''} sans dates de dégustation`, detail: 'Ouvrez la fiche et touchez « Estimer les champs vides ».', bottles: noDates, action: 'liste' });

  return alerts;
}

/** Nombre affiché en pastille sur l'onglet (bouteilles à boire vite ou passées) */
export function urgentCount(wines: Wine[], bottles: Bottle[], year = new Date().getFullYear()): number {
  const wineById = new Map(wines.map((w) => [w.id, w]));
  return bottles.filter((b) => {
    if (b.status === 'ouverte') return false;
    const m = maturityOf(wineById.get(b.wine_id), year);
    return m === 'boire_vite' || m === 'passe';
  }).length;
}
