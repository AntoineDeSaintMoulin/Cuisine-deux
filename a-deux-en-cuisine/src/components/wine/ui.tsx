import React from 'react';
import { X } from 'lucide-react';
import type { Maturity, WineColor } from '../../types/wine';
import { COLOR_META, MATURITY_META } from '../../lib/wineRules';

/** Fenêtre en bas d'écran (style des autres modales de l'app) */
export const Sheet: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  z?: string;
}> = ({ title, subtitle, onClose, children, footer, z = 'z-50' }) => (
  <div className={`fixed inset-0 ${z} flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs`} onClick={onClose}>
    <div
      className="w-full max-w-lg max-h-[92vh] flex flex-col bg-[#FFFDF9] rounded-t-3xl sm:rounded-3xl border border-[#E8DDD2] shadow-2xl text-[#3E2C23] animate-in slide-in-from-bottom-8 duration-200"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-[#E8DDD2]/70">
        <div className="min-w-0">
          <h3 className="text-lg font-serif font-bold leading-tight">{title}</h3>
          {subtitle && <div className="text-xs text-[#7E6F65] mt-0.5">{subtitle}</div>}
        </div>
        <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 -mr-1 rounded-full text-[#7E6F65] hover:bg-[#E8DDD2]/50">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer && <div className="px-5 py-3 border-t border-[#E8DDD2]/70 safe-pb">{footer}</div>}
    </div>
  </div>
);

export const MaturityBadge: React.FC<{ maturity: Maturity; small?: boolean }> = ({ maturity, small }) => {
  const m = MATURITY_META[maturity];
  return (
    <span className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border font-semibold ${small ? 'px-1.5 py-0 text-[10px]' : 'px-2 py-0.5 text-[11px]'} ${m.className}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  );
};

export const ColorDot: React.FC<{ color: WineColor; className?: string }> = ({ color, className = 'w-3 h-3' }) => (
  <span className={`inline-block shrink-0 rounded-full border border-black/10 ${COLOR_META[color].swatch} ${className}`} title={COLOR_META[color].label} />
);

/** Petit badge « estimé » : valeur proposée par l'app, à vérifier */
export const EstimatedBadge: React.FC = () => (
  <span className="ml-1 inline-block px-1.5 rounded-full bg-[#F9EDE8] text-[#C65D3B] text-[9px] font-bold uppercase tracking-wide align-middle" title="Estimation proposée par l'app, modifiable">
    estimé
  </span>
);

export const inputClass =
  'w-full px-3 py-2 rounded-xl border border-[#E8DDD2] bg-white text-sm text-[#3E2C23] placeholder:text-[#B8A99C] focus:outline-none focus:ring-2 focus:ring-[#C65D3B]/30 focus:border-[#C65D3B]';

export const labelClass = 'block text-[11px] font-bold uppercase tracking-wider text-[#7E6F65] mb-1';

export const primaryBtn =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C65D3B] text-white text-sm font-semibold hover:bg-[#AF4F30] transition shadow-xs active:scale-95 disabled:opacity-50 disabled:pointer-events-none';

export const secondaryBtn =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E8DDD2] bg-[#FFFDF9] text-[#3E2C23] text-sm font-semibold hover:bg-[#FBF6EE] transition active:scale-95 disabled:opacity-50 disabled:pointer-events-none';

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Champ nombre : '' → null */
export const numOrNull = (v: string): number | null => {
  const t = v.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
