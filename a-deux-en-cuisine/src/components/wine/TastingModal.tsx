import React, { useRef, useState } from 'react';
import { Camera, Loader2, Save, Star } from 'lucide-react';
import type { Meal, Recipe } from '../../types';
import type { Bottle, Wine } from '../../types/wine';
import type { WineStore } from '../../hooks/useWine';
import { uploadWinePhoto } from '../../lib/image';
import { wineTitle } from '../../lib/wineRules';
import { Sheet, inputClass, labelClass, primaryBtn, secondaryBtn, todayIso } from './ui';

interface Props {
  store: WineStore;
  bottle: Bottle;
  wine: Wine;
  recipes: Recipe[];
  meals: Meal[];
  /** plat proposé (ex. celui saisi dans « Ce soir ») */
  defaultDish?: string;
  onClose: () => void;
}

const Stars: React.FC<{ value: number | null; onChange: (v: number | null) => void; label: string }> = ({ value, onChange, label }) => (
  <div className="flex items-center justify-between">
    <span className="text-sm font-semibold">{label}</span>
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-label={`${label} : ${n} sur 5`} onClick={() => onChange(value === n ? null : n)} className="p-0.5">
          <Star className={`w-7 h-7 ${value != null && n <= value ? 'fill-[#C65D3B] text-[#C65D3B]' : 'text-[#D9CDC2]'}`} />
        </button>
      ))}
    </div>
  </div>
);

/** Note de dégustation facultative après « J'ai ouvert celle-ci » */
export const TastingModal: React.FC<Props> = ({ store, bottle, wine, recipes, meals, defaultDish, onClose }) => {
  const [name1, name2] = store.fridge.person_names;
  const [date, setDate] = useState(todayIso());
  const [r1, setR1] = useState<number | null>(null);
  const [r2, setR2] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [guests, setGuests] = useState('');
  const [link, setLink] = useState(''); // 'recipe:<id>' | 'meal:<id>' | ''
  const [dish, setDish] = useState(defaultDish ?? '');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // repas prévus autour de la date choisie
  const nearbyMeals = meals.filter((m) => Math.abs(new Date(m.date).getTime() - new Date(date).getTime()) <= 2 * 86400000);

  const save = () => {
    const [kind, id] = link.split(':');
    const recipe = kind === 'recipe' ? recipes.find((r) => r.id === id) : undefined;
    const meal = kind === 'meal' ? meals.find((m) => m.id === id) : undefined;
    store.addTasting({
      id: crypto.randomUUID(),
      bottle_id: bottle.id,
      wine_id: wine.id,
      tasted_on: date || todayIso(),
      rating_1: r1,
      rating_2: r2,
      comment: comment.trim() || null,
      photo_url: photoUrl,
      guests: guests.trim() || null,
      recipe_id: recipe?.id ?? meal?.recipe_id ?? null,
      meal_id: meal?.id ?? null,
      dish: dish.trim() || recipe?.name || meal?.title || null,
      created_at: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <Sheet
      title="Note de dégustation"
      subtitle={`${wineTitle(wine)} · facultatif`}
      onClose={onClose}
      z="z-[60]"
      footer={
        <div className="flex gap-2">
          <button type="button" className={`${secondaryBtn} flex-1`} onClick={onClose}>
            Plus tard
          </button>
          <button type="button" className={`${primaryBtn} flex-[2]`} onClick={save} disabled={busy}>
            <Save className="w-4 h-4" />
            Enregistrer
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-[#E8DDD2] p-3 space-y-2">
          <Stars label={name1} value={r1} onChange={setR1} />
          <Stars label={name2} value={r2} onChange={setR2} />
        </div>
        <div>
          <label className={labelClass}>Commentaire</label>
          <textarea className={`${inputClass} min-h-[70px]`} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Nez, bouche, accord…" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Date</label>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Convives</label>
            <input className={inputClass} value={guests} onChange={(e) => setGuests(e.target.value)} placeholder="ex. Paul et Léa" />
          </div>
        </div>
        <div>
          <label className={labelClass}>Repas associé</label>
          <select className={inputClass} value={link} onChange={(e) => setLink(e.target.value)}>
            <option value="">— Aucun / plat libre —</option>
            {nearbyMeals.length > 0 && (
              <optgroup label="Repas du calendrier">
                {nearbyMeals.map((m) => (
                  <option key={m.id} value={`meal:${m.id}`}>
                    {new Date(m.date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })} {m.slot} · {m.title}
                  </option>
                ))}
              </optgroup>
            )}
            {recipes.length > 0 && (
              <optgroup label="Recettes">
                {recipes.map((r) => (
                  <option key={r.id} value={`recipe:${r.id}`}>
                    {r.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {!link && <input className={`${inputClass} mt-2`} value={dish} onChange={(e) => setDish(e.target.value)} placeholder="Plat (texte libre)" />}
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              setPhotoError(null);
              try {
                setPhotoUrl(await uploadWinePhoto(f, 'degustations'));
              } catch (err: any) {
                setPhotoError(err?.message || 'Envoi impossible');
              } finally {
                setBusy(false);
              }
            }}
          />
          <button type="button" className={`${secondaryBtn} w-full !text-xs`} onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            {photoUrl ? 'Photo ajoutée ✓ (changer)' : 'Ajouter une photo'}
          </button>
          {photoError && <p className="mt-1 text-[11px] text-red-600">{photoError}</p>}
        </div>
      </div>
    </Sheet>
  );
};
