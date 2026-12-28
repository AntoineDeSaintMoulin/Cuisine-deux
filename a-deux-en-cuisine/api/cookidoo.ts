// Fonction Vercel : lit une page de recette Cookidoo publique et renvoie son nom et ses ingrédients.
// Le navigateur ne peut pas lire cookidoo.* directement (CORS), d'où ce petit relais côté serveur.
//   GET /api/cookidoo?url=https://cookidoo.be/recipes/recipe/fr-BE/r12345
//   → { name, url, yield, ingredients: ["300 g poitrine de poulet", …] }

export const config = { runtime: 'edge' };

const COOKIDOO_HOST = /^(?:www\.)?cookidoo\.[a-z]{2,3}(?:\.[a-z]{2})?$/i;
const MAX_REDIRECTS = 3;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}

function isCookidooUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && COOKIDOO_HOST.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  frac12: '½', frac14: '¼', frac34: '¾', frac13: '⅓', frac23: '⅔', deg: '°',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z0-9]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

interface JsonLdRecipe {
  '@type'?: string | string[];
  name?: string;
  recipeYield?: string | string[];
  recipeIngredient?: string[];
}

/** Cherche l'objet schema.org « Recipe » dans les blocs JSON-LD de la page */
function findRecipe(html: string): JsonLdRecipe | null {
  const blocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, raw] of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      continue;
    }
    const queue: unknown[] = [data];
    while (queue.length) {
      const node = queue.shift();
      if (Array.isArray(node)) queue.push(...node);
      else if (node && typeof node === 'object') {
        const obj = node as JsonLdRecipe & { '@graph'?: unknown };
        const types = Array.isArray(obj['@type']) ? obj['@type'] : [obj['@type']];
        if (types.includes('Recipe')) return obj;
        if (obj['@graph']) queue.push(obj['@graph']);
      }
    }
  }
  return null;
}

export default async function handler(request: Request): Promise<Response> {
  const target = isCookidooUrl(new URL(request.url).searchParams.get('url') || '');
  if (!target) return json({ error: 'Lien Cookidoo invalide' }, 400);

  // On suit les redirections à la main pour ne jamais quitter cookidoo.*
  let url = target;
  let page: Response | null = null;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    page = await fetch(url, {
      redirect: 'manual',
      headers: {
        'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        'accept-language': 'fr-BE,fr;q=0.9',
      },
    });
    const location = page.status >= 300 && page.status < 400 ? page.headers.get('location') : null;
    if (!location) break;
    const next = isCookidooUrl(new URL(location, url).toString());
    if (!next) return json({ error: 'Redirection hors de Cookidoo' }, 502);
    url = next;
  }
  if (!page || !page.ok) return json({ error: `Cookidoo a répondu ${page?.status ?? '?'}` }, 502);

  const recipe = findRecipe(await page.text());
  if (!recipe?.recipeIngredient?.length) return json({ error: 'Ingrédients introuvables (recette privée ?)' }, 404);

  const recipeYield = Array.isArray(recipe.recipeYield) ? recipe.recipeYield[0] : recipe.recipeYield;
  return json({
    name: decodeEntities(recipe.name || '').trim(),
    url: url.toString(),
    yield: recipeYield ? decodeEntities(String(recipeYield)).trim() : null,
    ingredients: recipe.recipeIngredient.map((line) => decodeEntities(String(line)).replace(/\s+/g, ' ').trim()).filter(Boolean),
  });
}
