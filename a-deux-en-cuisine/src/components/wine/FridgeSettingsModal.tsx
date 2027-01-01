import React, { useState } from 'react';
import { Minus, Plus, Save, Trash2 } from 'lucide-react';
import type { FridgeConfig } from '../../types/wine';
import { Sheet, inputClass, labelClass, numOrNull, primaryBtn, secondaryBtn } from './ui';

interface Props {
  fridge: FridgeConfig;
  onClose: () => void;
  onSave: (config: FridgeConfig) => number; // renvoie le nombre de bouteilles passées hors frigo
}

export const FridgeSettingsModal: React.FC<Props> = ({ fridge, onClose, onSave }) => {
  const [shelves, setShelves] = useState<number[]>(fridge.shelves);
  const [name1, setName1] = useState(fridge.person_names[0] ?? '');
  const [name2, setName2] = useState(fridge.person_names[1] ?? '');
  const [threshold, setThreshold] = useState(String(fridge.big_bottle_threshold));
  const [message, setMessage] = useState<string | null>(null);

  const setShelf = (i: number, v: number) => setShelves((prev) => prev.map((x, j) => (j === i ? Math.max(1, Math.min(12, v)) : x)));

  const save = () => {
    const moved = onSave({
      ...fridge,
      shelves,
      person_names: [name1.trim() || 'Personne 1', name2.trim() || 'Personne 2'],
      big_bottle_threshold: numOrNull(threshold) ?? 40,
    });
    if (moved > 0) setMessage(`${moved} bouteille(s) se trouvaient sur des places supprimées : elles sont maintenant « hors frigo ».`);
    else onClose();
  };

  return (
    <Sheet
      title="Réglages du frigo"
      onClose={onClose}
      footer={
        message ? (
          <button type="button" className={`${primaryBtn} w-full`} onClick={onClose}>
            Compris
          </button>
        ) : (
          <div className="flex gap-2">
            <button type="button" className={`${secondaryBtn} flex-1`} onClick={onClose}>
              Annuler
            </button>
            <button type="button" className={`${primaryBtn} flex-[2]`} onClick={save}>
              <Save className="w-4 h-4" />
              Enregistrer
            </button>
          </div>
        )
      }
    >
      {message ? (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">{message}</p>
      ) : (
        <div className="space-y-5">
          <div>
            <label className={labelClass}>Étages (du haut vers le bas) et places par étage</label>
            <ul className="space-y-2">
              {shelves.map((count, i) => (
                <li key={i} className="flex items-center gap-2 rounded-xl border border-[#E8DDD2] px-3 py-2">
                  <span className="text-sm font-semibold flex-1">Étage {i + 1}</span>
                  <button type="button" className="w-8 h-8 rounded-full border border-[#E8DDD2] flex items-center justify-center" onClick={() => setShelf(i, count - 1)} aria-label="Une place de moins">
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-16 text-center text-sm">{count} place{count > 1 ? 's' : ''}</span>
                  <button type="button" className="w-8 h-8 rounded-full border border-[#E8DDD2] flex items-center justify-center" onClick={() => setShelf(i, count + 1)} aria-label="Une place de plus">
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#B8A99C] disabled:opacity-30"
                    disabled={shelves.length <= 1}
                    onClick={() => setShelves((prev) => prev.filter((_, j) => j !== i))}
                    aria-label="Supprimer cet étage"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className={`${secondaryBtn} w-full mt-2 !py-2 !text-xs`}
              disabled={shelves.length >= 12}
              onClick={() => setShelves((prev) => [...prev, prev[prev.length - 1] ?? 4])}
            >
              <Plus className="w-4 h-4" />
              Ajouter un étage
            </button>
            <p className="mt-1 text-[11px] text-[#7E6F65]">Total : {shelves.reduce((a, b) => a + b, 0)} places.</p>
          </div>

          <div>
            <label className={labelClass}>Prénoms pour les notes de dégustation</label>
            <div className="grid grid-cols-2 gap-2">
              <input className={inputClass} value={name1} onChange={(e) => setName1(e.target.value)} />
              <input className={inputClass} value={name2} onChange={(e) => setName2(e.target.value)} />
            </div>
          </div>

          <div>
            <label className={labelClass}>« Grande bouteille » à partir de (€)</label>
            <input className={inputClass} inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
            <p className="mt-1 text-[11px] text-[#7E6F65]">
              Un soir de semaine, l’app ne propose pas ces bouteilles, sauf si elles sont à boire vite. Sans prix ni valeur, un vin de garde réputé (grand cru…) compte comme grande bouteille.
            </p>
          </div>
        </div>
      )}
    </Sheet>
  );
};
