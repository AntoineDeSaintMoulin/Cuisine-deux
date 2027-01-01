import React from 'react';
import { Plus } from 'lucide-react';
import type { Bottle, FridgeConfig, Wine } from '../../types/wine';
import { COLOR_META, MATURITY_META, maturityOf } from '../../lib/wineRules';
import { isActive } from '../../hooks/useWine';

interface Props {
  fridge: FridgeConfig;
  bottles: Bottle[];
  wines: Wine[];
  /** bouteille en cours de déplacement */
  moving: Bottle | null;
  onTapSlot: (shelf: number, slot: number, bottle: Bottle | undefined) => void;
}

/** Plan du frigo : un étage par ligne, une pastille par place (vue « bouchons ») */
export const FridgeMap: React.FC<Props> = ({ fridge, bottles, wines, moving, onTapSlot }) => {
  const wineById = new Map(wines.map((w) => [w.id, w]));
  const year = new Date().getFullYear();

  return (
    <div className="rounded-3xl bg-[#2F2622] p-3 sm:p-4 shadow-inner border-4 border-[#3E2C23]">
      <div className="space-y-3">
        {fridge.shelves.map((count, i) => {
          const shelf = i + 1;
          return (
            <div key={shelf}>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#C9BBAE]">Étage {shelf}</span>
              </div>
              <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(1, count)}, minmax(0, 1fr))` }}>
                {Array.from({ length: count }, (_, j) => {
                  const slot = j + 1;
                  const bottle = bottles.find((b) => isActive(b) && b.shelf === shelf && b.slot === slot);
                  const wine = bottle ? wineById.get(bottle.wine_id) : undefined;
                  const isMovingThis = moving && bottle?.id === moving.id;
                  const maturity = wine ? maturityOf(wine, year) : null;

                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => onTapSlot(shelf, slot, bottle)}
                      aria-label={wine ? `${wine.name}, étage ${shelf} place ${slot}` : `Place libre, étage ${shelf} place ${slot}`}
                      className={`relative aspect-square rounded-full flex flex-col items-center justify-center text-center p-1 transition active:scale-95 ${
                        wine
                          ? `${COLOR_META[wine.color].swatch} ${COLOR_META[wine.color].text} shadow-[inset_0_-4px_8px_rgba(0,0,0,0.25)] ring-2 ${
                              isMovingThis ? 'ring-[#F5C04A] animate-pulse' : 'ring-black/20'
                            } ${bottle?.status === 'reservee' ? 'opacity-70' : ''}`
                          : `border-2 border-dashed ${moving ? 'border-[#F5C04A] bg-[#F5C04A]/10' : 'border-[#6B5A50]'} text-[#8C7B70]`
                      }`}
                    >
                      {wine ? (
                        <>
                          <span className="text-[10px] sm:text-xs font-bold leading-none">{wine.vintage ?? 'NM'}</span>
                          <span className="mt-0.5 text-[8px] sm:text-[10px] leading-tight line-clamp-2 px-0.5 font-medium">{wine.name}</span>
                          {maturity && maturity !== 'inconnue' && (
                            <span className={`absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full border border-white ${MATURITY_META[maturity].dot}`} />
                          )}
                          {bottle?.status === 'reservee' && (
                            <span className="absolute -bottom-1 px-1 rounded bg-white text-[#3E2C23] text-[7px] font-bold uppercase">réservée</span>
                          )}
                        </>
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 h-1 rounded-full bg-[#5A4A40]" />
            </div>
          );
        })}
      </div>
    </div>
  );
};
