import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BarChart3, BellRing, BookOpen, ChevronDown, Grid3x3, Info, List, Minus, Plus, Settings2, Share2, Sparkles, Star, Undo2, Wine as WineIcon, X } from 'lucide-react';
import type { Meal, Recipe } from '../../types';
import type { Bottle, Wine } from '../../types/wine';
import type { WineStore } from '../../hooks/useWine';
import { isActive } from '../../hooks/useWine';
import { maturityOf, wineTitle } from '../../lib/wineRules';
import { FridgeMap } from './FridgeMap';
import { BottleSheet } from './BottleSheet';
import { WineFormModal } from './WineFormModal';
import { WineList } from './WineList';
import { TonightModal } from './TonightModal';
import { TastingModal } from './TastingModal';
import { FridgeSettingsModal } from './FridgeSettingsModal';
import { CellarView } from './CellarView';
import { JournalView } from './JournalView';
import { GuestLinksModal } from './GuestLinksModal';
import { wineAlerts, type WineAlert } from '../../lib/wineStats';
import { ColorDot, MaturityBadge, Sheet, inputClass, labelClass, numOrNull, primaryBtn, secondaryBtn, todayIso } from './ui';

interface Props {
  store: WineStore;
  recipes: Recipe[];
  meals: Meal[];
}

type View = 'frigo' | 'liste' | 'cave' | 'journal';

const VIEWS: { id: View; label: string; icon: React.ElementType }[] = [
  { id: 'frigo', label: 'Frigo', icon: Grid3x3 },
  { id: 'liste', label: 'Liste', icon: List },
  { id: 'cave', label: 'Cave', icon: BarChart3 },
  { id: 'journal', label: 'Journal', icon: BookOpen },
];

type Toast = { bottleId: string; previous: NonNullable<ReturnType<WineStore['openBottle']>>; label: string; dish?: string };

export const WineTab: React.FC<Props> = ({ store, recipes, meals }) => {
  const [view, setView] = useState<View>('frigo');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [guestOpen, setGuestOpen] = useState(false);
  const [selected, setSelected] = useState<Bottle | null>(null);
  const [form, setForm] = useState<{ wine?: Wine; preferred?: { shelf: number; slot: number } } | null>(null);
  const [addSame, setAddSame] = useState<Wine | null>(null);
  const [moving, setMoving] = useState<Bottle | null>(null);
  const [emptySlot, setEmptySlot] = useState<{ shelf: number; slot: number } | null>(null);
  const [tonightOpen, setTonightOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tasting, setTasting] = useState<{ bottle: Bottle; dish?: string } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  if (store.tablesMissing) return <SetupNeeded onRetry={store.reload} />;

  const active = store.bottles.filter(isActive);
  const outside = active.filter((b) => b.shelf == null || b.slot == null);
  const totalSlots = store.fridge.shelves.reduce((a, b) => a + b, 0);
  const freeCount = store.freeSlots().length;
  const wineById = new Map(store.wines.map((w) => [w.id, w]));
  const alerts = wineAlerts(store, freeCount);
  const urgentAlerts = alerts.filter((a) => a.tone === 'urgent');

  const onAlertAction = (a: WineAlert) => {
    if (a.action === 'noter') setView('journal');
    else if (a.action === 'reservees') setView('cave');
    else if (a.action === 'reglages') setSettingsOpen(true);
    else if (a.bottles?.length === 1) setSelected(a.bottles[0]);
    else setView('liste');
    setAlertsOpen(false);
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  /** « J'ai ouvert celle-ci » : libère la place, propose d'annuler ou de noter */
  const handleOpened = (bottle: Bottle, dish?: string) => {
    const previous = store.openBottle(bottle.id);
    if (!previous) return;
    const wine = wineById.get(bottle.wine_id);
    setSelected(null);
    setTonightOpen(false);
    setMoving(null);
    clearTimeout(toastTimer.current);
    setToast({ bottleId: bottle.id, previous, label: wine ? wineTitle(wine) : 'Bouteille', dish });
    toastTimer.current = setTimeout(() => setToast(null), 12000);
  };

  const handleTapSlot = (shelf: number, slot: number, bottle: Bottle | undefined) => {
    if (moving) {
      if (bottle?.id !== moving.id) store.moveBottle(moving.id, shelf, slot);
      setMoving(null);
      return;
    }
    if (bottle) setSelected(bottle);
    else if (outside.length > 0) setEmptySlot({ shelf, slot });
    else setForm({ preferred: { shelf, slot } });
  };

  return (
    <div className="pb-28 max-w-2xl mx-auto px-4 pt-3 space-y-4">
      {/* En-tête */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-serif font-bold text-[#3E2C23]">Frigo à vin</h2>
          <p className="text-xs text-[#7E6F65]">
            {active.length} bouteille{active.length > 1 ? 's' : ''} · {freeCount} place{freeCount > 1 ? 's' : ''} libre{freeCount > 1 ? 's' : ''} sur {totalSlots}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setGuestOpen(true)} aria-label="Carte des vins pour les invités" className="p-2 rounded-xl border border-[#E8DDD2] bg-[#FFFDF9] text-[#7E6F65]">
            <Share2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setSettingsOpen(true)} aria-label="Réglages du frigo" className="p-2 rounded-xl border border-[#E8DDD2] bg-[#FFFDF9] text-[#7E6F65]">
            <Settings2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setForm({})} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C65D3B] text-white text-xs font-semibold hover:bg-[#AF4F30] transition shadow-xs active:scale-95">
            <Plus className="w-4 h-4" />
            Ajouter
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setTonightOpen(true)}
        className="w-full rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] px-4 py-3.5 flex items-center gap-3 text-left shadow-xs hover:bg-[#F9EDE8] transition"
      >
        <span className="w-10 h-10 rounded-full bg-[#F9EDE8] text-[#C65D3B] flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </span>
        <span>
          <span className="block font-serif font-bold text-[#3E2C23]">Qu’est-ce que j’ouvre ce soir ?</span>
          <span className="block text-xs text-[#7E6F65]">Selon le plat, la maturité et l’occasion</span>
        </span>
      </button>

      {/* Alertes */}
      {alerts.length > 0 && (
        <div className={`rounded-2xl border px-3 py-2 text-xs ${urgentAlerts.length ? 'border-red-200 bg-red-50 text-red-800' : 'border-[#E8DDD2] bg-[#FFFDF9] text-[#3E2C23]'}`}>
          <button type="button" onClick={() => setAlertsOpen((v) => !v)} className="w-full flex items-start gap-2 text-left">
            {urgentAlerts.length ? <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> : <BellRing className="w-4 h-4 shrink-0 mt-0.5 text-[#C65D3B]" />}
            <span className="flex-1">
              <span className="font-semibold">{(urgentAlerts[0] || alerts[0]).title}</span>
              {(urgentAlerts[0] || alerts[0]).detail && <span className="block opacity-80">{(urgentAlerts[0] || alerts[0]).detail}</span>}
            </span>
            {alerts.length > 1 && (
              <span className="shrink-0 flex items-center gap-0.5 font-semibold">
                +{alerts.length - 1}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${alertsOpen ? 'rotate-180' : ''}`} />
              </span>
            )}
          </button>
          {alertsOpen && (
            <ul className="mt-2 space-y-1.5 border-t border-current/10 pt-2">
              {alerts.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onAlertAction(a)} className="w-full flex items-start gap-2 text-left rounded-lg bg-white/70 px-2 py-1.5 text-[#3E2C23]">
                    {a.tone === 'urgent' ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-700" />
                    ) : a.tone === 'warning' ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
                    ) : (
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#7A8B69]" />
                    )}
                    <span className="flex-1">
                      <span className="block font-semibold">{a.title}</span>
                      {a.detail && <span className="block text-[#7E6F65]">{a.detail}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Vue */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#E8DDD2]/50">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold transition ${view === id ? 'bg-[#FFFDF9] text-[#3E2C23] shadow-xs' : 'text-[#7E6F65]'}`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {view === 'frigo' ? (
        <>
          {moving && (
            <div className="sticky top-16 z-20 rounded-2xl bg-[#F5C04A] text-[#3E2C23] px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 shadow-md">
              <span>Touchez la nouvelle place de « {wineById.get(moving.wine_id)?.name} ». Une place occupée : les deux bouteilles s’échangent.</span>
              <button type="button" className="shrink-0 px-2 py-1 rounded-lg bg-white/70" onClick={() => setMoving(null)}>
                Annuler
              </button>
            </div>
          )}
          {active.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#E8DDD2] bg-[#FFFDF9] p-4 text-center">
              <WineIcon className="w-8 h-8 mx-auto text-[#C9BBAE]" />
              <p className="mt-2 text-sm font-semibold">Le frigo est vide</p>
              <p className="text-xs text-[#7E6F65]">Touchez une place ou « Ajouter » pour enregistrer une bouteille.</p>
            </div>
          )}
          <FridgeMap fridge={store.fridge} bottles={store.bottles} wines={store.wines} moving={moving} onTapSlot={handleTapSlot} />
          {freeCount === 0 && <p className="text-xs text-center text-amber-700">Le frigo est plein : les nouvelles bouteilles seront rangées « hors frigo ».</p>}

          {outside.length > 0 && (
            <div className="rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#7E6F65] mb-2">Hors frigo ({outside.length})</p>
              <ul className="space-y-1.5">
                {outside.map((b) => {
                  const w = wineById.get(b.wine_id);
                  if (!w) return null;
                  return (
                    <li key={b.id} className="flex items-center gap-2">
                      <button type="button" onClick={() => (moving ? undefined : setSelected(b))} className="flex-1 flex items-center gap-2 text-left text-sm min-w-0">
                        <ColorDot color={w.color} />
                        <span className="truncate">{wineTitle(w)}</span>
                        {b.status === 'reservee' && <span className="text-[10px] text-[#C65D3B] font-semibold">réservée</span>}
                      </button>
                      {freeCount > 0 && !moving && (
                        <button type="button" className="text-[11px] font-semibold text-[#C65D3B] shrink-0" onClick={() => setMoving(b)}>
                          Ranger
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {moving && moving.slot != null && (
            <button type="button" className={`${secondaryBtn} w-full !text-xs`} onClick={() => { store.moveBottle(moving.id, null, null); setMoving(null); }}>
              Sortir du frigo (hors frigo)
            </button>
          )}
        </>
      ) : (
        view === 'liste' ? (
          <WineList store={store} onShowBottle={setSelected} />
        ) : view === 'cave' ? (
          <CellarView store={store} onShowBottle={setSelected} />
        ) : (
          <JournalView store={store} onRate={(b) => setTasting({ bottle: b })} />
        )
      )}

      {/* Fenêtres */}
      {selected && (
        <BottleSheet
          store={store}
          bottle={selected}
          onClose={() => setSelected(null)}
          onEdit={(wine) => { setSelected(null); setForm({ wine }); }}
          onMove={(b) => { setSelected(null); setView('frigo'); setMoving(b); }}
          onOpened={(b) => handleOpened(b)}
          onAddSame={(wine) => { setSelected(null); setAddSame(wine); }}
          recipes={recipes}
        />
      )}

      {form && (
        <WineFormModal
          wine={form.wine}
          freeSlotCount={freeCount}
          onClose={() => setForm(null)}
          onSave={(wine, bottles) => {
            if (form.wine) store.updateWine(wine.id, wine);
            else if (bottles) {
              const out = store.addWine(wine, bottles.template, bottles.quantity, bottles.placeInFridge, form.preferred);
              if (bottles.placeInFridge && out > 0) showNotice(`Frigo plein : ${out} bouteille(s) rangée(s) « hors frigo ».`);
            }
            setForm(null);
          }}
        />
      )}

      {addSame && (
        <AddSameModal
          wine={addSame}
          freeCount={freeCount}
          onClose={() => setAddSame(null)}
          onSave={(template, qty, place) => {
            const out = store.addBottles(addSame.id, template, qty, place);
            if (place && out > 0) showNotice(`Frigo plein : ${out} bouteille(s) rangée(s) « hors frigo ».`);
            setAddSame(null);
          }}
        />
      )}

      {emptySlot && (
        <Sheet title={`Étage ${emptySlot.shelf}, place ${emptySlot.slot}`} subtitle="Place libre" onClose={() => setEmptySlot(null)}>
          <div className="space-y-3">
            <button type="button" className={`${primaryBtn} w-full`} onClick={() => { setForm({ preferred: emptySlot }); setEmptySlot(null); }}>
              <Plus className="w-4 h-4" />
              Ajouter un nouveau vin ici
            </button>
            <p className="text-xs font-bold uppercase tracking-wider text-[#7E6F65]">Ou ranger une bouteille hors frigo</p>
            <ul className="space-y-1.5">
              {outside.map((b) => {
                const w = wineById.get(b.wine_id);
                if (!w) return null;
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => { store.moveBottle(b.id, emptySlot.shelf, emptySlot.slot); setEmptySlot(null); }}
                      className="w-full flex items-center gap-2 rounded-xl border border-[#E8DDD2] px-3 py-2 text-left text-sm hover:bg-[#FBF6EE]"
                    >
                      <ColorDot color={w.color} />
                      <span className="flex-1 truncate">{wineTitle(w)}</span>
                      <MaturityBadge maturity={maturityOf(w)} small />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </Sheet>
      )}

      {tonightOpen && (
        <TonightModal
          store={store}
          recipes={recipes}
          meals={meals}
          onClose={() => setTonightOpen(false)}
          onShowBottle={(b) => setSelected(b)}
          onOpened={(b, dish) => handleOpened(b, dish)}
        />
      )}

      {guestOpen && <GuestLinksModal onClose={() => setGuestOpen(false)} />}

      {settingsOpen && <FridgeSettingsModal fridge={store.fridge} onClose={() => setSettingsOpen(false)} onSave={store.saveFridge} />}

      {tasting && wineById.get(tasting.bottle.wine_id) && (
        <TastingModal
          store={store}
          bottle={tasting.bottle}
          wine={wineById.get(tasting.bottle.wine_id)!}
          recipes={recipes}
          meals={meals}
          defaultDish={tasting.dish}
          onClose={() => setTasting(null)}
        />
      )}

      {/* Bandeau « ouverte » avec annulation */}
      {toast && (
        <div className="fixed left-3 right-3 bottom-20 z-50 max-w-md mx-auto rounded-2xl bg-[#3E2C23] text-white px-3 py-2.5 shadow-xl flex items-center gap-2">
          <WineIcon className="w-4 h-4 shrink-0 text-[#F2A7A0]" />
          <span className="flex-1 text-xs leading-tight">
            <strong>{toast.label}</strong> ouverte. Place libérée.
          </span>
          <button
            type="button"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/10 text-[11px] font-semibold"
            onClick={() => {
              store.undoOpen(toast.bottleId, toast.previous);
              setToast(null);
            }}
          >
            <Undo2 className="w-3.5 h-3.5" />
            Annuler
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#C65D3B] text-[11px] font-semibold"
            onClick={() => {
              const b = store.bottles.find((x) => x.id === toast.bottleId);
              if (b) setTasting({ bottle: b, dish: toast.dish });
              setToast(null);
            }}
          >
            <Star className="w-3.5 h-3.5" />
            Noter
          </button>
          <button type="button" aria-label="Fermer" onClick={() => setToast(null)} className="p-1 text-white/60">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {notice && (
        <div className="fixed left-3 right-3 top-20 z-50 max-w-md mx-auto rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 text-xs shadow-lg">{notice}</div>
      )}
    </div>
  );
};

/** Ajout de bouteilles identiques à un vin existant */
const AddSameModal: React.FC<{
  wine: Wine;
  freeCount: number;
  onClose: () => void;
  onSave: (template: Omit<Bottle, 'id' | 'wine_id' | 'shelf' | 'slot'>, qty: number, placeInFridge: boolean) => void;
}> = ({ wine, freeCount, onClose, onSave }) => {
  const [qty, setQty] = useState(1);
  const [date, setDate] = useState(todayIso());
  const [price, setPrice] = useState('');
  const [place, setPlace] = useState('');
  const [inFridge, setInFridge] = useState(true);
  const outside = inFridge ? Math.max(0, qty - freeCount) : qty;
  return (
    <Sheet
      title="Bouteilles identiques"
      subtitle={wineTitle(wine)}
      onClose={onClose}
      footer={
        <button
          type="button"
          className={`${primaryBtn} w-full`}
          onClick={() => onSave({ status: 'en_cave', purchase_date: date || null, purchase_price: numOrNull(price), purchase_place: place.trim() || null, occasion: null, opened_at: null }, qty, inFridge)}
        >
          <Plus className="w-4 h-4" />
          Ajouter {qty} bouteille{qty > 1 ? 's' : ''}
        </button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm">Nombre</span>
          <div className="flex items-center gap-2">
            <button type="button" className="w-8 h-8 rounded-full border border-[#E8DDD2] flex items-center justify-center" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Moins">
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-6 text-center font-bold">{qty}</span>
            <button type="button" className="w-8 h-8 rounded-full border border-[#E8DDD2] flex items-center justify-center" onClick={() => setQty((q) => Math.min(48, q + 1))} aria-label="Plus">
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>Date d’achat</label>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Prix (€)</label>
            <input className={inputClass} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
        </div>
        <input className={inputClass} placeholder="Lieu d’achat" value={place} onChange={(e) => setPlace(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={inFridge} onChange={(e) => setInFridge(e.target.checked)} />
          Ranger dans le frigo ({freeCount} place{freeCount > 1 ? 's' : ''} libre{freeCount > 1 ? 's' : ''})
        </label>
        {outside > 0 && <p className="text-[11px] text-amber-700">{outside} bouteille(s) « hors frigo ».</p>}
      </div>
    </Sheet>
  );
};

/** Affiché tant que la migration SQL n'a pas été exécutée dans Supabase */
const SetupNeeded: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
  <div className="pb-28 max-w-2xl mx-auto px-4 pt-3">
    <div className="rounded-2xl border border-[#E8DDD2] bg-[#FFFDF9] p-5 text-center space-y-3">
      <WineIcon className="w-10 h-10 mx-auto text-[#C65D3B]" />
      <h2 className="text-lg font-serif font-bold">Frigo à vin : à configurer</h2>
      <p className="text-sm text-[#7E6F65]">
        Les tables du frigo à vin n’existent pas encore dans Supabase. Exécutez le fichier <code className="text-[#3E2C23]">supabase/migrations/001_frigo_a_vin.sql</code> dans
        l’éditeur SQL de Supabase, puis réessayez. Le reste de l’app fonctionne normalement.
      </p>
      <button type="button" className={`${secondaryBtn} mx-auto`} onClick={onRetry}>
        Réessayer
      </button>
    </div>
  </div>
);

