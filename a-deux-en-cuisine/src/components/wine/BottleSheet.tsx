import React, { useState } from 'react';
import { BookmarkCheck, BookmarkPlus, ChevronDown, CopyPlus, MoveRight, Pencil, Star, Trash2, UtensilsCrossed, Wine as WineIcon, X } from 'lucide-react';
import type { Recipe } from '../../types';
import { pairingsForWine } from '../../lib/wineTonight';
import type { Bottle, Wine } from '../../types/wine';
import type { WineStore } from '../../hooks/useWine';
import { isActive } from '../../hooks/useWine';
import {
  COLOR_META,
  bottleValue,
  formatDecant,
  formatEuro,
  formatLocation,
  formatRange,
  formatTemp,
  latestValuation,
  maturityOf,
} from '../../lib/wineRules';
import { ColorDot, EstimatedBadge, MaturityBadge, Sheet, inputClass, labelClass, numOrNull, primaryBtn, secondaryBtn, todayIso } from './ui';

interface Props {
  store: WineStore;
  bottle: Bottle;
  onClose: () => void;
  onEdit: (wine: Wine) => void;
  onMove: (bottle: Bottle) => void;
  onOpened: (bottle: Bottle) => void;
  onAddSame: (wine: Wine) => void;
  recipes?: Recipe[];
}

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-baseline justify-between gap-3 py-1.5 border-b border-[#E8DDD2]/50 last:border-0">
    <span className="text-xs text-[#7E6F65] shrink-0">{label}</span>
    <span className="text-sm text-[#3E2C23] text-right">{children}</span>
  </div>
);

export const BottleSheet: React.FC<Props> = ({ store, bottle: initial, onClose, onEdit, onMove, onOpened, onAddSame, recipes = [] }) => {
  // on relit la bouteille dans le store pour suivre les modifications
  const bottle = store.bottles.find((b) => b.id === initial.id) ?? initial;
  const wine = store.wines.find((w) => w.id === bottle.wine_id);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [occasion, setOccasion] = useState(bottle.occasion ?? '');
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [pDate, setPDate] = useState(bottle.purchase_date ?? '');
  const [pPrice, setPPrice] = useState(bottle.purchase_price != null ? String(bottle.purchase_price) : '');
  const [pPlace, setPPlace] = useState(bottle.purchase_place ?? '');
  const [valOpen, setValOpen] = useState(false);
  const [vAmount, setVAmount] = useState('');
  const [vDate, setVDate] = useState(todayIso());
  const [vSource, setVSource] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pairOpen, setPairOpen] = useState(false);

  if (!wine) {
    return (
      <Sheet title="Bouteille introuvable" onClose={onClose}>
        <p className="text-sm text-[#7E6F65]">Cette bouteille a été supprimée.</p>
      </Sheet>
    );
  }

  const est = (f: string) => (wine.estimated_fields?.includes(f) ? <EstimatedBadge /> : null);
  const maturity = maturityOf(wine);
  const sameWine = store.bottles.filter((b) => b.wine_id === wine.id && isActive(b));
  const valuations = store.valuations.filter((v) => v.wine_id === wine.id).sort((a, b) => b.valued_on.localeCompare(a.valued_on));
  const latest = latestValuation(wine.id, store.valuations);
  const value = bottleValue(bottle, store.valuations);
  const tastings = store.tastings.filter((t) => t.wine_id === wine.id);
  const [name1, name2] = store.fridge.person_names;
  const isOpen = bottle.status === 'ouverte';

  const saveValuation = () => {
    const amount = numOrNull(vAmount);
    if (amount == null || amount < 0) return;
    store.addValuation({ id: crypto.randomUUID(), wine_id: wine.id, amount, valued_on: vDate || todayIso(), source: vSource.trim() || null, created_at: new Date().toISOString() });
    setVAmount('');
    setVSource('');
    setValOpen(false);
  };

  return (
    <Sheet
      title={
        <span className="flex items-center gap-2">
          <ColorDot color={wine.color} />
          {wine.name}
        </span>
      }
      subtitle={[wine.vintage ?? 'Non millésimé', wine.producer].filter(Boolean).join(' · ')}
      onClose={onClose}
      footer={
        isOpen ? (
          <p className="text-xs text-center text-[#7E6F65]">Bouteille ouverte le {new Date(bottle.opened_at || '').toLocaleDateString('fr-FR')}.</p>
        ) : (
          <div className="space-y-2">
            <button type="button" className={`${primaryBtn} w-full`} onClick={() => onOpened(bottle)}>
              <WineIcon className="w-4 h-4" />
              J’ai ouvert celle-ci
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={`${secondaryBtn} !text-xs`} onClick={() => onMove(bottle)}>
                <MoveRight className="w-4 h-4" />
                Déplacer
              </button>
              <button type="button" className={`${secondaryBtn} !text-xs`} onClick={() => onEdit(wine)}>
                <Pencil className="w-4 h-4" />
                Modifier la fiche
              </button>
            </div>
          </div>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex gap-3">
          {wine.photo_url && (
            <a href={wine.photo_url} target="_blank" rel="noreferrer" className="w-20 h-28 rounded-xl overflow-hidden border border-[#E8DDD2] shrink-0">
              <img src={wine.photo_url} alt="Étiquette" className="w-full h-full object-cover" />
            </a>
          )}
          <div className="flex-1 space-y-1.5">
            <MaturityBadge maturity={maturity} />
            <p className="text-sm font-semibold">{formatLocation(bottle)}</p>
            {bottle.status === 'reservee' && (
              <p className="text-xs text-[#C65D3B] font-semibold">Réservée{bottle.occasion ? ` : ${bottle.occasion}` : ''}</p>
            )}
            <p className="text-xs text-[#7E6F65]">
              {sameWine.length} bouteille{sameWine.length > 1 ? 's' : ''} de ce vin en stock
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8DDD2] px-3 py-1">
          <Row label="Appellation">{wine.appellation || '—'}{est('appellation')}</Row>
          <Row label="Région, pays">{[wine.region, wine.country].filter(Boolean).join(', ') || '—'}{est('region')}</Row>
          <Row label="Type">{COLOR_META[wine.color].label}{est('color')}</Row>
          <Row label="Cépages">{wine.grapes || '—'}{est('grapes')}</Row>
          <Row label="Format">{wine.format || '—'}{est('format')}</Row>
        </div>

        <div className="rounded-2xl border border-[#E8DDD2] px-3 py-1">
          <Row label="À boire">{formatRange(wine.drink_from, wine.drink_until)}{est('drink_from')}</Row>
          <Row label="Apogée">{formatRange(wine.peak_from, wine.peak_until)}{est('peak_from')}</Row>
          <Row label="Service">{formatTemp(wine)}{est('serve_temp_min')}</Row>
          <Row label="Carafage">{formatDecant(wine)}{est('decant_minutes')}</Row>
        </div>
        {wine.notes && <p className="text-sm italic text-[#7E6F65] whitespace-pre-line">{wine.notes}</p>}

        {/* Accord inversé */}
        <div className="rounded-2xl border border-[#E8DDD2] px-3 py-2">
          <button type="button" className="w-full flex items-center justify-between text-xs font-bold" onClick={() => setPairOpen((v) => !v)}>
            <span className="flex items-center gap-1.5">
              <UtensilsCrossed className="w-3.5 h-3.5 text-[#7A8B69]" />
              Avec quoi la boire ?
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${pairOpen ? 'rotate-180' : ''}`} />
          </button>
          {pairOpen && <ReversePairingList wine={wine} recipes={recipes} />}
        </div>

        {/* Achat */}
        <div className="rounded-2xl border border-[#E8DDD2] px-3 py-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold">Achat de cette bouteille</p>
            {!isOpen && (
              <button type="button" className="text-[11px] font-semibold text-[#C65D3B]" onClick={() => setPurchaseOpen((v) => !v)}>
                {purchaseOpen ? 'Fermer' : 'Modifier'}
              </button>
            )}
          </div>
          {purchaseOpen ? (
            <div className="mt-2 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelClass}>Date</label>
                  <input type="date" className={inputClass} value={pDate} onChange={(e) => setPDate(e.target.value)} />
                </div>
                <div>
                  <label className={labelClass}>Prix (€)</label>
                  <input className={inputClass} inputMode="decimal" value={pPrice} onChange={(e) => setPPrice(e.target.value)} />
                </div>
              </div>
              <input className={inputClass} placeholder="Lieu d’achat" value={pPlace} onChange={(e) => setPPlace(e.target.value)} />
              <button
                type="button"
                className={`${primaryBtn} w-full !py-2 !text-xs`}
                onClick={() => {
                  store.updateBottle(bottle.id, { purchase_date: pDate || null, purchase_price: numOrNull(pPrice), purchase_place: pPlace.trim() || null });
                  setPurchaseOpen(false);
                }}
              >
                Enregistrer
              </button>
            </div>
          ) : (
            <p className="mt-1 text-sm">
              {bottle.purchase_date ? new Date(bottle.purchase_date).toLocaleDateString('fr-FR') : 'Date inconnue'} ·{' '}
              {bottle.purchase_price != null ? formatEuro(bottle.purchase_price) : 'prix non renseigné'}
              {bottle.purchase_place ? ` · ${bottle.purchase_place}` : ''}
            </p>
          )}
        </div>

        {/* Valeur estimée (historique) */}
        <div className="rounded-2xl border border-[#E8DDD2] px-3 py-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold">Valeur estimée par bouteille</p>
            <button type="button" className="text-[11px] font-semibold text-[#C65D3B]" onClick={() => setValOpen((v) => !v)}>
              {valOpen ? 'Fermer' : 'Ajouter'}
            </button>
          </div>
          <p className="mt-1 text-sm">
            {latest ? (
              <>
                <strong>{formatEuro(latest.amount)}</strong>{' '}
                <span className="text-xs text-[#7E6F65]">
                  le {new Date(latest.valued_on).toLocaleDateString('fr-FR')}
                  {latest.source ? ` · ${latest.source}` : ''}
                </span>
              </>
            ) : (
              <span className="text-[#7E6F65]">Non estimé{value != null ? ` (prix d’achat : ${formatEuro(value)})` : ''}</span>
            )}
          </p>
          {valOpen && (
            <div className="mt-2 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input className={inputClass} inputMode="decimal" placeholder="Montant €" value={vAmount} onChange={(e) => setVAmount(e.target.value)} />
                <input type="date" className={inputClass} value={vDate} onChange={(e) => setVDate(e.target.value)} />
              </div>
              <input className={inputClass} placeholder="Source (caviste, site, cote…)" value={vSource} onChange={(e) => setVSource(e.target.value)} />
              <button type="button" className={`${primaryBtn} w-full !py-2 !text-xs`} disabled={numOrNull(vAmount) == null} onClick={saveValuation}>
                Enregistrer l’estimation
              </button>
            </div>
          )}
          {valuations.length > 1 && (
            <ul className="mt-2 space-y-1">
              {valuations.map((v) => (
                <li key={v.id} className="flex items-center justify-between text-xs text-[#7E6F65]">
                  <span>
                    {new Date(v.valued_on).toLocaleDateString('fr-FR')} · {formatEuro(v.amount)}
                    {v.source ? ` · ${v.source}` : ''}
                  </span>
                  <button type="button" aria-label="Supprimer cette estimation" onClick={() => store.deleteValuation(v.id)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Réservation */}
        {!isOpen && (
          <div className="rounded-2xl border border-[#E8DDD2] px-3 py-2">
            {bottle.status === 'reservee' ? (
              <button
                type="button"
                className="w-full flex items-center justify-center gap-1.5 text-sm font-semibold text-[#7E6F65]"
                onClick={() => store.updateBottle(bottle.id, { status: 'en_cave', occasion: null })}
              >
                <BookmarkCheck className="w-4 h-4" />
                Annuler la réservation
              </button>
            ) : reserveOpen ? (
              <div className="space-y-2">
                <input className={inputClass} placeholder="Occasion (ex. anniversaire de Mathilde)" value={occasion} onChange={(e) => setOccasion(e.target.value)} />
                <button
                  type="button"
                  className={`${primaryBtn} w-full !py-2 !text-xs`}
                  onClick={() => {
                    store.updateBottle(bottle.id, { status: 'reservee', occasion: occasion.trim() || null });
                    setReserveOpen(false);
                  }}
                >
                  Réserver cette bouteille
                </button>
              </div>
            ) : (
              <button type="button" className="w-full flex items-center justify-center gap-1.5 text-sm font-semibold text-[#7E6F65]" onClick={() => setReserveOpen(true)}>
                <BookmarkPlus className="w-4 h-4" />
                Réserver pour une occasion
              </button>
            )}
          </div>
        )}

        {tastings.length > 0 && (
          <div className="rounded-2xl border border-[#E8DDD2] px-3 py-2">
            <p className="text-xs font-bold mb-1">Dégustations</p>
            <ul className="space-y-2">
              {tastings.map((t) => (
                <li key={t.id} className="text-xs text-[#3E2C23]">
                  <span className="text-[#7E6F65]">{new Date(t.tasted_on).toLocaleDateString('fr-FR')}</span>
                  {t.rating_1 != null && (
                    <span className="ml-2 inline-flex items-center gap-0.5">
                      {name1} {t.rating_1}
                      <Star className="w-3 h-3 fill-[#C65D3B] text-[#C65D3B]" />
                    </span>
                  )}
                  {t.rating_2 != null && (
                    <span className="ml-2 inline-flex items-center gap-0.5">
                      {name2} {t.rating_2}
                      <Star className="w-3 h-3 fill-[#C65D3B] text-[#C65D3B]" />
                    </span>
                  )}
                  {t.dish && <span className="ml-2 italic">avec {t.dish}</span>}
                  {t.comment && <p className="mt-0.5 text-[#7E6F65]">{t.comment}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button type="button" className={`${secondaryBtn} !text-xs`} onClick={() => onAddSame(wine)}>
            <CopyPlus className="w-4 h-4" />
            Ajouter des bouteilles identiques
          </button>
          {confirmDelete ? (
            <div className="flex gap-2">
              <button type="button" className={`${secondaryBtn} flex-1 !text-xs`} onClick={() => setConfirmDelete(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold"
                onClick={() => {
                  if (sameWine.length <= 1 && store.bottles.filter((b) => b.wine_id === wine.id).length <= 1) store.deleteWine(wine.id);
                  else store.deleteBottle(bottle.id);
                  onClose();
                }}
              >
                <Trash2 className="w-4 h-4" />
                Supprimer définitivement
              </button>
            </div>
          ) : (
            <button type="button" className="inline-flex items-center justify-center gap-1.5 text-xs text-red-600 py-1" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="w-3.5 h-3.5" />
              Supprimer cette bouteille (erreur de saisie)
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
};

const ReversePairingList: React.FC<{ wine: Wine; recipes: Recipe[] }> = ({ wine, recipes }) => {
  const { dishes, recipes: matches } = pairingsForWine(wine, recipes);
  return (
    <div className="mt-2 space-y-2">
      {dishes.length === 0 ? (
        <p className="text-xs text-[#7E6F65]">Pas d’accord type connu pour ce vin : fiez-vous à vos envies.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {dishes.map((d) => (
            <span
              key={d.label}
              className={`px-2 py-0.5 rounded-full border text-[11px] ${d.strong ? 'border-[#7A8B69] bg-[#EFF3ED] text-[#4A633F] font-semibold' : 'border-[#E8DDD2] text-[#7E6F65]'}`}
            >
              {d.label}
            </span>
          ))}
        </div>
      )}
      <div>
        <p className="text-[11px] font-semibold text-[#3E2C23]">Dans vos recettes</p>
        {matches.length === 0 ? (
          <p className="text-[11px] text-[#7E6F65]">Aucune de vos recettes ne s’accorde clairement avec ce vin.</p>
        ) : (
          <ul className="mt-1 space-y-0.5">
            {matches.map((m) => (
              <li key={m.recipe.id} className="text-xs flex items-center justify-between gap-2">
                <span className="truncate">{m.recipe.name}</span>
                <span className={`text-[10px] shrink-0 ${m.strong ? 'text-[#4A633F] font-semibold' : 'text-[#7E6F65]'}`}>{m.strong ? 'très bon accord' : 'bon accord'}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
