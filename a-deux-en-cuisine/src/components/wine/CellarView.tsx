import React, { useMemo, useState } from 'react';
import { BookmarkCheck, TrendingDown, TrendingUp } from 'lucide-react';
import type { Bottle } from '../../types/wine';
import type { WineStore } from '../../hooks/useWine';
import { isActive } from '../../hooks/useWine';
import { formatEuro, formatLocation, maturityOf, wineTitle } from '../../lib/wineRules';
import {
  MATRIX_ADVICE,
  URGENCY_LABELS,
  VALUE_LABELS,
  cellarValue,
  distributions,
  valueUrgencyMatrix,
  type Share,
  type UrgencyBand,
  type ValueBand,
} from '../../lib/wineStats';
import { ColorDot, MaturityBadge, Sheet } from './ui';

interface Props {
  store: WineStore;
  onShowBottle: (bottle: Bottle) => void;
}

const Card: React.FC<{ title: string; children: React.ReactNode; hint?: string }> = ({ title, children, hint }) => (
  <section className="rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] p-3">
    <h3 className="text-xs font-bold uppercase tracking-wider text-[#7E6F65]">{title}</h3>
    {hint && <p className="text-[10px] text-[#7E6F65] mt-0.5">{hint}</p>}
    <div className="mt-2">{children}</div>
  </section>
);

/** Barres horizontales : une teinte, valeur écrite au bout de chaque barre */
const Bars: React.FC<{ data: Share[]; total: number }> = ({ data, total }) => {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <ul className="space-y-1.5">
      {data.map((d) => (
        <li key={d.key} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-2 text-xs" title={`${d.label} : ${d.count} bouteille(s), ${Math.round((d.count / total) * 100)} %`}>
          <span className="flex items-center gap-1.5 truncate text-[#3E2C23]">
            {d.swatch && <span className={`w-2.5 h-2.5 rounded-full shrink-0 border border-black/10 ${d.swatch}`} />}
            <span className="truncate">{d.label}</span>
          </span>
          <span className="h-3 rounded-r-[4px] bg-[#C65D3B]/85" style={{ width: `${(d.count / max) * 100}%`, minWidth: 4 }} />
          <span className="text-right font-semibold text-[#3E2C23] tabular-nums">{d.count}</span>
        </li>
      ))}
    </ul>
  );
};

const URGENCIES: UrgencyBand[] = ['vite', 'maintenant', 'attendre'];
const VALUES: ValueBand[] = ['grande', 'courante', 'inconnue'];

export const CellarView: React.FC<Props> = ({ store, onShowBottle }) => {
  const active = useMemo(() => store.bottles.filter(isActive), [store.bottles]);
  const value = useMemo(() => cellarValue(active, store.wines, store.valuations), [active, store.wines, store.valuations]);
  const dist = useMemo(() => distributions(active, store.wines), [active, store.wines]);
  const matrix = useMemo(() => valueUrgencyMatrix(active, store.wines, store.valuations, store.fridge), [active, store.wines, store.valuations, store.fridge]);
  const reserved = active.filter((b) => b.status === 'reservee');
  const wineById = new Map(store.wines.map((w) => [w.id, w]));
  const [cell, setCell] = useState<string | null>(null);

  if (active.length === 0) {
    return <p className="text-center text-sm text-[#7E6F65] py-8">Aucune bouteille en stock : rien à analyser pour l’instant.</p>;
  }

  const maxCell = Math.max(1, ...Array.from(matrix.values()).map((v) => v.length));
  const cellBottles = cell ? matrix.get(cell) || [] : [];
  const [cu, cv] = (cell || '|').split('|') as [UrgencyBand, ValueBand];

  return (
    <div className="space-y-3">
      {/* Valeur */}
      <Card title="Valeur de la cave" hint="Dernière valeur estimée saisie, sinon prix d’achat. Rien n’est inventé.">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#FBF6EE] p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-[#7E6F65] font-bold">Total connu</p>
            <p className="text-xl font-serif font-bold text-[#3E2C23]">{value.known ? formatEuro(value.total) : 'non estimé'}</p>
            <p className="text-[10px] text-[#7E6F65]">
              {value.known}/{active.length} bouteille{active.length > 1 ? 's' : ''}
              {value.unknown ? ` · ${value.unknown} non estimée${value.unknown > 1 ? 's' : ''}` : ''}
            </p>
          </div>
          <div className="rounded-xl bg-[#FBF6EE] p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-[#7E6F65] font-bold">Plus-value</p>
            {value.gains.length ? (
              <>
                <p className={`text-xl font-serif font-bold flex items-center gap-1 ${value.gainTotal >= 0 ? 'text-[#4A633F]' : 'text-red-700'}`}>
                  {value.gainTotal >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                  {value.gainTotal >= 0 ? '+' : ''}
                  {formatEuro(value.gainTotal)}
                </p>
                <p className="text-[10px] text-[#7E6F65]">sur {value.gains.length} bouteille{value.gains.length > 1 ? 's' : ''} avec prix d’achat et estimation</p>
              </>
            ) : (
              <>
                <p className="text-xl font-serif font-bold text-[#B8A99C]">non estimée</p>
                <p className="text-[10px] text-[#7E6F65]">Il faut un prix d’achat et une estimation</p>
              </>
            )}
          </div>
        </div>
        {value.gains.length > 0 && (
          <ul className="mt-2 divide-y divide-[#E8DDD2]/60">
            {value.gains.slice(0, 6).map((g) => (
              <li key={g.bottle.id}>
                <button type="button" onClick={() => onShowBottle(g.bottle)} className="w-full flex items-center gap-2 py-1.5 text-left text-xs">
                  <ColorDot color={g.wine.color} />
                  <span className="flex-1 truncate">{wineTitle(g.wine)}</span>
                  <span className="text-[#7E6F65] tabular-nums">{formatEuro(g.purchase)} → {formatEuro(g.value)}</span>
                  <span className={`w-16 text-right font-semibold tabular-nums ${g.gain >= 0 ? 'text-[#4A633F]' : 'text-red-700'}`}>
                    {g.gain >= 0 ? '+' : ''}
                    {formatEuro(g.gain)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Matrice valeur × urgence */}
      <Card title="Valeur × urgence" hint="Touchez une case pour voir ses bouteilles.">
        <div className="grid grid-cols-[4.5rem_repeat(3,minmax(0,1fr))] gap-1 text-[10px]">
          <span />
          {VALUES.map((v) => (
            <span key={v} className="text-center font-bold text-[#7E6F65] leading-tight">{VALUE_LABELS[v]}</span>
          ))}
          {URGENCIES.map((u) => (
            <React.Fragment key={u}>
              <span className="flex items-center font-bold text-[#7E6F65] leading-tight">{URGENCY_LABELS[u]}</span>
              {VALUES.map((v) => {
                const n = matrix.get(`${u}|${v}`)?.length || 0;
                // une seule teinte, plus foncée quand la case compte plus de bouteilles
                const alpha = n ? 0.12 + (n / maxCell) * 0.6 : 0;
                return (
                  <button
                    key={v}
                    type="button"
                    disabled={!n}
                    onClick={() => setCell(`${u}|${v}`)}
                    title={`${URGENCY_LABELS[u]} · ${VALUE_LABELS[v]} : ${n} bouteille(s)`}
                    className="h-14 rounded-lg border border-[#E8DDD2] flex flex-col items-center justify-center disabled:opacity-60"
                    style={{ backgroundColor: n ? `rgba(198,93,59,${alpha})` : '#FBF6EE' }}
                  >
                    <span className="text-base font-bold text-[#3E2C23] tabular-nums">{n || '·'}</span>
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </Card>

      <Card title="Par couleur">
        <Bars data={dist.byColor} total={active.length} />
      </Card>
      <Card title="Par maturité">
        <Bars data={dist.byMaturity} total={active.length} />
      </Card>
      <Card title="Par région">
        <Bars data={dist.byRegion} total={active.length} />
      </Card>
      <Card title="Par millésime">
        <Bars data={dist.byVintage} total={active.length} />
      </Card>

      {/* Réservations */}
      <Card title={`Bouteilles réservées (${reserved.length})`} hint="Exclues des suggestions « ce soir ». Réservez depuis la fiche d’une bouteille.">
        {reserved.length === 0 ? (
          <p className="text-xs text-[#7E6F65]">Aucune bouteille réservée.</p>
        ) : (
          <ul className="space-y-1.5">
            {reserved.map((b) => {
              const w = wineById.get(b.wine_id);
              if (!w) return null;
              return (
                <li key={b.id}>
                  <button type="button" onClick={() => onShowBottle(b)} className="w-full flex items-center gap-2 text-left text-xs rounded-xl border border-[#E8DDD2] px-2.5 py-2">
                    <BookmarkCheck className="w-4 h-4 text-[#C65D3B] shrink-0" />
                    <span className="flex-1 min-w-0">
                      <span className="block truncate font-semibold">{wineTitle(w)}</span>
                      <span className="block truncate text-[#7E6F65]">{b.occasion || 'Occasion non précisée'} · {formatLocation(b)}</span>
                    </span>
                    <MaturityBadge maturity={maturityOf(w)} small />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {cell && (
        <Sheet title={`${URGENCY_LABELS[cu]} · ${VALUE_LABELS[cv]}`} subtitle={MATRIX_ADVICE[cell]} onClose={() => setCell(null)}>
          <ul className="space-y-1.5">
            {cellBottles.map((b) => {
              const w = wineById.get(b.wine_id);
              if (!w) return null;
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setCell(null);
                      onShowBottle(b);
                    }}
                    className="w-full flex items-center gap-2 rounded-xl border border-[#E8DDD2] px-3 py-2 text-left text-sm"
                  >
                    <ColorDot color={w.color} />
                    <span className="flex-1 truncate">{wineTitle(w)}</span>
                    <span className="text-[11px] text-[#7E6F65]">{formatLocation(b)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}
    </div>
  );
};
