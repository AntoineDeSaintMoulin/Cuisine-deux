import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabase } from '../lib/supabase';
import { readQueue, type Op } from './useData';
import { DEFAULT_FRIDGE, type Bottle, type FridgeConfig, type Tasting, type Valuation, type Wine } from '../types/wine';

const STORAGE_WINE = 'a_deux_wine_v1';

type WineTable = 'wines' | 'wine_bottles' | 'wine_valuations' | 'wine_tastings' | 'wine_fridge';

interface WineState {
  wines: Wine[];
  bottles: Bottle[];
  valuations: Valuation[];
  tastings: Tasting[];
  fridge: FridgeConfig;
}

const EMPTY: WineState = { wines: [], bottles: [], valuations: [], tastings: [], fridge: DEFAULT_FRIDGE };

const KEY_OF: Record<WineTable, keyof WineState> = {
  wines: 'wines',
  wine_bottles: 'bottles',
  wine_valuations: 'valuations',
  wine_tastings: 'tastings',
  wine_fridge: 'fridge',
};

function readCache(): WineState {
  try {
    const raw = localStorage.getItem(STORAGE_WINE);
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as WineState) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function normalizeFridge(row: Partial<FridgeConfig> | undefined): FridgeConfig {
  if (!row) return DEFAULT_FRIDGE;
  return {
    ...DEFAULT_FRIDGE,
    ...row,
    shelves: Array.isArray(row.shelves) && row.shelves.length ? row.shelves.map(Number) : DEFAULT_FRIDGE.shelves,
    person_names:
      Array.isArray(row.person_names) && row.person_names.length >= 2 ? row.person_names : DEFAULT_FRIDGE.person_names,
    big_bottle_threshold: row.big_bottle_threshold != null ? Number(row.big_bottle_threshold) : DEFAULT_FRIDGE.big_bottle_threshold,
  };
}

/** Réapplique les opérations du vin pas encore envoyées à Supabase */
function applyPending(state: WineState): WineState {
  const s: WineState = { ...state, fridge: { ...state.fridge } };
  const isWine = (t: string): t is WineTable => t in KEY_OF;
  for (const op of readQueue()) {
    if (!('table' in op) || !isWine(op.table)) continue;
    const key = KEY_OF[op.table];
    if (key === 'fridge') {
      if (op.kind === 'upsert' && op.rows[0]) s.fridge = normalizeFridge({ ...s.fridge, ...op.rows[0] });
      if (op.kind === 'update') s.fridge = normalizeFridge({ ...s.fridge, ...op.data });
      continue;
    }
    const list = s[key] as { id: string }[];
    if (op.kind === 'upsert') {
      const map = new Map(list.map((x) => [x.id, x]));
      for (const r of op.rows) map.set(r.id, { ...(map.get(r.id) || {}), ...r });
      (s as any)[key] = Array.from(map.values());
    } else if (op.kind === 'update') {
      (s as any)[key] = list.map((x) => (x.id === op.id ? { ...x, ...op.data } : x));
    } else if (op.kind === 'delete') {
      const ids = new Set(op.ids);
      (s as any)[key] = list.filter((x) => !ids.has(x.id));
      if (key === 'wines') s.bottles = s.bottles.filter((b) => !ids.has(b.wine_id));
    }
  }
  return s;
}

const isMissingTable = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message || ''));

/** Bouteille encore physiquement présente (pas ouverte) */
export const isActive = (b: Bottle) => b.status !== 'ouverte';

interface UseWineParams {
  persist: (ops: Op[]) => void;
  isOnline: boolean;
}

export function useWine({ persist, isOnline }: UseWineParams) {
  const [state, setState] = useState<WineState>(readCache);
  const [tablesMissing, setTablesMissing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_WINE, JSON.stringify(state));
    } catch {
      /* stockage plein : on ignore */
    }
  }, [state]);

  const fetchAll = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const [w, b, v, t, f] = await Promise.all([
      supabase.from('wines').select('*').order('created_at', { ascending: true }),
      supabase.from('wine_bottles').select('*').order('created_at', { ascending: true }),
      supabase.from('wine_valuations').select('*').order('valued_on', { ascending: true }),
      supabase.from('wine_tastings').select('*').order('tasted_on', { ascending: false }),
      supabase.from('wine_fridge').select('*').eq('id', 'frigo').maybeSingle(),
    ]);
    if ([w, b, v, t, f].some((r) => isMissingTable(r.error))) {
      setTablesMissing(true);
      setLoaded(true);
      return;
    }
    if (w.error || b.error || v.error || t.error || f.error) return; // réseau : on garde le cache
    setTablesMissing(false);
    setState(
      applyPending({
        wines: ((w.data || []) as Wine[]).map((x) => ({ ...x, estimated_fields: x.estimated_fields || [] })),
        bottles: (b.data || []) as Bottle[],
        valuations: (v.data || []) as Valuation[],
        tastings: (t.data || []) as Tasting[],
        fridge: normalizeFridge(f.data as FridgeConfig | undefined),
      })
    );
    setLoaded(true);
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !isOnline) return;
    void fetchAll();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refetch = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void fetchAll(), 300);
    };
    let channel = supabase.channel('a-deux-frigo-a-vin');
    for (const table of Object.keys(KEY_OF)) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, refetch);
    }
    channel.subscribe();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void fetchAll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
    };
  }, [isOnline, fetchAll]);

  /** Applique localement puis envoie à Supabase (file hors ligne) */
  const commit = useCallback(
    (ops: Op[]) => {
      setState((prev) => {
        // on réutilise la même logique que pour la file en attente
        let s = prev;
        for (const op of ops) {
          if (!('table' in op)) continue;
          const key = KEY_OF[op.table as WineTable];
          if (!key) continue;
          if (key === 'fridge') {
            if (op.kind === 'upsert') s = { ...s, fridge: normalizeFridge({ ...s.fridge, ...op.rows[0] }) };
            continue;
          }
          const list = s[key] as { id: string }[];
          if (op.kind === 'upsert') {
            const map = new Map(list.map((x) => [x.id, x]));
            for (const r of op.rows) map.set(r.id, { ...(map.get(r.id) || {}), ...r });
            s = { ...s, [key]: Array.from(map.values()) };
          } else if (op.kind === 'update') {
            s = { ...s, [key]: list.map((x) => (x.id === op.id ? { ...x, ...op.data } : x)) };
          } else if (op.kind === 'delete') {
            const ids = new Set(op.ids);
            s = { ...s, [key]: list.filter((x) => !ids.has(x.id)) };
            if (key === 'wines') s = { ...s, bottles: s.bottles.filter((b) => !ids.has(b.wine_id)) };
          }
        }
        return s;
      });
      persist(ops);
    },
    [persist]
  );

  /* ----------------------------- Places du frigo ----------------------------- */

  /** Bouteille présente à une place donnée */
  const bottleAt = useCallback(
    (shelf: number, slot: number, bottles = stateRef.current.bottles) =>
      bottles.find((b) => isActive(b) && b.shelf === shelf && b.slot === slot),
    []
  );

  /** Places libres, dans l'ordre (étage du haut d'abord) */
  const freeSlots = useCallback((): { shelf: number; slot: number }[] => {
    const { fridge, bottles } = stateRef.current;
    const out: { shelf: number; slot: number }[] = [];
    fridge.shelves.forEach((count, i) => {
      for (let s = 1; s <= count; s++) if (!bottleAt(i + 1, s, bottles)) out.push({ shelf: i + 1, slot: s });
    });
    return out;
  }, [bottleAt]);

  /* -------------------------------- Actions -------------------------------- */

  /** Ajoute un vin et ses bouteilles. Renvoie le nombre de bouteilles placées hors frigo (frigo plein). */
  const addWine = useCallback(
    (wine: Wine, bottleTemplate: Omit<Bottle, 'id' | 'wine_id' | 'shelf' | 'slot'>, quantity: number, placeInFridge: boolean, preferred?: { shelf: number; slot: number }) => {
      const now = Date.now();
      const bottles = buildBottles(wine.id, bottleTemplate, quantity, placeInFridge ? freeSlots() : [], preferred, now);
      commit([
        { kind: 'upsert', table: 'wines', rows: [wine] },
        { kind: 'upsert', table: 'wine_bottles', rows: bottles },
      ]);
      return bottles.filter((b) => b.slot == null).length;
    },
    [commit, freeSlots]
  );

  /** Ajoute des bouteilles identiques d'un vin existant */
  const addBottles = useCallback(
    (wineId: string, bottleTemplate: Omit<Bottle, 'id' | 'wine_id' | 'shelf' | 'slot'>, quantity: number, placeInFridge: boolean) => {
      const bottles = buildBottles(wineId, bottleTemplate, quantity, placeInFridge ? freeSlots() : [], undefined, Date.now());
      commit([{ kind: 'upsert', table: 'wine_bottles', rows: bottles }]);
      return bottles.filter((b) => b.slot == null).length;
    },
    [commit, freeSlots]
  );

  const updateWine = useCallback((id: string, data: Partial<Wine>) => commit([{ kind: 'update', table: 'wines', id, data }]), [commit]);

  const deleteWine = useCallback((id: string) => commit([{ kind: 'delete', table: 'wines', ids: [id] }]), [commit]);

  const updateBottle = useCallback((id: string, data: Partial<Bottle>) => commit([{ kind: 'update', table: 'wine_bottles', id, data }]), [commit]);

  const deleteBottle = useCallback((id: string) => commit([{ kind: 'delete', table: 'wine_bottles', ids: [id] }]), [commit]);

  /** Déplace une bouteille ; si la place est prise, les deux bouteilles échangent leur place */
  const moveBottle = useCallback(
    (id: string, shelf: number | null, slot: number | null) => {
      const moving = stateRef.current.bottles.find((b) => b.id === id);
      if (!moving) return;
      const occupant = shelf != null && slot != null ? bottleAt(shelf, slot) : undefined;
      if (occupant && occupant.id === id) return;
      const ops: Op[] = [];
      if (occupant) ops.push({ kind: 'update', table: 'wine_bottles', id: occupant.id, data: { shelf: null, slot: null } });
      ops.push({ kind: 'update', table: 'wine_bottles', id, data: { shelf, slot } });
      if (occupant) ops.push({ kind: 'update', table: 'wine_bottles', id: occupant.id, data: { shelf: moving.shelf ?? null, slot: moving.slot ?? null } });
      commit(ops);
    },
    [bottleAt, commit]
  );

  /** « J'ai ouvert celle-ci » : libère la place. Renvoie de quoi annuler. */
  const openBottle = useCallback(
    (id: string) => {
      const b = stateRef.current.bottles.find((x) => x.id === id);
      if (!b) return null;
      const previous = { status: b.status, opened_at: b.opened_at ?? null, shelf: b.shelf ?? null, slot: b.slot ?? null };
      commit([{ kind: 'update', table: 'wine_bottles', id, data: { status: 'ouverte', opened_at: new Date().toISOString() } }]);
      return previous;
    },
    [commit]
  );

  const undoOpen = useCallback(
    (id: string, previous: { status: Bottle['status']; opened_at: string | null; shelf: number | null; slot: number | null }) => {
      // si la place a été reprise entre-temps, la bouteille revient hors frigo
      const taken = previous.shelf != null && previous.slot != null && bottleAt(previous.shelf, previous.slot);
      const place = taken && taken.id !== id ? { shelf: null, slot: null } : { shelf: previous.shelf, slot: previous.slot };
      commit([{ kind: 'update', table: 'wine_bottles', id, data: { status: previous.status, opened_at: previous.opened_at, ...place } }]);
    },
    [bottleAt, commit]
  );

  const addValuation = useCallback((v: Valuation) => commit([{ kind: 'upsert', table: 'wine_valuations', rows: [v] }]), [commit]);
  const deleteValuation = useCallback((id: string) => commit([{ kind: 'delete', table: 'wine_valuations', ids: [id] }]), [commit]);
  const addTasting = useCallback((t: Tasting) => commit([{ kind: 'upsert', table: 'wine_tastings', rows: [t] }]), [commit]);

  /** Enregistre la configuration ; les bouteilles sur des places supprimées passent hors frigo */
  const saveFridge = useCallback(
    (config: FridgeConfig) => {
      const out = stateRef.current.bottles.filter(
        (b) => isActive(b) && b.shelf != null && b.slot != null && (b.shelf > config.shelves.length || b.slot > (config.shelves[b.shelf - 1] || 0))
      );
      commit([
        { kind: 'upsert', table: 'wine_fridge', rows: [{ ...config, id: 'frigo', updated_at: new Date().toISOString() }] },
        ...out.map((b): Op => ({ kind: 'update', table: 'wine_bottles', id: b.id, data: { shelf: null, slot: null } })),
      ]);
      return out.length;
    },
    [commit]
  );

  return {
    ...state,
    loaded,
    tablesMissing,
    reload: fetchAll,
    bottleAt,
    freeSlots,
    addWine,
    addBottles,
    updateWine,
    deleteWine,
    updateBottle,
    deleteBottle,
    moveBottle,
    openBottle,
    undoOpen,
    addValuation,
    deleteValuation,
    addTasting,
    saveFridge,
  };
}

export type WineStore = ReturnType<typeof useWine>;

function buildBottles(
  wineId: string,
  template: Omit<Bottle, 'id' | 'wine_id' | 'shelf' | 'slot'>,
  quantity: number,
  free: { shelf: number; slot: number }[],
  preferred: { shelf: number; slot: number } | undefined,
  now: number
): Bottle[] {
  const places = [...free];
  if (preferred) {
    const i = places.findIndex((p) => p.shelf === preferred.shelf && p.slot === preferred.slot);
    if (i > 0) places.unshift(places.splice(i, 1)[0]);
  }
  return Array.from({ length: Math.max(1, Math.min(48, quantity)) }, (_, i) => ({
    ...template,
    id: crypto.randomUUID(),
    wine_id: wineId,
    shelf: places[i]?.shelf ?? null,
    slot: places[i]?.slot ?? null,
    created_at: new Date(now + i).toISOString(),
  }));
}
