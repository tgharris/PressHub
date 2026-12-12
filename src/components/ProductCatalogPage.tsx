import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CostBracket,
  CurveConfig,
  FeeConfig,
  PricingModelMode,
  PrintProductItem,
  RoundingMode,
  TaxConfig,
  calculatePriceDetails,
  formatCurrency,
  formatPercent,
} from '../utils/pricing';
import { ShippingConfig } from '../utils/shipping';

interface ProductCatalogPageProps {
  items: PrintProductItem[];
  curve: CurveConfig;
  brackets: CostBracket[];
  mode: PricingModelMode;
  rounding: RoundingMode;
  feeConfig: FeeConfig;
  shippingConfig: ShippingConfig;
  taxConfig: TaxConfig;
  activeCost: number;
  onAddItem: (item: Omit<PrintProductItem, 'id'>) => void;
  onUpdateItem: (id: string, item: Omit<PrintProductItem, 'id'>) => void;
  onRestoreItem: (item: PrintProductItem) => void;
  onUpdateItemCost?: (id: string, cost: number) => void;
  onRemoveItem: (id: string) => void;
  onLoadItemInCalculator: (item: PrintProductItem) => void;
  onResetCatalog: () => void;
  onBackToCalculator: () => void;
}

type SortOption = 'default' | 'category_asc' | 'process_asc' | 'flap_asc';

const CATEGORY_OPTIONS = [
  'Flat Cards',
  'Folded Cards',
  'Outer Envelopes',
] as const;

const PRINT_PROCESS_OPTIONS: readonly string[] = [
  'Digital',
  'Digital and Foil',
  'Digital and Letterpress',
  'Digital and Thermography',
  'Enhanced Raised Foil',
  'Foil',
  'Letterpress',
  'Letterpress and Foil',
  'Thermography',
  'Thermography and Foil',
  'UV Printed',
  'Variable Print',
  'White Ink',
];

const FOLDED_CARD_PRINT_PROCESS_OPTIONS: readonly string[] = [
  'Digital',
  'Digital and Foil',
  'Digital and Letterpress',
  'Digital and Thermography',
  'Enhanced Raised Foil',
  'Foil',
  'Letterpress',
  'Letterpress and Foil',
  'Thermography',
  'Thermography and Foil',
  'Variable Print',
  'White Ink',
];

const ENVELOPE_PRINT_PROCESS_OPTIONS: readonly string[] = [
  'Digital',
  'Foil',
  'Letterpress',
  'Offset',
  'Variable Print',
  'White Ink',
];

function classifyProductName(name: string): { isEnvelope: boolean; isFoldedCard: boolean } {
  const normalized = name.trim().toLowerCase();
  return {
    isEnvelope: /\benvelopes?\b/.test(normalized),
    isFoldedCard: /\bfolded\b/.test(normalized),
  };
}

function getPrintProcessOptionsForCategory(category: string): readonly string[] {
  const { isEnvelope, isFoldedCard } = classifyProductName(category);
  if (isFoldedCard) return FOLDED_CARD_PRINT_PROCESS_OPTIONS;
  if (isEnvelope) return ENVELOPE_PRINT_PROCESS_OPTIONS;
  return PRINT_PROCESS_OPTIONS;
}

const SIZE_OPTIONS: readonly string[] = [
  '3½ x 4⅞ (A1)',
  '4¼ x 5½ (A2)',
  '4⅝ x 6¼ (A6)',
  '5 x 7 (A7)',
  '5¼ x 7⅞ (A8)',
  '5½ x 8½ (A9)',
  '5¾ x 9¼ (A10)',
  '5½ x 5½ (S1)',
  '7 x 7 (S2)',
  '3⅞ x 9¼ (#10)',
  '1¾ x 3 (R8)',
  '2 x 3¼ (R9)',
  '3½ x 5½ (R6)',
  '3½ x 6⅛ (R7)',
  '4⁹⁄₁₆ x 6⁹⁄₁₆ (R5)',
  '4¹³⁄₁₆ x 6¹³⁄₁₆ (R4)',
];

const FOLDED_CARD_SIZE_OPTIONS: readonly string[] = [
  '3½ x 4⅞ (A1)',
  '4¼ x 5½ (A2)',
  '4⅝ x 6¼ (A6)',
  '5 x 7 (A7)',
  '5¼ x 7⅞ (A8)',
  '5½ x 8½ (A9)',
  '5¾ x 9¼ (A10)',
  '5½ x 5½ (S1)',
];

const OUTER_ENVELOPE_SIZE_OPTIONS: readonly string[] = [
  'A1',
  'A2',
  'A6',
  'A7',
  'A8',
  'A9',
  'A10',
  'S1',
];

function getSizeOptionsForCategory(category: string): readonly string[] {
  const { isEnvelope, isFoldedCard } = classifyProductName(category);
  if (isFoldedCard) return FOLDED_CARD_SIZE_OPTIONS;
  if (isEnvelope) return OUTER_ENVELOPE_SIZE_OPTIONS;
  return SIZE_OPTIONS;
}

const TRIM_OPTIONS = [
  { label: 'Square Corners', image: '/assets/aistudio/square_0ea3f84f.jpg' },
  { label: 'Rounded Corners', image: '/assets/aistudio/rounded_477bf5d1.jpg' },
  { label: 'Arch', image: '/assets/aistudio/arch_92593bf8.jpg' },
  { label: 'Deckle', image: '/assets/aistudio/deckle_c329e099.jpg' },
  { label: 'Crest', image: '/assets/aistudio/crest_49a204e4.jpg' },
  { label: 'Ticket', image: '/assets/aistudio/ticket_8d6f604d.jpg' },
  { label: 'Scallop', image: '/assets/aistudio/scallop_61dbf2eb.jpg' },
] as const;

const TRIM_IMAGE_BY_LABEL: Record<string, string> = Object.fromEntries(
  TRIM_OPTIONS.map((opt) => [opt.label, opt.image])
);

const MAX_QUANTITY_LIMIT = 9999;

function buildQuantitySchedule(
  minRaw: string,
  maxRaw: string,
  incrementRaw: string
): {
  valid: boolean;
  error?: string;
  min: number;
  max: number;
  increment: number;
  summaryLabel: string;
} {
  const min = Number(minRaw.trim());
  const max = Number(maxRaw.trim());
  const increment = Number(incrementRaw.trim());

  if (!minRaw.trim() || !Number.isInteger(min) || min < 1 || min > MAX_QUANTITY_LIMIT) {
    return {
      valid: false,
      error: `Min must be a whole number between 1 and ${MAX_QUANTITY_LIMIT}`,
      min: 0,
      max: 0,
      increment: 0,
      summaryLabel: '',
    };
  }
  if (!maxRaw.trim() || !Number.isInteger(max) || max < 1 || max > MAX_QUANTITY_LIMIT) {
    return {
      valid: false,
      error: `Max must be a whole number between 1 and ${MAX_QUANTITY_LIMIT}`,
      min,
      max: 0,
      increment: 0,
      summaryLabel: '',
    };
  }
  if (max < min) {
    return {
      valid: false,
      error: 'Max must be ≥ Min',
      min,
      max,
      increment: 0,
      summaryLabel: '',
    };
  }
  if (!incrementRaw.trim() || !Number.isInteger(increment) || increment < 1 || increment > MAX_QUANTITY_LIMIT) {
    return {
      valid: false,
      error: `Increment must be a whole number between 1 and ${MAX_QUANTITY_LIMIT}`,
      min,
      max,
      increment: 0,
      summaryLabel: '',
    };
  }

  const fmt = (n: number) => n.toLocaleString('en-US');
  const summaryLabel =
    min === max ? fmt(min) : `${fmt(min)}–${fmt(max)} (by ${fmt(increment)})`;

  return {
    valid: true,
    min,
    max,
    increment,
    summaryLabel,
  };
}

function splitStoredList(raw?: string): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '—') return [];
  return trimmed
    .split(',')
    .map((part) => part.trim())
    .filter((part) => Boolean(part) && part !== '—');
}

function parseInitialQuantityFields(item: PrintProductItem): {
  min: string;
  max: string;
  increment: string;
} {
  if (
    typeof item.quantityMin === 'number' &&
    typeof item.quantityMax === 'number' &&
    typeof item.quantityIncrement === 'number'
  ) {
    return {
      min: String(item.quantityMin),
      max: String(item.quantityMax),
      increment: String(item.quantityIncrement),
    };
  }

  const rawQty = (item.quantity || '').trim().replace(/,/g, '');
  const rangeMatch = rawQty.match(/^(\d+)\s*[–-]\s*(\d+)(?:\s*\(by\s*(\d+)\))?$/i);
  if (rangeMatch) {
    const min = Math.min(MAX_QUANTITY_LIMIT, Math.max(1, Number(rangeMatch[1])));
    const max = Math.min(MAX_QUANTITY_LIMIT, Math.max(min, Number(rangeMatch[2])));
    const inc = rangeMatch[3]
      ? Math.min(MAX_QUANTITY_LIMIT, Math.max(1, Number(rangeMatch[3])))
      : 10;
    return {
      min: String(min),
      max: String(max),
      increment: String(inc),
    };
  }

  const singleMatch = rawQty.match(/^(\d+)$/);
  if (singleMatch) {
    const val = Math.min(MAX_QUANTITY_LIMIT, Math.max(1, Number(singleMatch[1])));
    return {
      min: String(val),
      max: String(val),
      increment: '10',
    };
  }

  return {
    min: '10',
    max: '1000',
    increment: '10',
  };
}

const FLAP_OPTIONS = [
  'Standard',
  'Square',
  'Euro',
] as const;

const SUGGESTED_PAPER_MEDIA: readonly string[] = [
  '120 lb Eggshell Cover',
  '110 lb Matte Cover',
  '100 lb Cotton',
  '220 lb Double-Thick Cotton',
  '80 lb Matte Text',
  '100 lb Gloss Text',
  '70 lb Text Envelope',
];

function parseDraftEntries(existing: string[], draft: string): string[] {
  const incoming = draft
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (incoming.length === 0) return existing;
  const merged = [...existing];
  for (const item of incoming) {
    if (!merged.includes(item)) {
      merged.push(item);
    }
  }
  return merged;
}

function formatPaperCostAddOn(costRaw: string): string {
  const cleaned = costRaw.trim().replace(/^[+$]+/, '');
  if (!cleaned) return '';
  const parsed = parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return '';
  const roundedTwo = Math.round(parsed * 100) / 100;
  const formatted =
    Math.abs(parsed - roundedTwo) < 0.0001
      ? parsed.toFixed(2)
      : parsed.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  return `+$${formatted} each`;
}

function formatPaperMediaEntry(mediaRaw: string, costRaw: string): string | null {
  const trimmed = mediaRaw.trim();
  if (!trimmed) return null;
  if (/\+\$\s*\d/.test(trimmed)) {
    return trimmed;
  }
  const costLabel = formatPaperCostAddOn(costRaw);
  return costLabel ? `${trimmed} (${costLabel})` : trimmed;
}

interface MultiTextInputProps {
  id: string;
  label: string;
  values: string[];
  draft: string;
  onChangeValues: (next: string[]) => void;
  onChangeDraft: (next: string) => void;
  placeholder: string;
  suggestions?: readonly string[];
  datalistId?: string;
}

function MultiTextInput({
  id,
  label,
  values,
  draft,
  onChangeValues,
  onChangeDraft,
  placeholder,
  suggestions,
  datalistId,
}: MultiTextInputProps) {
  const commitDraft = (raw: string) => {
    const next = parseDraftEntries(values, raw);
    if (next !== values) {
      onChangeValues(next);
    }
    onChangeDraft('');
  };

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-700">
        {label}
      </label>
      <div className="mt-1 flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 focus-within:border-blue-700">
        {values.map((val, idx) => (
          <span
            key={`${val}-${idx}`}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800"
          >
            <span>{val}</span>
            <button
              type="button"
              onClick={() => onChangeValues(values.filter((_, i) => i !== idx))}
              aria-label={`Remove ${val}`}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          list={datalistId}
          value={draft}
          onChange={(e) => {
            const nextVal = e.target.value;
            if (nextVal.includes(',')) {
              const parts = nextVal.split(',');
              const trailing = parts.pop() ?? '';
              const committed = parseDraftEntries(values, parts.join(','));
              onChangeValues(committed);
              onChangeDraft(trailing.trimStart());
            } else {
              onChangeDraft(nextVal);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              if (draft.trim()) {
                e.preventDefault();
                commitDraft(draft);
              }
            } else if (e.key === 'Backspace' && draft === '' && values.length > 0) {
              onChangeValues(values.slice(0, -1));
            }
          }}
          onBlur={() => {
            if (draft.trim()) {
              commitDraft(draft);
            }
          }}
          placeholder={values.length === 0 ? placeholder : 'Add another...'}
          className="min-w-[110px] flex-1 bg-transparent py-0.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        {draft.trim() && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => commitDraft(draft)}
            aria-label={`Add ${draft.trim()}`}
            className="inline-flex h-6 items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>Add</span>
          </button>
        )}
      </div>
      {suggestions && datalistId && (
        <datalist id={datalistId}>
          {suggestions.map((opt) => (
            <option key={opt} value={opt} />
          ))}
        </datalist>
      )}
    </div>
  );
}

interface PaperMediaMultiInputProps {
  id: string;
  label: string;
  values: string[];
  draft: string;
  draftCost: string;
  onChangeValues: (next: string[]) => void;
  onChangeDraft: (next: string) => void;
  onChangeDraftCost: (next: string) => void;
  placeholder: string;
  suggestions?: readonly string[];
  datalistId?: string;
}

function PaperMediaMultiInput({
  id,
  label,
  values,
  draft,
  draftCost,
  onChangeValues,
  onChangeDraft,
  onChangeDraftCost,
  placeholder,
  suggestions,
  datalistId,
}: PaperMediaMultiInputProps) {
  const commitDraft = (rawMedia: string, rawCost: string) => {
    const incoming = rawMedia
      .split(',')
      .map((part) => formatPaperMediaEntry(part, rawCost))
      .filter((entry): entry is string => Boolean(entry));
    if (incoming.length > 0) {
      const merged = [...values];
      for (const item of incoming) {
        if (!merged.includes(item)) {
          merged.push(item);
        }
      }
      onChangeValues(merged);
      onChangeDraft('');
      onChangeDraftCost('');
    }
  };

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-700">
        {label}
      </label>
      <div
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null) && draft.trim()) {
            commitDraft(draft, draftCost);
          }
        }}
        className="mt-1 overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-blue-700"
      >
        <div className="flex min-h-10 flex-wrap items-center gap-1.5 px-2.5 py-1.5">
          {values.map((val, idx) => (
            <span
              key={`${val}-${idx}`}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800"
            >
              <span>{val}</span>
              <button
                type="button"
                onClick={() => onChangeValues(values.filter((_, i) => i !== idx))}
                aria-label={`Remove ${val}`}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <input
            id={id}
            type="text"
            list={datalistId}
            value={draft}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (nextVal.includes(',')) {
                const parts = nextVal.split(',');
                const trailing = parts.pop() ?? '';
                const committed = parts
                  .map((part) => formatPaperMediaEntry(part, draftCost))
                  .filter((entry): entry is string => Boolean(entry));
                if (committed.length > 0) {
                  const merged = [...values];
                  for (const item of committed) {
                    if (!merged.includes(item)) {
                      merged.push(item);
                    }
                  }
                  onChangeValues(merged);
                  onChangeDraftCost('');
                }
                onChangeDraft(trailing.trimStart());
              } else {
                onChangeDraft(nextVal);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (draft.trim()) {
                  e.preventDefault();
                  commitDraft(draft, draftCost);
                }
              } else if (e.key === 'Backspace' && draft === '' && values.length > 0) {
                onChangeValues(values.slice(0, -1));
              }
            }}
            placeholder={values.length === 0 ? placeholder : 'Add another paper/media...'}
            className="min-w-[110px] flex-1 bg-transparent py-0.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/75 px-2.5 py-1.5">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor={`${id}-cost`}
              className="text-[11px] font-medium text-slate-600 whitespace-nowrap"
            >
              Paper cost
            </label>
            <div className="flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 focus-within:border-blue-700">
              <span className="font-mono text-xs text-slate-500 select-none">+$</span>
              <input
                id={`${id}-cost`}
                type="number"
                min="0"
                step="0.01"
                value={draftCost}
                onChange={(e) => onChangeDraftCost(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && draft.trim()) {
                    e.preventDefault();
                    commitDraft(draft, draftCost);
                  }
                }}
                placeholder="0.08"
                aria-label="Paper cost per piece"
                className="w-14 bg-transparent pl-1 font-mono text-xs text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <span className="text-[11px] text-slate-500">each</span>
          </div>

          <button
            type="button"
            disabled={!draft.trim()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => commitDraft(draft, draftCost)}
            aria-label={draft.trim() ? `Add ${draft.trim()}` : 'Add paper media entry'}
            className={`inline-flex h-6 items-center gap-0.5 rounded border px-2 text-[11px] font-medium transition-colors ${
              draft.trim()
                ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'
                : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </div>
      {suggestions && datalistId && (
        <datalist id={datalistId}>
          {suggestions.map((opt) => (
            <option key={opt} value={opt} />
          ))}
        </datalist>
      )}
    </div>
  );
}

export function ProductCatalogPage({
  items,
  curve,
  brackets,
  mode,
  rounding,
  feeConfig,
  shippingConfig,
  taxConfig,
  activeCost,
  onAddItem,
  onUpdateItem,
  onRestoreItem,
  onRemoveItem,
  onLoadItemInCalculator,
  onResetCatalog,
  onBackToCalculator,
}: ProductCatalogPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [newCategory, setNewCategory] = useState('');
  const [newPrintProcesses, setNewPrintProcesses] = useState<string[]>([]);
  const [draftPrintProcess, setDraftPrintProcess] = useState('');
  const [newSizes, setNewSizes] = useState<string[]>([]);
  const [draftSize, setDraftSize] = useState('');
  const [newPaperMedias, setNewPaperMedias] = useState<string[]>([]);
  const [draftPaperMedia, setDraftPaperMedia] = useState('');
  const [draftPaperCost, setDraftPaperCost] = useState('');
  const [newTrims, setNewTrims] = useState<string[]>([]);
  const [trimDropdownOpen, setTrimDropdownOpen] = useState(false);
  const trimDropdownRef = useRef<HTMLDivElement>(null);
  const [newFlaps, setNewFlaps] = useState<string[]>([]);
  const [flapDropdownOpen, setFlapDropdownOpen] = useState(false);
  const flapDropdownRef = useRef<HTMLDivElement>(null);
  const [newQtyMin, setNewQtyMin] = useState('10');
  const [newQtyMax, setNewQtyMax] = useState('1000');
  const [newQtyIncrement, setNewQtyIncrement] = useState('10');
  const [newCost, setNewCost] = useState('24.00');
  const [formError, setFormError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [lastDeleted, setLastDeleted] = useState<PrintProductItem | null>(null);

  useEffect(() => {
    if (!trimDropdownOpen && !flapDropdownOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (trimDropdownOpen && trimDropdownRef.current && !trimDropdownRef.current.contains(target)) {
        setTrimDropdownOpen(false);
      }
      if (flapDropdownOpen && flapDropdownRef.current && !flapDropdownRef.current.contains(target)) {
        setFlapDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTrimDropdownOpen(false);
        setFlapDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [trimDropdownOpen, flapDropdownOpen]);

  const selectedTrimOptions = TRIM_OPTIONS.filter((opt) => newTrims.includes(opt.label));

  const { isEnvelope, isFoldedCard } = classifyProductName(newCategory);
  const availablePrintProcessOptions = getPrintProcessOptionsForCategory(newCategory);
  const availableSizeOptions = getSizeOptionsForCategory(newCategory);
  const isTrimAvailable = !isFoldedCard && !isEnvelope;
  const isFlapAvailable = isEnvelope;
  const quantitySchedule = useMemo(
    () => buildQuantitySchedule(newQtyMin, newQtyMax, newQtyIncrement),
    [newQtyMin, newQtyMax, newQtyIncrement]
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(items.map((item) => item.category.trim()).filter(Boolean)));
    return unique.sort((a, b) => a.localeCompare(b));
  }, [items]);

  const allComputedRows = useMemo(() => {
    return items.map((item) => ({
      item,
      displayProcess: (item.printProcess && item.printProcess.trim()) || '—',
      displaySize: (item.size && item.size.trim()) || '—',
      displayPaperMedia: (item.paperMedia && item.paperMedia.trim()) || '—',
      displayTrim: (item.trim && item.trim.trim()) || '—',
      displayFlap: (item.flap && item.flap.trim()) || '—',
      calc: calculatePriceDetails(
        item.cost,
        curve,
        brackets,
        mode,
        rounding,
        feeConfig,
        shippingConfig,
        taxConfig
      ),
    }));
  }, [items, curve, brackets, mode, rounding, feeConfig, shippingConfig, taxConfig]);

  const catalogSummary = useMemo(() => {
    if (allComputedRows.length === 0) {
      return {
        totalProducts: 0,
        categoryCount: 0,
        avgMarkup: 0,
        minCost: 0,
        maxCost: 0,
      };
    }

    const totalMarkup = allComputedRows.reduce((acc, r) => acc + r.calc.effectiveMarkupPct, 0);
    const costs = allComputedRows.map((r) => r.item.cost);

    return {
      totalProducts: allComputedRows.length,
      categoryCount: categories.length,
      avgMarkup: totalMarkup / allComputedRows.length,
      minCost: Math.min(...costs),
      maxCost: Math.max(...costs),
    };
  }, [allComputedRows, categories.length]);

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = allComputedRows.filter(
      ({ item, displayProcess, displaySize, displayPaperMedia, displayTrim, displayFlap }) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        return (
          item.category.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          displayProcess.toLowerCase().includes(q) ||
          displaySize.toLowerCase().includes(q) ||
          displayPaperMedia.toLowerCase().includes(q) ||
          displayTrim.toLowerCase().includes(q) ||
          displayFlap.toLowerCase().includes(q)
        );
      }
    );

    const sorted = [...filtered];
    if (sortBy === 'category_asc') {
      sorted.sort((a, b) => a.item.category.localeCompare(b.item.category));
    } else if (sortBy === 'process_asc') {
      sorted.sort((a, b) => a.displayProcess.localeCompare(b.displayProcess));
    } else if (sortBy === 'flap_asc') {
      sorted.sort((a, b) => a.displayFlap.localeCompare(b.displayFlap));
    }

    return sorted;
  }, [allComputedRows, categoryFilter, searchQuery, sortBy]);

  const visibleAvgMargin = useMemo(() => {
    if (visibleRows.length === 0) return 0;
    const sum = visibleRows.reduce((acc, r) => acc + r.calc.grossMarginPct, 0);
    return sum / visibleRows.length;
  }, [visibleRows]);

  const resetFormState = () => {
    setEditingItemId(null);
    setNewCategory('');
    setNewPrintProcesses([]);
    setDraftPrintProcess('');
    setNewSizes([]);
    setDraftSize('');
    setNewPaperMedias([]);
    setDraftPaperMedia('');
    setDraftPaperCost('');
    setNewTrims([]);
    setNewFlaps([]);
    setNewQtyMin('10');
    setNewQtyMax('1000');
    setNewQtyIncrement('10');
    setNewCost('24.00');
    setTrimDropdownOpen(false);
    setFlapDropdownOpen(false);
    setFormError(null);
  };

  const handleStartEdit = (item: PrintProductItem) => {
    const qtyFields = parseInitialQuantityFields(item);
    setEditingItemId(item.id);
    setNewCategory(item.category);
    setNewPrintProcesses(splitStoredList(item.printProcess));
    setDraftPrintProcess('');
    setNewSizes(splitStoredList(item.size));
    setDraftSize('');
    setNewPaperMedias(splitStoredList(item.paperMedia));
    setDraftPaperMedia('');
    setDraftPaperCost('');
    setNewTrims(splitStoredList(item.trim));
    setNewFlaps(splitStoredList(item.flap));
    setNewQtyMin(qtyFields.min);
    setNewQtyMax(qtyFields.max);
    setNewQtyIncrement(qtyFields.increment);
    setNewCost(item.cost.toFixed(2));
    setTrimDropdownOpen(false);
    setFlapDropdownOpen(false);
    setFormError(null);
    setShowAddForm(true);
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCategory = newCategory.trim();
    const finalProcesses = parseDraftEntries(newPrintProcesses, draftPrintProcess);
    const finalSizes = parseDraftEntries(newSizes, draftSize);
    const pendingPaperMedias = draftPaperMedia
      .split(',')
      .map((part) => formatPaperMediaEntry(part, draftPaperCost))
      .filter((entry): entry is string => Boolean(entry));
    const finalPaperMedias = [...newPaperMedias];
    for (const entry of pendingPaperMedias) {
      if (!finalPaperMedias.includes(entry)) {
        finalPaperMedias.push(entry);
      }
    }
    const parsedCost = parseFloat(newCost);

    if (!trimmedCategory) {
      setFormError('Please enter a product name.');
      return;
    }
    if (!quantitySchedule.valid) {
      setFormError(quantitySchedule.error || 'Please enter valid quantity min, max, and increment values.');
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost <= 0) {
      setFormError('Cost must be greater than $0.00.');
      return;
    }

    const joinedProcess = finalProcesses.join(', ') || availablePrintProcessOptions[0];
    const joinedSize = finalSizes.join(', ') || availableSizeOptions[0];
    const joinedMedia = finalPaperMedias.join(', ') || 'Standard Stock';
    const joinedTrim = isTrimAvailable
      ? newTrims.join(', ') || '—'
      : '—';
    const joinedFlap = isFlapAvailable
      ? newFlaps.join(', ') || '—'
      : '—';

    const derivedName =
      [trimmedCategory, joinedSize].filter(Boolean).join(' · ') || trimmedCategory;

    const payload: Omit<PrintProductItem, 'id'> = {
      name: derivedName,
      category: trimmedCategory,
      printProcess: joinedProcess,
      size: joinedSize,
      paperMedia: joinedMedia,
      trim: joinedTrim,
      flap: joinedFlap,
      quantity: quantitySchedule.summaryLabel,
      quantityMin: quantitySchedule.min,
      quantityMax: quantitySchedule.max,
      quantityIncrement: quantitySchedule.increment,
      unitLabel: quantitySchedule.summaryLabel,
      cost: Math.round(parsedCost * 100) / 100,
    };

    if (editingItemId) {
      onUpdateItem(editingItemId, payload);
      setStatusNotice(`Updated "${derivedName}" in the catalog.`);
    } else {
      onAddItem(payload);
      setStatusNotice(`Added "${derivedName}" to the catalog.`);
    }

    setLastDeleted(null);
    resetFormState();
    setShowAddForm(false);
  };

  const handleDeleteProduct = (item: PrintProductItem) => {
    if (editingItemId === item.id) {
      resetFormState();
      setShowAddForm(false);
    }
    onRemoveItem(item.id);
    setLastDeleted(item);
    setStatusNotice(null);
  };

  const handleUndoDelete = () => {
    if (!lastDeleted) return;
    onRestoreItem(lastDeleted);
    setStatusNotice(`Restored "${lastDeleted.name}" to the catalog.`);
    setLastDeleted(null);
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || categoryFilter !== 'all';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBackToCalculator}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Pricing Calculator</span>
          </button>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
            Catalog
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Manage every print product sold in your shop by category, print process, size, paper or media, trim, and flap.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (showAddForm) {
                resetFormState();
                setShowAddForm(false);
              } else {
                resetFormState();
                setShowAddForm(true);
              }
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showAddForm ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close Form</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Product</span>
              </>
            )}
          </button>
        </div>
      </div>

      <section
        aria-label="Catalog summary"
        className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0"
      >
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Products Sold</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {catalogSummary.totalProducts}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Categories</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {catalogSummary.categoryCount}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Avg. Dynamic Markup</div>
          <div className="mt-1 font-mono text-xl font-semibold text-blue-700 tabular-nums">
            {formatPercent(catalogSummary.avgMarkup)}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Base Cost Range</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {catalogSummary.totalProducts > 0
              ? `${formatCurrency(catalogSummary.minCost)} – ${formatCurrency(catalogSummary.maxCost)}`
              : '$0.00'}
          </div>
        </div>
      </section>

      {lastDeleted && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 text-xs text-slate-700"
        >
          <span>
            Removed <strong className="font-semibold text-slate-900">{lastDeleted.name}</strong> from your catalog.
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Undo Delete</span>
            </button>
            <button
              type="button"
              onClick={() => setLastDeleted(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {statusNotice && !lastDeleted && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs font-medium text-emerald-800"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <section
        aria-label="Products sold table"
        className="rounded-xl border border-slate-200 bg-white"
      >
        {showAddForm && (
          <form
            ref={formRef}
            onSubmit={handleAddSubmit}
            className="border-b border-slate-200 bg-slate-50/80 p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  {editingItemId ? 'Edit Product' : 'Add New Product'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  {editingItemId
                    ? 'Update print specs, quantity range, or base cost; dynamic selling prices update automatically.'
                    : 'Specify print specs and production cost; dynamic selling prices update automatically.'}
                </p>
              </div>
              {editingItemId && (
                <button
                  type="button"
                  onClick={() => {
                    resetFormState();
                    setShowAddForm(false);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel Edit</span>
                </button>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-start">
              <div className="sm:col-span-3">
                <label htmlFor="catalog-new-category" className="block text-xs font-medium text-slate-700">
                  Product Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="catalog-new-category"
                  type="text"
                  required
                  list="catalog-product-name-suggestions"
                  value={newCategory}
                  onChange={(e) => {
                    const nextCategory = e.target.value;
                    setNewCategory(nextCategory);
                    const nextClass = classifyProductName(nextCategory);
                    if (nextClass.isFoldedCard || nextClass.isEnvelope) {
                      setTrimDropdownOpen(false);
                    }
                    if (!nextClass.isEnvelope) {
                      setFlapDropdownOpen(false);
                    }
                  }}
                  placeholder="e.g. Flat Cards, Folded Cards, Outer Envelopes"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
                <datalist id="catalog-product-name-suggestions">
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-3">
                <MultiTextInput
                  id="catalog-new-process"
                  label="Print Process"
                  values={newPrintProcesses}
                  draft={draftPrintProcess}
                  onChangeValues={setNewPrintProcesses}
                  onChangeDraft={setDraftPrintProcess}
                  placeholder="Type & press Enter (e.g. Digital, Foil)"
                  suggestions={availablePrintProcessOptions}
                  datalistId="catalog-process-suggestions"
                />
              </div>

              <div className="sm:col-span-3">
                <MultiTextInput
                  id="catalog-new-size"
                  label="Size"
                  values={newSizes}
                  draft={draftSize}
                  onChangeValues={setNewSizes}
                  onChangeDraft={setDraftSize}
                  placeholder="Type & press Enter (e.g. 5 x 7 (A7))"
                  suggestions={availableSizeOptions}
                  datalistId="catalog-size-suggestions"
                />
              </div>

              <div className="sm:col-span-3">
                <PaperMediaMultiInput
                  id="catalog-new-media"
                  label="Paper/Media"
                  values={newPaperMedias}
                  draft={draftPaperMedia}
                  draftCost={draftPaperCost}
                  onChangeValues={setNewPaperMedias}
                  onChangeDraft={setDraftPaperMedia}
                  onChangeDraftCost={setDraftPaperCost}
                  placeholder="e.g. 120 lb Eggshell Cover"
                  suggestions={SUGGESTED_PAPER_MEDIA}
                  datalistId="catalog-media-suggestions"
                />
              </div>

              <div className="sm:col-span-3" ref={trimDropdownRef}>
                <span id="catalog-new-trim-label" className="block text-xs font-medium text-slate-700">
                  Trim
                </span>
                <div className="relative mt-1">
                  <button
                    id="catalog-new-trim"
                    type="button"
                    disabled={!isTrimAvailable}
                    aria-haspopup="listbox"
                    aria-expanded={isTrimAvailable && trimDropdownOpen}
                    aria-labelledby="catalog-new-trim-label catalog-new-trim"
                    onClick={() => {
                      if (isTrimAvailable) {
                        setTrimDropdownOpen((prev) => !prev);
                      }
                    }}
                    className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 text-sm focus:outline-none ${
                      isTrimAvailable
                        ? 'border-slate-300 bg-white text-slate-900 focus:border-blue-700 cursor-pointer'
                        : 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isTrimAvailable ? (
                      selectedTrimOptions.length === 0 && newTrims.length === 0 ? (
                        <span className="truncate text-slate-400">Select trim(s)...</span>
                      ) : selectedTrimOptions.length === 0 ? (
                        <span className="truncate text-sm text-slate-900">
                          {newTrims.join(', ')}
                        </span>
                      ) : selectedTrimOptions.length === 1 ? (
                        <span className="flex items-center gap-2.5 truncate">
                          <img
                            src={selectedTrimOptions[0].image}
                            alt=""
                            className="h-7 w-5 shrink-0 object-contain mix-blend-multiply"
                          />
                          <span className="truncate">{selectedTrimOptions[0].label}</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-2 truncate">
                          <span className="flex shrink-0 items-center -space-x-1">
                            {selectedTrimOptions.slice(0, 3).map((opt) => (
                              <img
                                key={opt.label}
                                src={opt.image}
                                alt=""
                                className="h-6 w-4 rounded-sm bg-white object-contain mix-blend-multiply"
                              />
                            ))}
                          </span>
                          <span className="truncate text-xs font-medium">
                            {selectedTrimOptions.map((o) => o.label).join(', ')}
                          </span>
                        </span>
                      )
                    ) : (
                      <span className="truncate text-xs">Not available</span>
                    )}
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        isTrimAvailable && trimDropdownOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isTrimAvailable && trimDropdownOpen && (
                    <div className="absolute left-0 z-30 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg sm:w-[340px]">
                      <div className="mb-2 flex items-center justify-between px-1 text-[11px] text-slate-500">
                        <span>Select one or more trims</span>
                        {newTrims.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setNewTrims([])}
                            className="font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                          >
                            Clear ({newTrims.length})
                          </button>
                        )}
                      </div>
                      <ul
                        role="listbox"
                        aria-multiselectable="true"
                        aria-labelledby="catalog-new-trim-label"
                        className="grid max-h-[380px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3"
                      >
                        {TRIM_OPTIONS.map((trimOpt) => {
                          const isSelected = newTrims.includes(trimOpt.label);
                          return (
                            <li
                              key={trimOpt.label}
                              role="option"
                              aria-selected={isSelected}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setNewTrims((prev) =>
                                    prev.includes(trimOpt.label)
                                      ? prev.filter((item) => item !== trimOpt.label)
                                      : [...prev, trimOpt.label]
                                  );
                                }}
                                className={`relative flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-center transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'border-blue-600 bg-blue-50/70 font-medium text-blue-800'
                                    : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                {isSelected && (
                                  <Check
                                    className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-blue-700"
                                    aria-hidden="true"
                                  />
                                )}
                                <img
                                  src={trimOpt.image}
                                  alt=""
                                  className="h-16 w-12 shrink-0 object-contain mix-blend-multiply"
                                />
                                <span className="text-xs leading-tight">{trimOpt.label}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2" ref={flapDropdownRef}>
                <span id="catalog-new-flap-label" className="block text-xs font-medium text-slate-700">
                  Flap
                </span>
                <div className="relative mt-1">
                  <button
                    id="catalog-new-flap"
                    type="button"
                    disabled={!isFlapAvailable}
                    aria-haspopup="listbox"
                    aria-expanded={isFlapAvailable && flapDropdownOpen}
                    aria-labelledby="catalog-new-flap-label catalog-new-flap"
                    onClick={() => {
                      if (isFlapAvailable) {
                        setFlapDropdownOpen((prev) => !prev);
                      }
                    }}
                    className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 text-sm focus:outline-none ${
                      isFlapAvailable
                        ? 'border-slate-300 bg-white text-slate-900 focus:border-blue-700 cursor-pointer'
                        : 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isFlapAvailable ? (
                      newFlaps.length === 0 ? (
                        <span className="truncate text-slate-400">Select flap(s)...</span>
                      ) : (
                        <span className="truncate text-sm">
                          {newFlaps.join(', ')}
                        </span>
                      )
                    ) : (
                      <span className="truncate text-xs">Not available</span>
                    )}
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        isFlapAvailable && flapDropdownOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isFlapAvailable && flapDropdownOpen && (
                    <ul
                      role="listbox"
                      aria-multiselectable="true"
                      aria-labelledby="catalog-new-flap-label"
                      className="absolute left-0 right-0 z-30 mt-1.5 rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                    >
                      {FLAP_OPTIONS.map((flapOpt) => {
                        const isSelected = newFlaps.includes(flapOpt);
                        return (
                          <li
                            key={flapOpt}
                            role="option"
                            aria-selected={isSelected}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setNewFlaps((prev) =>
                                  prev.includes(flapOpt)
                                    ? prev.filter((item) => item !== flapOpt)
                                    : [...prev, flapOpt]
                                );
                              }}
                              className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-50 font-medium text-blue-800'
                                  : 'text-slate-800 hover:bg-slate-50'
                              }`}
                            >
                              <span>{flapOpt}</span>
                              {isSelected && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              <div className="sm:col-span-5">
                <span className="block text-xs font-medium text-slate-700">
                  Quantity
                </span>
                <div className="mt-1 overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-blue-700">
                  <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">
                    <label
                      htmlFor="catalog-new-qty-min"
                      className="flex h-10 items-center justify-between gap-2 px-2.5"
                    >
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                        Min
                      </span>
                      <input
                        id="catalog-new-qty-min"
                        type="number"
                        min={1}
                        max={MAX_QUANTITY_LIMIT}
                        step={1}
                        value={newQtyMin}
                        onChange={(e) => setNewQtyMin(e.target.value)}
                        className="w-14 min-w-0 flex-1 bg-transparent text-right font-mono text-sm text-slate-900 tabular-nums focus:outline-none"
                      />
                    </label>
                    <label
                      htmlFor="catalog-new-qty-max"
                      className="flex h-10 items-center justify-between gap-2 px-2.5"
                    >
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                        Max
                      </span>
                      <input
                        id="catalog-new-qty-max"
                        type="number"
                        min={1}
                        max={MAX_QUANTITY_LIMIT}
                        step={1}
                        value={newQtyMax}
                        onChange={(e) => setNewQtyMax(e.target.value)}
                        className="w-16 min-w-0 flex-1 bg-transparent text-right font-mono text-sm text-slate-900 tabular-nums focus:outline-none"
                      />
                    </label>
                    <label
                      htmlFor="catalog-new-qty-inc"
                      className="flex h-10 items-center justify-between gap-2 px-2.5"
                    >
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                        Increment
                      </span>
                      <input
                        id="catalog-new-qty-inc"
                        type="number"
                        min={1}
                        max={MAX_QUANTITY_LIMIT}
                        step={1}
                        value={newQtyIncrement}
                        onChange={(e) => setNewQtyIncrement(e.target.value)}
                        className="w-14 min-w-0 flex-1 bg-transparent text-right font-mono text-sm text-slate-900 tabular-nums focus:outline-none"
                      />
                    </label>
                  </div>
                  {!quantitySchedule.valid && (
                    <div className="border-t border-rose-100 bg-rose-50/75 px-2.5 py-1.5">
                      <span className="text-[11px] font-medium text-rose-600">
                        {quantitySchedule.error}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="catalog-new-cost" className="block text-xs font-medium text-slate-700">
                  Cost ($) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="catalog-new-cost"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-12 flex items-center justify-end gap-2.5 pt-1">
                {editingItemId && (
                  <button
                    type="button"
                    onClick={() => {
                      resetFormState();
                      setShowAddForm(false);
                    }}
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  {editingItemId ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save Changes</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save Product</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search category, process, size, paper/media, trim, or flap..."
              aria-label="Search catalog"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by product category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Categories ({items.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none cursor-pointer"
            >
              <option value="default">Sort: Catalog Order</option>
              <option value="category_asc">Sort: Category (A–Z)</option>
              <option value="process_asc">Sort: Print Process (A–Z)</option>
              <option value="flap_asc">Sort: Flap (A–Z)</option>
            </select>
          </div>
        </div>

        {visibleRows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {items.length === 0
                ? 'No products in your catalog yet.'
                : 'No products match your search or category filter.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {items.length === 0
                ? 'Add a new print product or restore the default catalog items.'
                : 'Try clearing your filters or add a new product to the lineup.'}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('all');
                  }}
                  className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              {items.length === 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add First Product</span>
                  </button>
                  <button
                    type="button"
                    onClick={onResetCatalog}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restore Default Catalog</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-6 pr-3">Product Name</th>
                  <th className="px-3 py-3">Print Process</th>
                  <th className="px-3 py-3">Size</th>
                  <th className="px-3 py-3">Paper/Media</th>
                  <th className="px-3 py-3">Trim</th>
                  <th className="px-3 py-3">Flap</th>
                  <th className="py-3 pl-3 pr-6 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(
                  ({
                    item,
                    displayProcess,
                    displaySize,
                    displayPaperMedia,
                    displayTrim,
                    displayFlap,
                  }) => {
                    const isActive = Math.abs(item.cost - activeCost) < 0.005;
                    const isEditing = editingItemId === item.id;

                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors hover:bg-slate-50/80 ${
                          isEditing
                            ? 'bg-blue-50/70'
                            : isActive
                              ? 'bg-blue-50/40'
                              : ''
                        }`}
                      >
                        <td className="py-3 pl-6 pr-3 align-middle">
                          <div className="font-medium text-slate-900">{item.category}</div>
                        </td>

                        <td className="px-3 py-3 align-middle text-xs text-slate-700">
                          {displayProcess}
                        </td>

                        <td className="px-3 py-3 align-middle text-xs text-slate-700 tabular-nums">
                          {displaySize}
                        </td>

                        <td className="px-3 py-3 align-middle text-xs text-slate-700">
                          {displayPaperMedia}
                        </td>

                        <td className="px-3 py-3 align-middle text-xs text-slate-700">
                          {displayTrim === '—' ? (
                            '—'
                          ) : (
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                              {displayTrim.split(',').map((part, idx, arr) => {
                                const label = part.trim();
                                const imgSrc = TRIM_IMAGE_BY_LABEL[label];
                                return (
                                  <span key={`${label}-${idx}`} className="inline-flex items-center gap-1.5">
                                    {imgSrc && (
                                      <img
                                        src={imgSrc}
                                        alt=""
                                        className="h-5 w-4 shrink-0 object-contain mix-blend-multiply"
                                      />
                                    )}
                                    <span>
                                      {label}
                                      {idx < arr.length - 1 ? ',' : ''}
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3 align-middle text-xs text-slate-700">
                          {displayFlap}
                        </td>

                        <td className="py-3 pl-3 pr-6 text-right align-middle whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              aria-label={`Edit ${item.name}`}
                              title={`Edit ${item.name}`}
                              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                                isEditing
                                  ? 'border-blue-300 bg-blue-50 text-blue-700'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-blue-700'
                              }`}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onLoadItemInCalculator(item)}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                            >
                              <span>Price in Calc</span>
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(item)}
                              aria-label={`Delete ${item.name}`}
                              title={`Delete ${item.name}`}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-slate-50/60 px-6 py-3.5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Showing{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                {visibleRows.length}
              </strong>{' '}
              of{' '}
              <strong className="font-mono text-slate-900 tabular-nums">{items.length}</strong>{' '}
              products
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>
              Avg. Gross Margin:{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                {formatPercent(visibleAvgMargin)}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              onResetCatalog();
              setLastDeleted(null);
              setStatusNotice('Restored default print catalog items.');
            }}
            className="text-xs font-medium text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline cursor-pointer"
          >
            Reset Default Products
          </button>
        </div>
      </section>
    </div>
  );
}
