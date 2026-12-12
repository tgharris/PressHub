import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Plus, Search, Trash2 } from 'lucide-react';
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

interface CatalogPriceSheetProps {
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
  onUpdateItemCost: (id: string, cost: number) => void;
  onRemoveItem: (id: string) => void;
  onLoadItemInCalculator: (item: PrintProductItem) => void;
  onResetCatalog: () => void;
}

export function CatalogPriceSheet({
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
  onUpdateItemCost,
  onRemoveItem,
  onLoadItemInCalculator,
  onResetCatalog,
}: CatalogPriceSheetProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Custom');
  const [newUnit, setNewUnit] = useState('1 unit');
  const [newCost, setNewCost] = useState('18.00');
  const [showAddForm, setShowAddForm] = useState(false);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.unitLabel.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const computedRows = useMemo(() => {
    return filteredItems.map((item) => ({
      item,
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
  }, [filteredItems, curve, brackets, mode, rounding, feeConfig, shippingConfig, taxConfig]);

  const summary = useMemo(() => {
    if (computedRows.length === 0) {
      return { avgMarkup: 0, avgMargin: 0 };
    }
    const totalMarkup = computedRows.reduce((acc, r) => acc + r.calc.effectiveMarkupPct, 0);
    const totalMargin = computedRows.reduce((acc, r) => acc + r.calc.grossMarginPct, 0);
    return {
      avgMarkup: totalMarkup / computedRows.length,
      avgMargin: totalMargin / computedRows.length,
    };
  }, [computedRows]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCost = parseFloat(newCost);
    if (!newName.trim() || !Number.isFinite(parsedCost) || parsedCost <= 0) {
      return;
    }
    onAddItem({
      name: newName.trim(),
      category: newCategory.trim() || 'Print',
      unitLabel: newUnit.trim() || '1 unit',
      cost: Math.round(parsedCost * 100) / 100,
    });
    setNewName('');
    setNewCost('18.00');
    setShowAddForm(false);
  };

  return (
    <section
      id="catalog-sheet"
      className="rounded-xl border border-slate-200 bg-white"
      aria-labelledby="catalog-heading"
    >
      <div className="flex flex-col gap-4 border-b border-slate-200 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="catalog-heading" className="font-display text-lg font-semibold text-slate-900">
            Print Catalog Price Sheet
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Live dynamic pricing across your product lineup. Lower-cost items automatically receive higher markups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter print products..."
              aria-label="Filter print products"
              className="h-10 w-56 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{showAddForm ? 'Close Form' : 'Add Product'}</span>
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-4">
            <label htmlFor="new-item-name" className="block text-xs font-medium text-slate-700">
              Product Name
            </label>
            <input
              id="new-item-name"
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Glossy Postcards"
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-item-cat" className="block text-xs font-medium text-slate-700">
              Category
            </label>
            <input
              id="new-item-cat"
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Marketing"
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-item-unit" className="block text-xs font-medium text-slate-700">
              Pack / Unit
            </label>
            <input
              id="new-item-unit"
              type="text"
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              placeholder="250 pcs"
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-item-cost" className="block text-xs font-medium text-slate-700">
              Cost ($)
            </label>
            <input
              id="new-item-cost"
              type="number"
              min="0.01"
              step="0.01"
              required
              value={newCost}
              onChange={(e) => setNewCost(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="h-10 w-full rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap cursor-pointer"
            >
              Add Row
            </button>
          </div>
        </form>
      )}

      {computedRows.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            {items.length === 0
              ? 'No print products in your catalog sheet yet.'
              : `No products match "${searchQuery}".`}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {items.length === 0
              ? 'Add a print item or restore the default catalog presets.'
              : 'Clear your filter or add a new print SKU.'}
          </p>
          <div className="mt-4 flex justify-center gap-3">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Clear Filter
              </button>
            )}
            {items.length === 0 && (
              <button
                type="button"
                onClick={onResetCatalog}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                Restore Sample Print Catalog
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 pl-6 pr-3">Product &amp; Spec</th>
                <th className="px-3 py-3 text-right">Print Cost</th>
                {shippingConfig.handlingMode !== 'none' && (
                  <th className="px-3 py-3 text-right">TOG.ink Shipping</th>
                )}
                <th className="px-3 py-3 text-right">Dynamic Markup</th>
                <th className="px-3 py-3 text-right">
                  {taxConfig.enabled ? 'Pre-Tax Quote' : shippingConfig.handlingMode !== 'none' ? 'Total Quote' : 'Selling Price'}
                </th>
                {taxConfig.enabled && (
                  <>
                    <th className="px-3 py-3 text-right">Sales Tax</th>
                    <th className="px-3 py-3 text-right">Total w/ Tax</th>
                  </>
                )}
                <th className="px-3 py-3 text-right">Gross Margin</th>
                <th className="px-3 py-3 text-right">
                  {feeConfig.enabled ? 'Net Profit (After Fees)' : 'Gross Profit'}
                </th>
                <th className="py-3 pl-3 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {computedRows.map(({ item, calc }) => {
                const isLoaded = Math.abs(item.cost - activeCost) < 0.005;
                const displayProfit = feeConfig.enabled ? calc.netProfit : calc.grossProfit;
                return (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-slate-50/80 ${
                      isLoaded ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <td className="py-3 pl-6 pr-3">
                      <div className="font-medium text-slate-900">{item.name}</div>
                      <div className="text-xs text-slate-500">
                        <span>{item.category}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{item.unitLabel}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <label className="sr-only" htmlFor={`cost-${item.id}`}>
                        Production cost for {item.name}
                      </label>
                      <div className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-1 focus-within:border-blue-700">
                        <span className="font-mono text-xs text-slate-400">$</span>
                        <input
                          id={`cost-${item.id}`}
                          type="number"
                          min="0.1"
                          step="0.1"
                          value={item.cost}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (Number.isFinite(val) && val >= 0) {
                              onUpdateItemCost(item.id, val);
                            }
                          }}
                          className="w-20 bg-transparent text-right font-mono text-sm text-slate-900 tabular-nums focus:outline-none"
                        />
                      </div>
                    </td>
                    {shippingConfig.handlingMode !== 'none' && (
                      <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatCurrency(calc.shippingCost + calc.rushFee)}
                      </td>
                    )}
                    <td className="px-3 py-3 text-right font-mono font-medium text-blue-700 tabular-nums">
                      {formatPercent(calc.effectiveMarkupPct)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(calc.sellingPrice)}
                    </td>
                    {taxConfig.enabled && (
                      <>
                        <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums">
                          {formatCurrency(calc.salesTaxAmount)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(calc.customerTotal)}
                        </td>
                      </>
                    )}
                    <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {formatPercent(calc.grossMarginPct)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono font-medium tabular-nums ${
                        displayProfit > 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {formatCurrency(displayProfit)}
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onLoadItemInCalculator(item)}
                          title="Load cost into calculator"
                          aria-label={`Load ${item.name} into calculator`}
                          className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-blue-700 whitespace-nowrap cursor-pointer"
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          title="Delete item"
                          aria-label={`Remove ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-slate-50/60 px-6 py-3.5 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Items shown: <strong className="font-mono text-slate-900 tabular-nums">{computedRows.length}</strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Avg. Markup:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {formatPercent(summary.avgMarkup)}
            </strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Avg. Gross Margin:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {formatPercent(summary.avgMargin)}
            </strong>
          </span>
        </div>

        <button
          type="button"
          onClick={onResetCatalog}
          className="text-xs font-medium text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline cursor-pointer"
        >
          Reset Catalog Defaults
        </button>
      </div>
    </section>
  );
}
