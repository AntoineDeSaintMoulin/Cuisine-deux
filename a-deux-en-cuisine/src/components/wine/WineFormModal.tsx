import React, { useRef, useState } from 'react';
import { Camera, Loader2, Minus, Plus, Save, Wand2 } from 'lucide-react';
import { WINE_COLORS, type Bottle, type Wine, type WineColor } from '../../types/wine';
import { COLOR_META, ESTIMABLE_FIELDS, estimateWine } from '../../lib/wineRules';
import { uploadWinePhoto } from '../../lib/image';
import { ColorDot, EstimatedBadge, Sheet, inputClass, labelClass, numOrNull, primaryBtn, secondaryBtn, todayIso } from './ui';

type NumField = 'vintage' | 'drink_from' | 'peak_from' | 'peak_until' | 'drink_until' | 'serve_temp_min' | 'serve_temp_max' | 'decant_minutes';
type TextField = 'name' | 'producer' | 'appellation' | 'region' | 'country' | 'grapes' | 'format' | 'notes';

export interface NewBottleInfo {
  template: Omit<Bottle, 'id' | 'wine_id' | 'shelf' | 'slot'>;
  quantity: number;
  placeInFridge: boolean;
}

interface Props {
  wine?: Wine; // absent = création
  freeSlotCount: number;
  onClose: () => void;
  onSave: (wine: Wine, bottles?: NewBottleInfo) => void;
}

const str = (v: unknown) => (v == null ? '' : String(v));

export const WineFormModal: React.FC<Props> = ({ wine, freeSlotCount, onClose, onSave }) => {
  const isNew = !wine;
  const [text, setText] = useState<Record<TextField, string>>({
    name: str(wine?.name),
    producer: str(wine?.producer),
    appellation: str(wine?.appellation),
    region: str(wine?.region),
    country: str(wine?.country ?? (isNew ? 'France' : '')),
    grapes: str(wine?.grapes),
    format: str(wine?.format ?? (isNew ? '75 cl' : '')),
    notes: str(wine?.notes),
  });
  const [nums, setNums] = useState<Record<NumField, string>>({
    vintage: str(wine?.vintage),
    drink_from: str(wine?.drink_from),
    peak_from: str(wine?.peak_from),
    peak_until: str(wine?.peak_until),
    drink_until: str(wine?.drink_until),
    serve_temp_min: str(wine?.serve_temp_min),
    serve_temp_max: str(wine?.serve_temp_max),
    decant_minutes: str(wine?.decant_minutes),
  });
  const [noVintage, setNoVintage] = useState(!isNew && wine?.vintage == null);
  const [color, setColor] = useState<WineColor>(wine?.color ?? 'rouge');
  const [estimated, setEstimated] = useState<string[]>(wine?.estimated_fields ?? []);
  const [photoUrl, setPhotoUrl] = useState<string | null>(wine?.photo_url ?? null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [estimateInfo, setEstimateInfo] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Bouteilles (création seulement)
  const [quantity, setQuantity] = useState(1);
  const [purchaseDate, setPurchaseDate] = useState(todayIso());
  const [purchasePrice, setPurchasePrice] = useState('');
  const [purchasePlace, setPurchasePlace] = useState('');
  const [placeInFridge, setPlaceInFridge] = useState(true);

  const unmark = (field: string) => setEstimated((prev) => prev.filter((f) => f !== field));
  const setTextField = (f: TextField, v: string) => {
    setText((p) => ({ ...p, [f]: v }));
    unmark(f);
  };
  const setNumField = (f: NumField, v: string) => {
    setNums((p) => ({ ...p, [f]: v }));
    unmark(f);
  };

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      setPhotoUrl(await uploadWinePhoto(file, 'etiquettes'));
    } catch (e: any) {
      setPhotoError(e?.message || 'Photo illisible ou envoi impossible. Vous pouvez enregistrer sans photo.');
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  /** Remplit les champs vides (dates, température, carafage) avec les règles de l'app */
  const runEstimate = () => {
    const vintage = noVintage ? null : numOrNull(nums.vintage);
    const baseYear = purchaseDate ? Number(purchaseDate.slice(0, 4)) : new Date().getFullYear();
    const est = estimateWine({ color, appellation: text.appellation, name: text.name, region: text.region, grapes: text.grapes, vintage }, baseYear);
    const filled: string[] = [];
    const next = { ...nums };
    for (const f of ESTIMABLE_FIELDS) {
      if (!next[f].trim() && est[f] != null) {
        next[f] = String(est[f]);
        filled.push(f);
      }
    }
    setNums(next);
    setEstimated((prev) => Array.from(new Set([...prev, ...filled])));
    setEstimateInfo(
      filled.length
        ? `${filled.length} champ(s) estimé(s) d'après la couleur, l'appellation et le millésime. Vérifiez-les.`
        : 'Rien à estimer : videz un champ pour le recalculer.'
    );
  };

  const canSave = text.name.trim().length > 0 && !photoBusy;

  const handleSave = () => {
    if (!canSave) return;
    const t = (v: string) => (v.trim() ? v.trim() : null);
    const result: Wine = {
      ...(wine || {}),
      id: wine?.id ?? crypto.randomUUID(),
      name: text.name.trim(),
      producer: t(text.producer),
      vintage: noVintage ? null : numOrNull(nums.vintage),
      appellation: t(text.appellation),
      region: t(text.region),
      country: t(text.country),
      color,
      grapes: t(text.grapes),
      format: t(text.format),
      photo_url: photoUrl,
      drink_from: numOrNull(nums.drink_from),
      peak_from: numOrNull(nums.peak_from),
      peak_until: numOrNull(nums.peak_until),
      drink_until: numOrNull(nums.drink_until),
      serve_temp_min: numOrNull(nums.serve_temp_min),
      serve_temp_max: numOrNull(nums.serve_temp_max),
      decant_minutes: numOrNull(nums.decant_minutes),
      notes: t(text.notes),
      estimated_fields: estimated.filter((f) => {
        const v = (nums as Record<string, string>)[f] ?? (text as Record<string, string>)[f];
        return v != null && String(v).trim() !== '';
      }),
      created_at: wine?.created_at ?? new Date().toISOString(),
    };
    onSave(
      result,
      isNew
        ? {
            template: {
              status: 'en_cave',
              purchase_date: purchaseDate || null,
              purchase_price: numOrNull(purchasePrice),
              purchase_place: t(purchasePlace),
              occasion: null,
              opened_at: null,
            },
            quantity,
            placeInFridge,
          }
        : undefined
    );
  };

  const est = (f: string) => (estimated.includes(f) ? <EstimatedBadge /> : null);

  const textInput = (f: TextField, label: string, placeholder = '') => (
    <div>
      <label className={labelClass}>
        {label}
        {est(f)}
      </label>
      <input className={inputClass} value={text[f]} placeholder={placeholder} onChange={(e) => setTextField(f, e.target.value)} />
    </div>
  );

  const numInput = (f: NumField, label: string, placeholder = '') => (
    <div>
      <label className={labelClass}>
        {label}
        {est(f)}
      </label>
      <input className={inputClass} inputMode="numeric" value={nums[f]} placeholder={placeholder} onChange={(e) => setNumField(f, e.target.value)} />
    </div>
  );

  const outside = placeInFridge ? Math.max(0, quantity - freeSlotCount) : quantity;

  return (
    <Sheet
      title={isNew ? 'Ajouter un vin' : 'Modifier la fiche'}
      subtitle={isNew ? 'Saisissez ce qui est écrit sur l’étiquette. Laissez vide ce que vous ne savez pas.' : undefined}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" className={`${secondaryBtn} flex-1`} onClick={onClose}>
            Annuler
          </button>
          <button type="button" className={`${primaryBtn} flex-[2]`} disabled={!canSave} onClick={handleSave}>
            <Save className="w-4 h-4" />
            {isNew ? `Enregistrer ${quantity > 1 ? `${quantity} bouteilles` : 'la bouteille'}` : 'Enregistrer'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Photo */}
        <div className="flex items-center gap-3">
          <div className="w-20 h-24 rounded-xl border border-[#E8DDD2] bg-[#FBF6EE] overflow-hidden flex items-center justify-center shrink-0">
            {photoBusy ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#C65D3B]" />
            ) : photoUrl ? (
              <img src={photoUrl} alt="Étiquette" className="w-full h-full object-cover" />
            ) : (
              <Camera className="w-6 h-6 text-[#B8A99C]" />
            )}
          </div>
          <div className="flex-1 space-y-1.5">
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0])} />
            <button type="button" className={`${secondaryBtn} w-full !py-2 !text-xs`} onClick={() => fileRef.current?.click()} disabled={photoBusy}>
              <Camera className="w-4 h-4" />
              {photoUrl ? 'Changer la photo' : 'Photo de l’étiquette'}
            </button>
            {photoUrl && (
              <button type="button" className="text-[11px] text-[#7E6F65] underline" onClick={() => setPhotoUrl(null)}>
                Retirer la photo
              </button>
            )}
            {photoError && <p className="text-[11px] text-red-600">{photoError}</p>}
          </div>
        </div>

        {textInput('name', 'Nom du vin *', 'ex. Château La Sablière')}
        {textInput('producer', 'Domaine / producteur')}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Millésime{est('vintage')}</label>
            <input
              className={inputClass}
              inputMode="numeric"
              value={noVintage ? '' : nums.vintage}
              placeholder={noVintage ? 'Non millésimé' : 'ex. 2020'}
              disabled={noVintage}
              onChange={(e) => setNumField('vintage', e.target.value)}
            />
            <label className="mt-1 flex items-center gap-1.5 text-[11px] text-[#7E6F65]">
              <input type="checkbox" checked={noVintage} onChange={(e) => setNoVintage(e.target.checked)} />
              Non millésimé
            </label>
          </div>
          {textInput('format', 'Format', '75 cl')}
        </div>

        <div>
          <label className={labelClass}>Couleur / type</label>
          <div className="flex flex-wrap gap-1.5">
            {WINE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setColor(c);
                  unmark('color');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-semibold transition ${
                  color === c ? 'border-[#C65D3B] bg-[#F9EDE8] text-[#C65D3B]' : 'border-[#E8DDD2] bg-white text-[#7E6F65]'
                }`}
              >
                <ColorDot color={c} className="w-2.5 h-2.5" />
                {COLOR_META[c].label}
              </button>
            ))}
            {est('color')}
          </div>
        </div>

        {textInput('appellation', 'Appellation', 'ex. Saint-Émilion Grand Cru')}
        <div className="grid grid-cols-2 gap-3">
          {textInput('region', 'Région', 'ex. Bordeaux')}
          {textInput('country', 'Pays')}
        </div>
        {textInput('grapes', 'Cépages', 'ex. Merlot, Cabernet franc')}

        {/* Dégustation */}
        <div className="rounded-2xl border border-[#E8DDD2] bg-[#FBF6EE]/60 p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#3E2C23]">Quand le boire</p>
            <button type="button" onClick={runEstimate} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFFDF9] border border-[#E8DDD2] text-[11px] font-semibold text-[#C65D3B]">
              <Wand2 className="w-3.5 h-3.5" />
              Estimer les champs vides
            </button>
          </div>
          {estimateInfo && <p className="text-[11px] text-[#7E6F65]">{estimateInfo}</p>}
          <div className="grid grid-cols-2 gap-3">
            {numInput('drink_from', 'À boire dès', 'année')}
            {numInput('drink_until', 'Jusqu’à', 'année')}
            {numInput('peak_from', 'Apogée dès', 'année')}
            {numInput('peak_until', 'Apogée jusqu’à', 'année')}
            {numInput('serve_temp_min', 'Temp. min (°C)')}
            {numInput('serve_temp_max', 'Temp. max (°C)')}
          </div>
          {numInput('decant_minutes', 'Carafage (minutes, 0 = non)')}
        </div>

        <div>
          <label className={labelClass}>Notes</label>
          <textarea className={`${inputClass} min-h-[64px]`} value={text.notes} onChange={(e) => setTextField('notes', e.target.value)} />
        </div>

        {isNew && (
          <div className="rounded-2xl border border-[#E8DDD2] p-3 space-y-3">
            <p className="text-xs font-bold text-[#3E2C23]">Bouteilles</p>
            <div className="flex items-center justify-between">
              <span className="text-sm text-[#3E2C23]">Nombre de bouteilles identiques</span>
              <div className="flex items-center gap-2">
                <button type="button" className="w-8 h-8 rounded-full border border-[#E8DDD2] flex items-center justify-center" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="Moins">
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-6 text-center font-bold">{quantity}</span>
                <button type="button" className="w-8 h-8 rounded-full border border-[#E8DDD2] flex items-center justify-center" onClick={() => setQuantity((q) => Math.min(48, q + 1))} aria-label="Plus">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Date d’achat</label>
                <input type="date" className={inputClass} value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Prix / bouteille (€)</label>
                <input className={inputClass} inputMode="decimal" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Lieu d’achat</label>
              <input className={inputClass} value={purchasePlace} placeholder="ex. caviste, salon, domaine" onChange={(e) => setPurchasePlace(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm text-[#3E2C23]">
              <input type="checkbox" checked={placeInFridge} onChange={(e) => setPlaceInFridge(e.target.checked)} />
              Ranger dans le frigo ({freeSlotCount} place{freeSlotCount > 1 ? 's' : ''} libre{freeSlotCount > 1 ? 's' : ''})
            </label>
            {outside > 0 && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5">
                {placeInFridge
                  ? `Frigo plein : ${outside} bouteille${outside > 1 ? 's seront rangées' : ' sera rangée'} « hors frigo ».`
                  : `${outside} bouteille${outside > 1 ? 's' : ''} « hors frigo ».`}
              </p>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
};
