// Fonction Vercel : carte des vins en lecture seule pour les invités.
//   GET /api/carte?t=<jeton>  →  { wines: [...] }
// Le jeton est un identifiant aléatoire (non devinable) créé dans l'app, révocable à tout moment.
// Les prix d'achat, lieux d'achat, occasions et valeurs estimées ne sont JAMAIS lus ni renvoyés :
// on ne demande à Supabase que les colonnes utiles à la carte.

export const config = { runtime: 'edge' };

declare const process: { env: Record<string, string | undefined> };

// Mêmes identifiants publics que l'app (clé « anon », déjà présente dans le code du site)
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://pugqzblogoruswyiwdei.supabase.co').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_ZksfBQ39vlcyGiWDKUl6YA_Rsskucfe';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Colonnes autorisées (aucune donnée financière)
const WINE_COLUMNS = [
  'id', 'name', 'producer', 'vintage', 'appellation', 'region', 'country', 'color', 'grapes', 'format', 'photo_url',
  'drink_from', 'drink_until', 'peak_from', 'peak_until', 'serve_temp_min', 'serve_temp_max', 'decant_minutes',
].join(',');

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

async function rest(path: string): Promise<any[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${SUPABASE_KEY}` },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'GET') return json({ error: 'Méthode non autorisée' }, 405);
  const token = new URL(request.url).searchParams.get('t') || '';
  if (!UUID.test(token)) return json({ error: 'Lien invalide' }, 404);

  try {
    const links = await rest(`wine_guest_links?id=eq.${token}&revoked_at=is.null&select=id`);
    if (!links.length) return json({ error: 'Ce lien n’existe pas ou a été désactivé.' }, 404);

    // Bouteilles disponibles (ni ouvertes ni réservées) : seulement le vin concerné
    const bottles = await rest('wine_bottles?status=eq.en_cave&select=wine_id');
    const counts = new Map<string, number>();
    for (const b of bottles) counts.set(b.wine_id, (counts.get(b.wine_id) || 0) + 1);
    if (counts.size === 0) return json({ wines: [] });

    const ids = Array.from(counts.keys()).filter((id) => UUID.test(id));
    const wines = await rest(`wines?id=in.(${ids.join(',')})&select=${WINE_COLUMNS}`);
    return json({
      wines: wines.map((w) => {
        const { id, ...rest } = w;
        return { ...rest, count: counts.get(id) || 0 };
      }),
    });
  } catch {
    return json({ error: 'Carte indisponible pour le moment.' }, 503);
  }
}
