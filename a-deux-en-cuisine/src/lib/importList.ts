import { Aisle } from '../types';
import { normalizeText } from './utils';

/** Un article lu dans un texte partagé (liste de courses Cookidoo…) */
export interface ParsedListItem {
  name: string;
  quantity: string;
  /** Titre de rayon sous lequel l'article était rangé dans le texte (« BOISSONS, LIQUIDES… ») */
  section: string;
}

// Unités reconnues après un nombre : « 300 g », « 2 c. à soupe », « 1 gousse »…
const UNITS = [
  'kg', 'grammes?', 'g', 'mg', 'litres?', 'l', 'dl', 'cl', 'ml',
  'c\\. à soupe', 'c\\. à café', 'c\\.à\\.s\\.?', 'c\\.à\\.c\\.?', 'cs', 'cc',
  'cuillères? à soupe', 'cuillères? à café',
  'pincées?', 'gousses?', 'tranches?', 'boîtes?', 'sachets?', 'bottes?', 'feuilles?',
  'brins?', 'branches?', 'tiges?', 'pots?', 'paquets?', 'briques?', 'bouteilles?',
  'canettes?', 'filets?', 'morceaux?', 'poignées?', 'verres?', 'tasses?', 'barquettes?', 'bouquets?',
];
const NUMBER = '\\d+\\s+[½¼¾⅓⅔]|\\d+(?:[.,]\\d+)?(?:\\s*\\/\\s*\\d+)?|[½¼¾⅓⅔]';
const QUANTITY_RE = new RegExp(
  `^((?:${NUMBER})(?:\\s*(?:-|–|à)\\s*(?:${NUMBER}))?)\\s*(?:(${UNITS.join('|')})(?![\\p{L}]))?\\s*(.*)$`,
  'iu'
);

/** Une ligne de titre : écrite tout en majuscules (« FRUITS ET LÉGUMES ») */
function isSectionTitle(line: string): boolean {
  return /\p{L}/u.test(line) && line === line.toLocaleUpperCase('fr') && line !== line.toLocaleLowerCase('fr');
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('fr') + text.slice(1);
}

/** Retire le « de » / « d' » entre la quantité et le nom : « 300 g de poulet » → « poulet » */
function stripLinkWord(name: string): string {
  return name.replace(/^(?:de\s+|d['’]\s*)/i, '');
}

/**
 * Découpe un texte partagé en articles, une ligne = un article.
 * Les titres en majuscules donnent le rayon des lignes qui suivent ;
 * les lignes vides, les puces et les liens sont ignorés.
 */
export function parseSharedList(text: string): ParsedListItem[] {
  const items: ParsedListItem[] = [];
  let section = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw
      .replace(/^[\s•·\-–*▢☐□✓✔◦▪●○]+/u, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!line || /https?:\/\/|www\.|cookidoo/i.test(line)) continue;
    if (isSectionTitle(line)) {
      section = line;
      continue;
    }

    const match = line.match(QUANTITY_RE);
    let quantity = '';
    let name = line;
    if (match && match[3]) {
      quantity = [match[1], match[2]].filter(Boolean).join(' ').replace(/\s+/g, ' ');
      name = stripLinkWord(match[3]);
    }
    name = name.trim();
    if (!name) continue;
    items.push({ name: capitalize(name), quantity, section });
  }
  return items;
}

// Mots-clés des titres de rayon → catégorie par défaut de l'app
// (viande avant fruits : « POISSONS ET FRUITS DE MER » doit aller avec la viande)
const SECTION_HINTS: { words: string[]; aisle: Aisle }[] = [
  { words: ['boisson', 'liquide', 'biere'], aisle: 'Boissons' },
  { words: ['viande', 'volaille', 'poisson', 'fruits de mer', 'charcuterie', 'boucherie'], aisle: 'Boucherie & poisson' },
  { words: ['fruit', 'legume', 'herbe'], aisle: 'Fruits & légumes' },
  { words: ['laitier', 'lait', 'oeuf', 'œuf', 'fromage', 'cremerie', 'frais'], aisle: 'Frais & crèmerie' },
  { words: ['surgele'], aisle: 'Surgelés' },
  { words: ['pain', 'boulangerie'], aisle: 'Boulangerie' },
  { words: ['sucre', 'patisserie', 'chocolat', 'confiserie'], aisle: 'Épicerie sucrée' },
  { words: ['epice', 'condiment', 'huile', 'vinaigre', 'sauce', 'conserve', 'pate', 'riz', 'feculent', 'legumineuse', 'bouillon', 'farine', 'noix', 'graine', 'cereale', 'epicerie'], aisle: 'Épicerie salée' },
  { words: ['hygiene', 'menage', 'entretien'], aisle: 'Hygiène & maison' },
];

/** Mots significatifs d'un nom, sans accents et au singulier (« Légumes » → « legume ») */
function keywords(text: string): string[] {
  return normalizeText(text)
    .split(/[^a-z0-9œ]+/)
    .filter((w) => w.length > 3)
    .map((w) => w.replace(/(s|x)$/, ''));
}

/**
 * Catégorie de l'app qui correspond au titre de rayon du texte, si l'une convient.
 * Marche avec les catégories par défaut comme avec celles renommées (« Viande », « Fromage »…).
 */
export function aisleForSection(section: string, aisles: readonly Aisle[]): Aisle | null {
  const key = normalizeText(section);
  if (!key) return null;
  const exact = aisles.find((a) => normalizeText(a) === key);
  if (exact) return exact;

  const sharesWord = (aisle: Aisle, words: string[]) => {
    const own = keywords(aisle);
    return words.some((w) => own.includes(w));
  };

  const hint = SECTION_HINTS.find((h) => h.words.some((w) => key.includes(normalizeText(w))));
  if (hint) {
    if (aisles.includes(hint.aisle)) return hint.aisle;
    // mots simples seulement : « fruits de mer » ne doit pas mener à la catégorie « Fruits »
    const hintWords = hint.words.filter((w) => !w.includes(' ')).flatMap(keywords);
    const similar = aisles.find((a) => sharesWord(a, hintWords));
    if (similar) return similar;
  }
  return aisles.find((a) => sharesWord(a, keywords(section))) ?? null;
}

// N'importe quel lien Cookidoo : la fonction serveur suit les redirections (liens courts de partage…)
const RECIPE_URL_RE = /https:\/\/(?:www\.)?cookidoo\.[a-z.]+\/[^\s]+/i;

/**
 * Lien de recette Cookidoo, quand le texte partagé n'est que ça (partage depuis la page d'une recette :
 * « Endives au jambon https://cookidoo.be/recipes/recipe/fr-BE/r… »), sinon null.
 */
export function findCookidooRecipeUrl(text: string): string | null {
  const url = text.match(RECIPE_URL_RE)?.[0];
  if (!url) return null;
  const otherLines = text.replace(url, '').split(/\r?\n/).filter((l) => l.trim());
  return otherLines.length <= 2 ? url : null;
}

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

/** Quantité texte → nombre + unité pour une recette (« 1 ½ c. à café » → 1.5, « c. à café ») */
export function splitQuantity(quantity: string): { quantity: number | null; unit: string | null } {
  const m = quantity.match(/^(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔])?\s*(.*)$/);
  const whole = m?.[1] ? parseFloat(m[1].replace(',', '.')) : 0;
  const fraction = m?.[2] ? FRACTIONS[m[2]] : 0;
  if (!m || (!m[1] && !m[2]) || /^[-–à/]/.test(m[3])) return { quantity: null, unit: quantity || null };
  return { quantity: Math.round((whole + fraction) * 100) / 100, unit: m[3].trim() || null };
}

const HASH_PREFIX = '#import=';

/** Texte transmis par le raccourci iPhone dans l'adresse (…/#import=<texte encodé>), ou null */
export function readImportFromHash(hash: string): string | null {
  if (!hash.startsWith(HASH_PREFIX)) return null;
  try {
    const text = decodeURIComponent(hash.slice(HASH_PREFIX.length).replace(/\+/g, ' '));
    return text.trim() ? text : null;
  } catch {
    return null;
  }
}
