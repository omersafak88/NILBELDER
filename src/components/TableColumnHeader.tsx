import { useEffect, type ReactNode } from 'react';
import { ArrowUp, ArrowDown, ArrowUpDown, Filter, FileSpreadsheet } from 'lucide-react';

export function ExportButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title="Listelenen kayıtları Excel dosyası olarak indir"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold shadow-sm hover:bg-emerald-700 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
    >
      <FileSpreadsheet className="w-3.5 h-3.5" /> Excel'e Aktar
    </button>
  );
}

export type SortDir = 'asc' | 'desc';

export interface PopoverAnchor<K extends string> {
  key: K;
  top: number;
  left: number;
}

const POPOVER_WIDTH = 272;

export function anchorFrom<K extends string>(key: K, el: HTMLElement): PopoverAnchor<K> {
  const rect = el.getBoundingClientRect();
  const left = Math.max(8, Math.min(rect.left - 8, window.innerWidth - POPOVER_WIDTH - 8));
  return { key, top: rect.bottom + 6, left };
}

interface HeaderCellProps {
  label: string;
  sorted: SortDir | null;
  filterActive: boolean;
  filterOpen: boolean;
  align?: 'left' | 'right';
  onSort: () => void;
  onFilter: (el: HTMLElement) => void;
  className?: string;
}

export function HeaderCell({ label, sorted, filterActive, filterOpen, align = 'left', onSort, onFilter, className = 'px-6 py-3' }: HeaderCellProps) {
  const SortIcon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
  return (
    <th className={className}>
      <div className={`flex items-center gap-1 ${align === 'right' ? 'justify-end' : ''}`}>
        <button
          type="button"
          onClick={onSort}
          title="Sırala"
          className={`group inline-flex items-center gap-1.5 uppercase tracking-wide leading-tight rounded-md px-1.5 py-1 -mx-1.5 transition-colors hover:bg-slate-100 hover:text-slate-700 ${align === 'right' ? 'text-right' : 'text-left'} ${sorted ? 'text-slate-800' : ''}`}
        >
          {label}
          <SortIcon className={`w-3 h-3 flex-shrink-0 transition-opacity ${sorted ? 'opacity-100 text-orange-600' : 'opacity-40 group-hover:opacity-80'}`} />
        </button>
        <button
          type="button"
          onClick={e => onFilter(e.currentTarget)}
          title="Filtrele"
          className={`relative flex-shrink-0 p-1.5 rounded-md transition-colors ${
            filterActive
              ? 'bg-orange-100 text-orange-700'
              : filterOpen
                ? 'bg-slate-200 text-slate-700'
                : 'text-slate-300 hover:text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Filter className="w-3 h-3" />
          {filterActive && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-orange-600" />}
        </button>
      </div>
    </th>
  );
}

interface FilterPopoverProps {
  title: string;
  top: number;
  left: number;
  onClose: () => void;
  onClear: () => void;
  children: ReactNode;
}

export function FilterPopover({ title, top, left, onClose, onClear, children }: FilterPopoverProps) {
  useEffect(() => {
    const close = () => onClose();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        className="fixed z-50 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        style={{ top, left, width: POPOVER_WIDTH }}
      >
        <div className="px-4 py-3 border-b bg-slate-50 text-[11px] font-bold uppercase text-slate-500 tracking-wide">{title}</div>
        <div className="p-4 space-y-3">{children}</div>
        <div className="px-4 py-3 border-t bg-slate-50 flex justify-between">
          <button type="button" onClick={onClear} className="text-xs font-semibold text-slate-500 hover:text-rose-600 transition-colors">
            Temizle
          </button>
          <button type="button" onClick={onClose} className="px-4 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-900 transition-colors">
            Tamam
          </button>
        </div>
      </div>
    </>
  );
}

interface OptionListProps<T extends string> {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}

export function OptionList<T extends string>({ value, options, onChange }: OptionListProps<T>) {
  return (
    <div className="space-y-1">
      {options.map(([k, label]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
            value === k ? 'bg-orange-50 text-orange-700 font-semibold' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <span className={`w-3.5 h-3.5 rounded-full border-2 flex-shrink-0 ${value === k ? 'border-orange-600 bg-orange-600 shadow-[inset_0_0_0_2px_white]' : 'border-slate-300'}`} />
          {label}
        </button>
      ))}
    </div>
  );
}

interface RangeInputsProps {
  type: 'number' | 'date';
  min: string;
  max: string;
  onMin: (v: string) => void;
  onMax: (v: string) => void;
  minLabel: string;
  maxLabel: string;
}

export function RangeInputs({ type, min, max, onMin, onMax, minLabel, maxLabel }: RangeInputsProps) {
  const cls = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all';
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1">
        <span className="text-[11px] font-semibold text-slate-500">{minLabel}</span>
        <input type={type} value={min} onChange={e => onMin(e.target.value)} className={cls} autoFocus />
      </label>
      <label className="space-y-1">
        <span className="text-[11px] font-semibold text-slate-500">{maxLabel}</span>
        <input type={type} value={max} onChange={e => onMax(e.target.value)} className={cls} />
      </label>
    </div>
  );
}
