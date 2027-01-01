import React, { useEffect, useState } from 'react';
import { Loader2, Thermometer, Wine as WineIcon } from 'lucide-react';
import { WINE_COLORS, type Wine, type WineColor } from '../../types/wine';
import { formatTemp, maturityOf } from '../../lib/wineRules';
import { ColorDot, MaturityBadge } from './ui';

type GuestWine = Omit<Wine, 'id' | 'estimated_fields' | 'notes'> & { count: number };

/** Lit le jeton d'une adresse …/#carte=<jeton> */
export function readGuestToken(hash: string): string | null {
  const m = /^#carte=([0-9a-f-]{36})$/i.exec(hash.trim());
  return m ? m[1] : null;
}

const SECTION_TITLES: Record<WineColor, string> = {
  effervescent: 'Bulles',
  blanc: 'Vins blancs',
  rosé: 'Vins rosés',
  rouge: 'Vins rouges',
  liquoreux: 'Vins liquoreux',
  autre: 'Autres',
};
const SECTION_ORDER: WineColor[] = ['effervescent', 'blanc', 'rosé', 'rouge', 'liquoreux', 'autre'];

/**
 * Carte des vins en lecture seule pour les invités.
 * Affichée à la place de l'app : aucune donnée Supabase n'est chargée dans ce navigateur,
 * seule la fonction serveur /api/carte répond, sans prix ni valeur.
 */
export const GuestWineList: React.FC<{ token: string }> = ({ token }) => {
  const [wines, setWines] = useState<GuestWine[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Carte des vins';
    fetch(`/api/carte?t=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Carte indisponible.');
        setWines(body.wines || []);
      })
      .catch((e) => setError(e.message || 'Carte indisponible.'));
  }, [token]);

  const year = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-[#FBF6EE] text-[#3E2C23]">
      <div className="max-w-xl mx-auto px-4 py-8">
        <header className="text-center mb-6">
          <WineIcon className="w-8 h-8 mx-auto text-[#7B1E2B]" />
          <h1 className="mt-2 text-3xl font-serif font-bold">Carte des vins</h1>
          <p className="text-xs text-[#7E6F65] mt-1">Ce soir, à choisir parmi…</p>
        </header>

        {error ? (
          <p className="text-center text-sm text-[#7E6F65] bg-[#FFFDF9] border border-[#E8DDD2] rounded-2xl p-4">{error}</p>
        ) : !wines ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-[#C65D3B]" />
          </div>
        ) : wines.length === 0 ? (
          <p className="text-center text-sm text-[#7E6F65]">La cave est vide pour le moment.</p>
        ) : (
          <div className="space-y-6">
            {SECTION_ORDER.filter((c) => WINE_COLORS.includes(c) && wines.some((w) => w.color === c)).map((color) => (
              <section key={color}>
                <h2 className="flex items-center gap-2 font-serif text-xl font-bold border-b border-[#E8DDD2] pb-1 mb-2">
                  <ColorDot color={color} />
                  {SECTION_TITLES[color]}
                </h2>
                <ul className="divide-y divide-[#E8DDD2]/60">
                  {wines
                    .filter((w) => w.color === color)
                    .sort((a, b) => (a.region || '').localeCompare(b.region || '', 'fr') || a.name.localeCompare(b.name, 'fr'))
                    .map((w, i) => {
                      const m = maturityOf({ ...w, id: '', estimated_fields: [] } as Wine, year);
                      return (
                        <li key={i} className="py-2.5 flex gap-3">
                          {w.photo_url && <img src={w.photo_url} alt="" className="w-10 h-14 object-cover rounded-md border border-[#E8DDD2] shrink-0" />}
                          <div className="flex-1 min-w-0">
                            <p className="font-serif font-bold leading-tight">
                              {w.name} {w.vintage && <span className="font-normal text-[#7E6F65]">{w.vintage}</span>}
                            </p>
                            <p className="text-xs text-[#7E6F65]">{[w.producer, w.appellation, w.region, w.country].filter(Boolean).join(' · ')}</p>
                            {w.grapes && <p className="text-xs text-[#7E6F65] italic">{w.grapes}</p>}
                            <div className="mt-1 flex items-center gap-2 flex-wrap">
                              {m !== 'inconnue' && <MaturityBadge maturity={m} small />}
                              {(w.serve_temp_min != null || w.serve_temp_max != null) && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] text-[#7E6F65]">
                                  <Thermometer className="w-3 h-3" />
                                  {formatTemp({ ...w, id: '', estimated_fields: [] } as Wine)}
                                </span>
                              )}
                              {w.count > 1 && <span className="text-[10px] text-[#7E6F65]">{w.count} bouteilles</span>}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                </ul>
              </section>
            ))}
            <p className="text-center text-[10px] text-[#B8A99C] pt-4">À Deux en Cuisine · carte en lecture seule</p>
          </div>
        )}
      </div>
    </div>
  );
};
