import React, { useMemo, useState } from 'react';
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { WINE_COLORS, type Bottle, type Maturity, type WineColor } from '../../types/wine';
import type { WineStore } from '../../hooks/useWine';
import { isActive } from '../../hooks/useWine';
import { COLOR_META, MATURITY_META, MATURITY_ORDER, bottleValue, formatEuro, formatLocation, maturityOf, normalize } from '../../lib/wineRules';
import { ColorDot, MaturityBadge, inputClass } from './ui';

type SortKey = 'urgence' | 'valeur' | 'millesime' | 'ajout';

const SORT_LABELS: Record<SortKey, string> = {
  urgence: 'Urgence',
  valeur: 'Valeur',
  millesime: 'Millésime',
  ajout: 'Date d’ajout',
};

interface Props {
  store: WineStore;
  onShowBottle: (bottle: Bottle) => void;
}

/** Liste des vins en stock : recherche, filtres, tri */
export const WineList: React.FC<Props> = ({ store, onShowBottle }) => {
  const [query, setQuery] = useState('');
  const [colors, setColors] = useState<WineColor[]>([]);
  const [region, setRegion] = useState('');
  const [maturity, setMaturity] = useState<Maturity | ''>('');
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [sort, setSort] = useState<SortKey>('urgence');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const rows = useMemo(() => {
    const year = new Date().getFullYear();
    return store.wines
      .map((wine) => {
        const bottles = store.bottles.filter((b) => b.wine_id === wine.id && isActive(b));
        const values = bottles.map((b) => bottleValue(b, store.valuations)).filter((v): v is number => v != null);
        return {
          wine,
          bottles,
          maturity: maturityOf(wine, year),
          value: values.length ? Math.max(...values) : null,
          addedAt: bottles.reduce((m, b) => ((b.created_at || '') > m ? b.created_at || '' : m), wine.created_at || ''),
        };
      })
      .filter((r) => r.bottles.length > 0);
  }, [store.wines, store.bottles, store.valuations]);

  const regions = useMemo(() => Array.from(new Set(rows.map((r) => r.wine.region).filter(Boolean) as string[])).sort((a, b) => a.localeCompare(b, 'fr')), [rows]);

  const min = priceMin.trim() ? Number(priceMin.replace(',', '.')) : null;
  const max = priceMax.trim() ? Number(priceMax.replace(',', '.')) : null;
  const q = normalize(query.trim());

  const filtered = rows
    .filter((r) => {
      const w = r.wine;
      if (q) {
        const hay = normalize([w.name, w.producer, w.appellation, w.region, w.country, w.grapes, w.vintage, w.notes].filter(Boolean).join(' '));
        if (!q.split(/\s+/).every((part) => hay.includes(part))) return false;
      }
      if (colors.length && !colors.includes(w.color)) return false;
      if (region && w.region !== region) return false;
      if (maturity && r.maturity !== maturity) return false;
      if ((min != null || max != null) && r.value == null) return false;
      if (min != null && r.value != null && r.value < min) return false;
      if (max != null && r.value != null && r.value > max) return false;
      return true;
    })
    .sort((a, b) => {
      switch (sort) {
        case 'valeur':
          return (b.value ?? -1) - (a.value ?? -1);
        case 'millesime':
          return (a.wine.vintage ?? 9999) - (b.wine.vintage ?? 9999);
        case 'ajout':
          return b.addedAt.localeCompare(a.addedAt);
        default: {
          const d = MATURITY_META[a.maturity].order - MATURITY_META[b.maturity].order;
          return d || (a.wine.drink_until ?? 9999) - (b.wine.drink_until ?? 9999);
        }
      }
    });

  const activeFilters = colors.length + (region ? 1 : 0) + (maturity ? 1 : 0) + (min != null || max != null ? 1 : 0);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#B8A99C]" />
        <input className={`${inputClass} pl-9`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un vin, un domaine, une appellation…" />
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold ${activeFilters ? 'border-[#C65D3B] text-[#C65D3B] bg-[#F9EDE8]' : 'border-[#E8DDD2] text-[#7E6F65] bg-[#FFFDF9]'}`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filtres{activeFilters ? ` (${activeFilters})` : ''}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${filtersOpen ? 'rotate-180' : ''}`} />
        </button>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="text-[11px] text-[#7E6F65]">Trier :</span>
          <select className="px-2 py-1.5 rounded-xl border border-[#E8DDD2] bg-[#FFFDF9] text-xs font-semibold text-[#3E2C23]" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
              <option key={k} value={k}>{SORT_LABELS[k]}</option>
            ))}
          </select>
        </div>
      </div>

      {filtersOpen && (
        <div className="rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] p-3 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {WINE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColors((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${colors.includes(c) ? 'border-[#C65D3B] bg-[#F9EDE8] text-[#C65D3B]' : 'border-[#E8DDD2] text-[#7E6F65]'}`}
              >
                <ColorDot color={c} className="w-2.5 h-2.5" />
                {COLOR_META[c].label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select className={inputClass} value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="">Toutes les régions</option>
              {regions.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <select className={inputClass} value={maturity} onChange={(e) => setMaturity(e.target.value as Maturity | '')}>
              <option value="">Toute maturité</option>
              {MATURITY_ORDER.map((m) => (
                <option key={m} value={m}>{MATURITY_META[m].label}</option>
              ))}
            </select>
            <input className={inputClass} inputMode="decimal" placeholder="Prix min €" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} />
            <input className={inputClass} inputMode="decimal" placeholder="Prix max €" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} />
          </div>
          {activeFilters > 0 && (
            <button
              type="button"
              className="text-[11px] font-semibold text-[#C65D3B] underline"
              onClick={() => {
                setColors([]);
                setRegion('');
                setMaturity('');
                setPriceMin('');
                setPriceMax('');
              }}
            >
              Effacer les filtres
            </button>
          )}
          <p className="text-[10px] text-[#7E6F65]">Le filtre de prix utilise la dernière valeur estimée, sinon le prix d’achat. Les vins « non estimés » sont alors masqués.</p>
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="text-center text-sm text-[#7E6F65] py-8">{rows.length === 0 ? 'Aucune bouteille en stock.' : 'Aucun vin ne correspond.'}</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map(({ wine, bottles, maturity: m, value }) => (
            <li key={wine.id}>
              <button
                type="button"
                onClick={() => onShowBottle(bottles.find((b) => b.slot != null) ?? bottles[0])}
                className="w-full text-left rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] p-3 flex items-center gap-3 hover:bg-[#FBF6EE] transition"
              >
                <div className={`w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold ${COLOR_META[wine.color].swatch} ${COLOR_META[wine.color].text}`}>
                  {wine.vintage ?? 'NM'}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-serif font-bold text-sm leading-tight truncate">{wine.name}</p>
                  <p className="text-[11px] text-[#7E6F65] truncate">{[wine.appellation, wine.region].filter(Boolean).join(' · ') || wine.producer || '—'}</p>
                  <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                    <MaturityBadge maturity={m} small />
                    <span className="text-[10px] text-[#7E6F65]">
                      {bottles.length > 1 ? `${bottles.length} bouteilles` : formatLocation(bottles[0])}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#3E2C23] shrink-0">{value != null ? formatEuro(value) : <span className="text-[#B8A99C] font-normal">non estimé</span>}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
