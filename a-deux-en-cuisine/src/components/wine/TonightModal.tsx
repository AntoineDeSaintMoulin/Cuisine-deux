import React, { useMemo, useState } from 'react';
import { Clock, Droplets, MapPin, Minus, Plus, RotateCcw, Sparkles, Thermometer, Wine as WineIcon } from 'lucide-react';
import type { Meal, Recipe } from '../../types';
import type { Bottle } from '../../types/wine';
import type { WineStore } from '../../hooks/useWine';
import { CONTEXT_LABELS, suggestTonight, type TonightContext, type TonightResult } from '../../lib/wineTonight';
import { maturityOf, wineTitle } from '../../lib/wineRules';
import { ColorDot, MaturityBadge, Sheet, inputClass, labelClass, primaryBtn, secondaryBtn, todayIso } from './ui';

interface Props {
  store: WineStore;
  recipes: Recipe[];
  meals: Meal[];
  onClose: () => void;
  onShowBottle: (bottle: Bottle) => void;
  onOpened: (bottle: Bottle, dish: string) => void;
}

type Source = 'libre' | 'recette' | 'repas';

const SLOT_LABEL: Record<string, string> = { matin: 'Matin', midi: 'Midi', soir: 'Soir' };

export const TonightModal: React.FC<Props> = ({ store, recipes, meals, onClose, onShowBottle, onOpened }) => {
  const today = todayIso();
  const upcoming = useMemo(
    () => meals.filter((m) => m.date >= today && m.slot !== 'matin').sort((a, b) => a.date.localeCompare(b.date)).slice(0, 14),
    [meals, today]
  );
  const tonightMeal = upcoming.find((m) => m.date === today && m.slot === 'soir');

  const [source, setSource] = useState<Source>(tonightMeal ? 'repas' : 'libre');
  const [free, setFree] = useState('');
  const [recipeId, setRecipeId] = useState('');
  const [mealId, setMealId] = useState(tonightMeal?.id ?? '');
  const [context, setContext] = useState<TonightContext>(() => {
    const d = new Date().getDay();
    return d === 5 || d === 6 ? 'diner' : 'semaine';
  });
  const [guests, setGuests] = useState(2);
  const [time, setTime] = useState('20:00');
  const [result, setResult] = useState<TonightResult | null>(null);
  const [dishText, setDishText] = useState('');

  const buildDish = (): { label: string; text: string } => {
    const recipeText = (r?: Recipe) => (r ? `${r.name} ${(r.ingredients || []).map((i) => i.name).join(' ')} ${(r.tags || []).join(' ')}` : '');
    if (source === 'recette') {
      const r = recipes.find((x) => x.id === recipeId);
      return { label: r?.name ?? '', text: recipeText(r) };
    }
    if (source === 'repas') {
      const m = meals.find((x) => x.id === mealId);
      const r = m?.recipe_id ? recipes.find((x) => x.id === m.recipe_id) : undefined;
      return { label: m?.title ?? '', text: `${m?.title ?? ''} ${m?.note ?? ''} ${recipeText(r)}` };
    }
    return { label: free.trim(), text: free };
  };

  const dish = buildDish();
  const canSuggest = dish.label.length > 0;

  const run = () => {
    setDishText(dish.label);
    setResult(
      suggestTonight(
        { dish: dish.text, context, guests, mealTime: time },
        { wines: store.wines, bottles: store.bottles, valuations: store.valuations, fridge: store.fridge, tastings: store.tastings }
      )
    );
  };

  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-full border text-xs font-semibold transition ${active ? 'border-[#C65D3B] bg-[#F9EDE8] text-[#C65D3B]' : 'border-[#E8DDD2] bg-white text-[#7E6F65]'}`;

  return (
    <Sheet title="Qu’est-ce que j’ouvre ce soir ?" subtitle="Seulement parmi vos bouteilles en stock et non réservées" onClose={onClose}>
      {!result ? (
        <div className="space-y-4">
          <div>
            <label className={labelClass}>Au menu</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              <button type="button" className={chip(source === 'libre')} onClick={() => setSource('libre')}>Plat libre</button>
              <button type="button" className={chip(source === 'recette')} onClick={() => setSource('recette')}>Une recette</button>
              <button type="button" className={chip(source === 'repas')} onClick={() => setSource('repas')}>Repas prévu</button>
            </div>
            {source === 'libre' && (
              <input className={inputClass} value={free} onChange={(e) => setFree(e.target.value)} placeholder="ex. magret de canard, raclette, sushis…" autoFocus />
            )}
            {source === 'recette' && (
              recipes.length === 0 ? (
                <p className="text-xs text-[#7E6F65]">Aucune recette enregistrée.</p>
              ) : (
                <select className={inputClass} value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
                  <option value="">Choisir une recette…</option>
                  {recipes.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              )
            )}
            {source === 'repas' && (
              upcoming.length === 0 ? (
                <p className="text-xs text-[#7E6F65]">Aucun repas prévu au calendrier pour les prochains jours.</p>
              ) : (
                <select className={inputClass} value={mealId} onChange={(e) => setMealId(e.target.value)}>
                  <option value="">Choisir un repas…</option>
                  {upcoming.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.date === today ? 'Aujourd’hui' : new Date(m.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })} · {SLOT_LABEL[m.slot]} · {m.title}
                    </option>
                  ))}
                </select>
              )
            )}
          </div>

          <div>
            <label className={labelClass}>Contexte</label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CONTEXT_LABELS) as TonightContext[]).map((c) => (
                <button key={c} type="button" className={chip(context === c)} onClick={() => setContext(c)}>{CONTEXT_LABELS[c]}</button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Convives (vous compris)</label>
              <div className="flex items-center gap-2">
                <button type="button" className="w-9 h-9 rounded-full border border-[#E8DDD2] flex items-center justify-center" onClick={() => setGuests((g) => Math.max(1, g - 1))} aria-label="Moins">
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-6 text-center font-bold">{guests}</span>
                <button type="button" className="w-9 h-9 rounded-full border border-[#E8DDD2] flex items-center justify-center" onClick={() => setGuests((g) => Math.min(30, g + 1))} aria-label="Plus">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div>
              <label className={labelClass}>Heure du repas</label>
              <input type="time" className={inputClass} value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>

          <button type="button" className={`${primaryBtn} w-full`} disabled={!canSuggest} onClick={run}>
            <Sparkles className="w-4 h-4" />
            Proposer des bouteilles
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#7E6F65]">
              Pour <strong className="text-[#3E2C23]">{dishText}</strong> · {CONTEXT_LABELS[context].toLowerCase()} · {guests} pers.
              {result.dishLabel ? <span className="block">Reconnu comme : {result.dishLabel}</span> : <span className="block">Plat non reconnu : choix surtout selon la maturité.</span>}
            </p>
            <button type="button" className={`${secondaryBtn} !px-2.5 !py-1.5 !text-xs shrink-0`} onClick={() => setResult(null)}>
              <RotateCcw className="w-3.5 h-3.5" />
              Modifier
            </button>
          </div>

          {result.nothing && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <p className="font-semibold">Rien ne convient vraiment ce soir.</p>
              <p className="mt-1 text-xs">{result.nothing}</p>
            </div>
          )}

          {result.suggestions.map((s, i) => (
            <div key={s.bottle.id} className="rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] p-3 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <button type="button" className="text-left" onClick={() => onShowBottle(s.bottle)}>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#C65D3B]">Choix n° {i + 1}</span>
                  <span className="flex items-center gap-1.5 font-serif font-bold text-base leading-tight">
                    <ColorDot color={s.wine.color} />
                    {wineTitle(s.wine)}
                  </span>
                  {s.wine.appellation && <span className="block text-xs text-[#7E6F65]">{s.wine.appellation}</span>}
                </button>
                <MaturityBadge maturity={maturityOf(s.wine)} small />
              </div>
              <ul className="mt-2 space-y-0.5 text-xs text-[#3E2C23] list-disc pl-4">
                {s.explanation.map((e, k) => (
                  <li key={k}>{e}</li>
                ))}
              </ul>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] text-[#3E2C23]">
                <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-[#7A8B69]" />{s.location}</span>
                <span className="flex items-center gap-1"><Thermometer className="w-3.5 h-3.5 text-[#7A8B69]" />{s.temperature}</span>
                <span className="flex items-center gap-1"><Droplets className="w-3.5 h-3.5 text-[#7A8B69]" />{s.decant}</span>
                <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-[#7A8B69]" />{s.takeOut}</span>
              </div>
              {s.bottlesNeeded > 1 && (
                <p className="mt-1.5 text-[11px] text-[#7E6F65]">Pour {guests} personnes, prévoyez environ {s.bottlesNeeded} bouteilles.</p>
              )}
              <button type="button" className={`${secondaryBtn} w-full mt-2 !py-2 !text-xs`} onClick={() => onOpened(s.bottle, dishText)}>
                <WineIcon className="w-4 h-4" />
                J’ai ouvert celle-ci
              </button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
};
