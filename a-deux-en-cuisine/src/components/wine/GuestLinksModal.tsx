import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Check, Copy, Link2, Loader2, Plus, Share2 } from 'lucide-react';
import { getSupabase } from '../../lib/supabase';
import { Sheet, inputClass, primaryBtn, secondaryBtn } from './ui';

interface GuestLink {
  id: string;
  label: string | null;
  created_at: string;
  revoked_at: string | null;
}

const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

const linkUrl = (id: string) => `${window.location.origin}/#carte=${id}`;

/**
 * Liens « carte des vins » pour les invités : lecture seule, sans aucun prix.
 * Les liens demandent une connexion (ils sont créés directement dans Supabase).
 */
export const GuestLinksModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [links, setLinks] = useState<GuestLink[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setError('Supabase n’est pas configuré.');
      setLinks([]);
      return;
    }
    const { data, error: e } = await supabase.from('wine_guest_links').select('*').order('created_at', { ascending: false });
    if (e) {
      const missing = e.code === '42P01' || e.code === 'PGRST205';
      setError(
        missing
          ? 'Les liens invités ne sont pas encore configurés : exécutez la migration 002 dans Supabase.'
          : navigator.onLine
            ? 'Impossible de charger les liens pour le moment.'
            : 'Les liens invités demandent une connexion internet.'
      );
      setLinks([]);
      return;
    }
    setError(null);
    setLinks((data || []) as GuestLink[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const create = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    const row = { id: crypto.randomUUID(), label: label.trim() || null };
    const { error: e } = await supabase.from('wine_guest_links').insert(row);
    setBusy(false);
    if (e) {
      setError(navigator.onLine ? 'Le lien n’a pas pu être créé.' : 'Pas de connexion : réessayez plus tard.');
      return;
    }
    setLabel('');
    await load();
    share(row.id);
  };

  const revoke = async (id: string) => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error: e } = await supabase.from('wine_guest_links').update({ revoked_at: new Date().toISOString() }).eq('id', id);
    if (e) setError('Le lien n’a pas pu être désactivé.');
    await load();
  };

  const share = async (id: string) => {
    const url = linkUrl(id);
    if (canShare) {
      try {
        await navigator.share({ title: 'Notre carte des vins', url });
        return;
      } catch {
        /* partage annulé : on copie à la place */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      window.prompt('Copiez ce lien :', url);
    }
  };

  const activeLinks = (links || []).filter((l) => !l.revoked_at);
  const revoked = (links || []).filter((l) => l.revoked_at);

  return (
    <Sheet title="Carte des vins pour les invités" subtitle="Lecture seule, sans aucun prix ni valeur" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-[#7E6F65]">
          Vos invités voient les vins disponibles (ni ouverts ni réservés), rangés par couleur, avec leur maturité et la température de service. Désactivez le lien quand la soirée est finie.
        </p>

        <div className="flex gap-2">
          <input className={`${inputClass} flex-1`} placeholder="Nom du lien (ex. Dîner chez nous)" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button type="button" className={primaryBtn} onClick={create} disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Créer
          </button>
        </div>

        {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}

        {!links ? (
          <div className="flex justify-center py-4">
            <Loader2 className="w-5 h-5 animate-spin text-[#C65D3B]" />
          </div>
        ) : activeLinks.length === 0 ? (
          <p className="text-xs text-[#7E6F65] text-center py-2">Aucun lien actif.</p>
        ) : (
          <ul className="space-y-2">
            {activeLinks.map((l) => (
              <li key={l.id} className="rounded-2xl border border-[#E8DDD2] p-3">
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-[#7A8B69]" />
                  {l.label || 'Lien sans nom'}
                </p>
                <p className="text-[10px] text-[#7E6F65]">Créé le {new Date(l.created_at).toLocaleDateString('fr-FR')}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" className={secondaryBtn} onClick={() => share(l.id)}>
                    {copied === l.id ? <Check className="w-4 h-4" /> : canShare ? <Share2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied === l.id ? 'Copié' : 'Partager'}
                  </button>
                  <button type="button" className={`${secondaryBtn} !text-red-700`} onClick={() => revoke(l.id)}>
                    <Ban className="w-4 h-4" />
                    Désactiver
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {revoked.length > 0 && <p className="text-[10px] text-[#B8A99C]">{revoked.length} lien{revoked.length > 1 ? 's' : ''} désactivé{revoked.length > 1 ? 's' : ''}.</p>}
      </div>
    </Sheet>
  );
};
