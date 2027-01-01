import React, { createContext, useContext, useMemo } from 'react';
import { Wine as WineIcon } from 'lucide-react';
import type { WineStore } from '../../hooks/useWine';
import type { Recipe } from '../../types';
import { contextForDate, suggestTonight, type TonightContext } from '../../lib/wineTonight';
import { maturityOf, wineTitle } from '../../lib/wineRules';
import { ColorDot, MaturityBadge } from './ui';

/** Le frigo à vin, accessible depuis les recettes et le calendrier */
export const WineStoreContext = createContext<WineStore | null>(null);

/** Texte décrivant un plat pour le moteur d'accords */
export const recipeDishText = (r?: Recipe | null) =>
  r ? `${r.name} ${(r.ingredients || []).map((i) => i.name).join(' ')} ${(r.tags || []).join(' ')}` : '';

function useSuggestion(dish: string, context: TonightContext) {
  const store = useContext(WineStoreContext);
  return useMemo(() => {
    if (!store || store.tablesMissing || !dish.trim()) return null;
    if (!store.bottles.some((b) => b.status === 'en_cave')) return null;
    return suggestTonight(
      { dish, context, guests: 2, mealTime: '20:00' },
      { wines: store.wines, bottles: store.bottles, valuations: store.valuations, fridge: store.fridge, tastings: store.tastings }
    );
  }, [store, dish, context]);
}

/** Petite ligne sous un repas planifié (vue semaine du calendrier) */
export const MealWineLine: React.FC<{ dish: string; date: string }> = ({ dish, date }) => {
  const result = useSuggestion(dish, contextForDate(date));
  const best = result?.suggestions[0];
  if (!best) return null;
  return (
    <p className="mt-1 flex items-center gap-1 text-[10px] text-[#7B1E2B] truncate" title={`À boire avec : ${wineTitle(best.wine)} (${best.location})`}>
      <WineIcon className="w-3 h-3 shrink-0" />
      <span className="truncate">{wineTitle(best.wine)}</span>
    </p>
  );
};

/** Encadré « À boire avec » sur une fiche recette */
export const RecipeWineCard: React.FC<{ recipe: Recipe; date?: string }> = ({ recipe, date }) => {
  const result = useSuggestion(recipeDishText(recipe), date ? contextForDate(date) : 'diner');
  if (!result) return null;
  return (
    <div className="rounded-2xl border border-[#E8DDD2] bg-[#FBF6EE]/70 p-3">
      <h3 className="font-serif font-bold text-base text-[#3E2C23] mb-2 flex items-center gap-2">
        <WineIcon className="w-4 h-4 text-[#7B1E2B]" />
        À boire avec
      </h3>
      {result.suggestions.length === 0 ? (
        <p className="text-xs text-[#7E6F65]">Rien dans le frigo à vin ne convient vraiment à ce plat.</p>
      ) : (
        <ul className="space-y-2">
          {result.suggestions.slice(0, 2).map((s) => (
            <li key={s.bottle.id} className="text-xs">
              <div className="flex items-center gap-1.5">
                <ColorDot color={s.wine.color} />
                <span className="font-semibold text-[#3E2C23] truncate">{wineTitle(s.wine)}</span>
                <MaturityBadge maturity={maturityOf(s.wine)} small />
              </div>
              <p className="text-[#7E6F65] mt-0.5">
                {s.location} · {s.temperature} · {s.decant}
              </p>
            </li>
          ))}
        </ul>
      )}
      {result.dishLabel && <p className="mt-2 text-[10px] text-[#7E6F65]">Plat reconnu comme : {result.dishLabel}. Suggestion tirée de votre frigo à vin.</p>}
    </div>
  );
};
