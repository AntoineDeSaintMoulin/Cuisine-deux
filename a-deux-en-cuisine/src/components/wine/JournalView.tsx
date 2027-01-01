import React, { useMemo } from 'react';
import { Star, Users, UtensilsCrossed } from 'lucide-react';
import type { Bottle } from '../../types/wine';
import type { WineStore } from '../../hooks/useWine';
import { wineTitle } from '../../lib/wineRules';
import { ColorDot, primaryBtn } from './ui';

interface Props {
  store: WineStore;
  onRate: (bottle: Bottle) => void;
}

const avg = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null);
const fmt = (n: number | null) => (n == null ? '—' : n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }));

const Rating: React.FC<{ name: string; value?: number | null }> = ({ name, value }) =>
  value == null ? null : (
    <span className="inline-flex items-center gap-0.5 text-xs">
      <span className="text-[#7E6F65]">{name}</span>
      <span className="font-semibold">{value}</span>
      <Star className="w-3 h-3 fill-[#C65D3B] text-[#C65D3B]" />
    </span>
  );

/** Journal de dégustation : bouteilles à noter, historique, préférences */
export const JournalView: React.FC<Props> = ({ store, onRate }) => {
  const [name1, name2] = store.fridge.person_names;
  const wineById = new Map(store.wines.map((w) => [w.id, w]));
  const rated = new Set(store.tastings.map((t) => t.bottle_id).filter(Boolean));
  const toRate = store.bottles
    .filter((b) => b.status === 'ouverte' && !rated.has(b.id))
    .sort((a, b) => (b.opened_at || '').localeCompare(a.opened_at || ''))
    .slice(0, 10);
  const tastings = [...store.tastings].sort((a, b) => b.tasted_on.localeCompare(a.tasted_on) || (b.created_at || '').localeCompare(a.created_at || ''));

  const stats = useMemo(() => {
    const r1 = store.tastings.map((t) => t.rating_1).filter((n): n is number => n != null).map(Number);
    const r2 = store.tastings.map((t) => t.rating_2).filter((n): n is number => n != null).map(Number);
    // vins préférés : moyenne des deux notes
    const perWine = new Map<string, number[]>();
    for (const t of store.tastings) {
      if (!t.wine_id) continue;
      const notes = [t.rating_1, t.rating_2].filter((n): n is number => n != null).map(Number);
      if (notes.length) perWine.set(t.wine_id, [...(perWine.get(t.wine_id) || []), ...notes]);
    }
    const favorites = Array.from(perWine.entries())
      .map(([id, ns]) => ({ wine: wineById.get(id), avg: avg(ns)! }))
      .filter((f) => f.wine && f.avg >= 4)
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 5);
    return { avg1: avg(r1), avg2: avg(r2), favorites };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.tastings, store.wines]);

  return (
    <div className="space-y-3">
      {toRate.length > 0 && (
        <section className="rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] p-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#7E6F65]">À noter</h3>
          <ul className="mt-2 space-y-1.5">
            {toRate.map((b) => {
              const w = wineById.get(b.wine_id);
              if (!w) return null;
              return (
                <li key={b.id} className="flex items-center gap-2 text-sm">
                  <ColorDot color={w.color} />
                  <span className="flex-1 min-w-0">
                    <span className="block truncate">{wineTitle(w)}</span>
                    {b.opened_at && <span className="block text-[10px] text-[#7E6F65]">Ouverte le {new Date(b.opened_at).toLocaleDateString('fr-FR')}</span>}
                  </span>
                  <button type="button" className={`${primaryBtn} !px-3 !py-1.5 !text-xs`} onClick={() => onRate(b)}>
                    <Star className="w-3.5 h-3.5" />
                    Noter
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {store.tastings.length > 0 && (
        <section className="rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] p-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#7E6F65]">Vos goûts</h3>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#FBF6EE] p-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider font-bold text-[#7E6F65]">{name1}</p>
              <p className="text-lg font-serif font-bold">{fmt(stats.avg1)}<span className="text-xs text-[#7E6F65]"> /5 en moyenne</span></p>
            </div>
            <div className="rounded-xl bg-[#FBF6EE] p-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider font-bold text-[#7E6F65]">{name2}</p>
              <p className="text-lg font-serif font-bold">{fmt(stats.avg2)}<span className="text-xs text-[#7E6F65]"> /5 en moyenne</span></p>
            </div>
          </div>
          {stats.favorites.length > 0 && (
            <>
              <p className="mt-2 text-xs font-semibold">Vos coups de cœur</p>
              <ul className="mt-1 space-y-1">
                {stats.favorites.map((f) => (
                  <li key={f.wine!.id} className="flex items-center gap-2 text-xs">
                    <ColorDot color={f.wine!.color} />
                    <span className="flex-1 truncate">{wineTitle(f.wine!)}</span>
                    <span className="font-semibold">{fmt(f.avg)}/5</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-2 text-[10px] text-[#7E6F65]">Vos notes comptent dans « Qu’est-ce que j’ouvre ce soir ? » : les vins et les styles que vous aimez remontent.</p>
        </section>
      )}

      {tastings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E8DDD2] bg-[#FFFDF9] p-4 text-center">
          <Star className="w-7 h-7 mx-auto text-[#C9BBAE]" />
          <p className="mt-2 text-sm font-semibold">Aucune dégustation notée</p>
          <p className="text-xs text-[#7E6F65]">Après « J’ai ouvert celle-ci », touchez « Noter » pour garder une trace.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {tastings.map((t) => {
            const w = t.wine_id ? wineById.get(t.wine_id) : undefined;
            return (
              <li key={t.id} className="rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] p-3 flex gap-3">
                {t.photo_url && (
                  <a href={t.photo_url} target="_blank" rel="noreferrer" className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#E8DDD2]">
                    <img src={t.photo_url} alt="Dégustation" className="w-full h-full object-cover" />
                  </a>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    {w && <ColorDot color={w.color} />}
                    <p className="font-serif font-bold text-sm truncate">{w ? wineTitle(w) : 'Vin supprimé'}</p>
                  </div>
                  <p className="text-[10px] text-[#7E6F65]">{new Date(t.tasted_on).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                    <Rating name={name1} value={t.rating_1} />
                    <Rating name={name2} value={t.rating_2} />
                  </div>
                  {t.dish && (
                    <p className="mt-1 text-xs flex items-center gap-1 text-[#3E2C23]">
                      <UtensilsCrossed className="w-3 h-3 text-[#7A8B69]" />
                      {t.dish}
                    </p>
                  )}
                  {t.guests && (
                    <p className="text-xs flex items-center gap-1 text-[#3E2C23]">
                      <Users className="w-3 h-3 text-[#7A8B69]" />
                      {t.guests}
                    </p>
                  )}
                  {t.comment && <p className="mt-1 text-xs text-[#7E6F65] italic whitespace-pre-line">{t.comment}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
