import React from 'react';
import { Trash2, X } from 'lucide-react';

interface BulkActionBarProps {
  totalCount: number;
  selectedCount: number;
  allSelected: boolean;
  onToggleSelectAll: () => void;
  onClearSelection: () => void;
  onBulkDelete?: () => void;
  extraActions?: React.ReactNode;
  itemLabel?: string;
  disabled?: boolean;
}

export const BulkActionBar: React.FC<BulkActionBarProps> = ({
  totalCount,
  selectedCount,
  allSelected,
  onToggleSelectAll,
  onClearSelection,
  onBulkDelete,
  extraActions,
  itemLabel = 'items',
  disabled = false,
}) => {
  if (totalCount === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
      <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={allSelected && totalCount > 0}
          onChange={onToggleSelectAll}
          className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
        />
        <span>
          Select all visible ({totalCount.toLocaleString()} {itemLabel})
        </span>
      </label>

      {selectedCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono tabular-nums font-semibold text-[#1E3A8A] dark:text-amber-400">
            {selectedCount} selected
          </span>
          <button
            type="button"
            onClick={onClearSelection}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
          {extraActions}
          {onBulkDelete && (
            <button
              type="button"
              disabled={disabled}
              onClick={onBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected ({selectedCount})</span>
            </button>
          )}
        </div>
      ) : (
        <span className="text-[11px] text-slate-400">
          Tick checkboxes to run bulk actions on {itemLabel}
        </span>
      )}
    </div>
  );
};
