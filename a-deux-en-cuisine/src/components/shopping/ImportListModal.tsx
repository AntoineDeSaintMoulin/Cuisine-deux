import React, { useMemo, useState } from 'react';
import { X, Check, Download } from 'lucide-react';
import { ShoppingItem, Aisle } from '../../types';
import { useAisles, defaultAisle, withCurrent } from '../../lib/aisles';
import { useRecipeOptions } from '../../lib/recipeOptions';
import { FALLBACK_AISLE } from '../../lib/constants';
import { ingredientKey } from '../../lib/utils';
import { parseSharedList, aisleForSection } from '../../lib/importList';

interface ImportListModalProps {
  /** Texte partagé depuis une autre app (Cookidoo…) via le raccourci iPhone */
  text: string;
  shoppingItems: ShoppingItem[];
  onClose: () => void;
  onConfirm: (items: Array<Omit<ShoppingItem, 'id' | 'created_at'>>) => void;
}

/** Aperçu d'une liste partagée : on choisit les articles et leur catégorie avant de les ajouter */
export const ImportListModal: React.FC<ImportListModalProps> = ({ text, shoppingItems, onClose, onConfirm }) => {
  const aisles = useAisles();
  const { knownIngredients } = useRecipeOptions();
  // Choix faits à la main dans l'aperçu (case décochée, catégorie changée), par numéro de ligne
  const [included, setIncluded] = useState<Record<number, boolean>>({});
  const [chosenAisle, setChosenAisle] = useState<Record<number, Aisle>>({});

  const parsed = useMemo(() => parseSharedList(text), [text]);

  // Catégorie proposée et doublons recalculés tant que les données arrivent de Supabase
  const rows = useMemo(() => {
    const knownAisle = new Map(knownIngredients.map((k) => [ingredientKey(k.name), k.aisle]));
    const alreadyListed = new Set(shoppingItems.filter((i) => !i.checked).map((i) => ingredientKey(i.name)));
    const fallback = aisles.includes(FALLBACK_AISLE) ? FALLBACK_AISLE : defaultAisle(aisles);
    return parsed.map((item) => {
      const key = ingredientKey(item.name);
      const known = knownAisle.get(key);
      return {
        ...item,
        suggestedAisle: (known && aisles.includes(known) ? known : null) ?? aisleForSection(item.section, aisles) ?? fallback,
        duplicate: alreadyListed.has(key),
      };
    });
  }, [parsed, knownIngredients, shoppingItems, aisles]);

  const isIncluded = (index: number) => included[index] ?? !rows[index].duplicate;
  const aisleOf = (index: number) => chosenAisle[index] ?? rows[index].suggestedAisle;
  const selectedCount = rows.filter((_, i) => isIncluded(i)).length;

  const handleConfirm = () => {
    onConfirm(
      rows
        .map((row, i) => ({ row, i }))
        .filter(({ i }) => isIncluded(i))
        .map(({ row, i }) => ({
          name: row.name,
          quantity: row.quantity || null,
          aisle: aisleOf(i),
          note: null,
          checked: false,
          recipe_id: null,
        }))
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-[#FFFDF9] rounded-t-3xl sm:rounded-2xl border border-[#E8DDD2] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in slide-in-from-bottom-6 duration-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E8DDD2] flex items-center justify-between bg-[#FBF6EE]">
          <div className="flex items-center gap-2">
            <Download className="w-4.5 h-4.5 text-[#C65D3B]" />
            <h2 className="text-base font-serif font-bold text-[#3E2C23]">Importer une liste</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#7E6F65] hover:text-[#3E2C23] hover:bg-[#E8DDD2]/50 transition"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {rows.length === 0 ? (
          <p className="p-6 text-xs text-[#7E6F65] text-center leading-relaxed">
            Aucun article trouvé dans le texte partagé.
          </p>
        ) : (
          <div className="overflow-y-auto divide-y divide-[#E8DDD2]/50">
            {rows.map((row, i) => {
              const on = isIncluded(i);
              return (
                <div key={i} className={`flex items-center gap-3 px-4 py-2.5 ${on ? '' : 'opacity-50'}`}>
                  <button
                    type="button"
                    onClick={() => setIncluded((prev) => ({ ...prev, [i]: !on }))}
                    aria-label={on ? `Ne pas ajouter ${row.name}` : `Ajouter ${row.name}`}
                    className="w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition active:scale-90"
                    style={{ borderColor: on ? '#C65D3B' : '#C4B5A5', backgroundColor: on ? '#C65D3B' : '#FFFDF9' }}
                  >
                    {on && <Check className="w-4 h-4 text-white stroke-[3]" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-sm font-medium text-[#3E2C23]">{row.name}</span>
                      {row.quantity && (
                        <span className="text-xs px-2 py-0.5 rounded-md font-semibold bg-[#F9EDE8] text-[#C65D3B]">
                          {row.quantity}
                        </span>
                      )}
                    </div>
                    {row.duplicate && <p className="text-[11px] text-[#7E6F65] italic">Déjà dans la liste</p>}
                  </div>
                  <select
                    value={aisleOf(i)}
                    onChange={(e) => setChosenAisle((prev) => ({ ...prev, [i]: e.target.value }))}
                    className="max-w-[9rem] text-[11px] bg-[#FBF6EE] border border-[#E8DDD2] rounded-lg px-2 py-1.5 text-[#3E2C23] focus:outline-none focus:ring-1 focus:ring-[#C65D3B]"
                  >
                    {withCurrent(aisles, aisleOf(i)).map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        )}

        {/* Actions */}
        <div className="p-4 border-t border-[#E8DDD2] flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-[#E8DDD2] text-[#7E6F65] text-xs font-semibold hover:bg-[#E8DDD2]/50 transition"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={selectedCount === 0}
            className="flex-1 py-2.5 rounded-xl bg-[#C65D3B] text-white text-xs font-semibold hover:bg-[#AF4F30] transition shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Check className="w-4 h-4" />
            <span>Ajouter ({selectedCount})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
