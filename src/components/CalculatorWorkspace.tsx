import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import {
  CostBracket,
  CurveConfig,
  FeeConfig,
  PricingModelMode,
  PrintCostBreakdown,
  PrintProductItem,
  RoundingMode,
  SHOP_PROFILE_PRESETS,
  TaxConfig,
  checkCurveMonotonicity,
  calculatePriceDetails,
  formatCurrency,
  formatPercent,
  getSuggestedTaxRate,
} from '../utils/pricing';
import {
  RUSH_PRODUCTION_OPTIONS,
  RushProductionOption,
  SHIPPING_REGION_OPTIONS,
  ShippingConfig,
  ShippingHandlingMode,
  ShippingRegion,
  ShippingServiceLevel,
  getAvailableServiceLevels,
  normalizeServiceForRegion,
} from '../utils/shipping';

interface CalculatorWorkspaceProps {
  jobName: string;
  onJobNameChange: (name: string) => void;
  cost: number;
  onCostChange: (cost: number) => void;
  curve: CurveConfig;
  onCurveChange: (curve: CurveConfig) => void;
  brackets: CostBracket[];
  onBracketsChange: (brackets: CostBracket[]) => void;
  mode: PricingModelMode;
  onModeChange: (mode: PricingModelMode) => void;
  rounding: RoundingMode;
  onRoundingChange: (rounding: RoundingMode) => void;
  feeConfig: FeeConfig;
  onFeeConfigChange: (feeConfig: FeeConfig) => void;
  shippingConfig: ShippingConfig;
  onShippingConfigChange: (shippingConfig: ShippingConfig) => void;
  taxConfig: TaxConfig;
  onTaxConfigChange: (taxConfig: TaxConfig) => void;
  customerLocation: { country: string; state: string };
  catalogItems: PrintProductItem[];
  onSaveToCatalog: (name: string, cost: number) => void;
}

const QUICK_TEST_COSTS = [2, 10, 25, 75, 200];

export function CalculatorWorkspace({
  jobName,
  onJobNameChange,
  cost,
  onCostChange,
  curve,
  onCurveChange,
  brackets,
  onBracketsChange,
  mode,
  onModeChange,
  rounding,
  onRoundingChange,
  feeConfig,
  onFeeConfigChange,
  shippingConfig,
  onShippingConfigChange,
  taxConfig,
  onTaxConfigChange,
  customerLocation,
  catalogItems,
  onSaveToCatalog,
}: CalculatorWorkspaceProps) {
  const [showItemized, setShowItemized] = useState(false);
  const [breakdown, setBreakdown] = useState<PrintCostBreakdown>({
    media: 4.5,
    ink: 2.0,
    finishing: 1.2,
    packaging: 0.8,
  });
  const [savedNotice, setSavedNotice] = useState(false);

  const result = calculatePriceDetails(
    cost,
    curve,
    brackets,
    mode,
    rounding,
    feeConfig,
    shippingConfig,
    taxConfig
  );
  const isMonotonic = mode === 'brackets' || checkCurveMonotonicity(curve);
  const suggestedStateTax = getSuggestedTaxRate(
    customerLocation.country,
    customerLocation.state
  );

  const handleBreakdownChange = (field: keyof PrintCostBreakdown, val: number) => {
    const safeVal = Math.max(0, Number.isFinite(val) ? val : 0);
    const next = { ...breakdown, [field]: safeVal };
    setBreakdown(next);
    const total = Math.round((next.media + next.ink + next.finishing + next.packaging) * 100) / 100;
    onCostChange(Math.max(0.01, total));
  };

  const handleSelectCatalogPreset = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedId = e.target.value;
    const found = catalogItems.find((item) => item.id === selectedId);
    if (found) {
      onJobNameChange(found.name);
      onCostChange(found.cost);
      setShowItemized(false);
    }
  };

  const handleSaveCurrentJob = () => {
    const cleanName = jobName.trim() || 'Custom Print Job';
    onSaveToCatalog(cleanName, cost);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleBracketChange = (
    id: string,
    field: 'upToCost' | 'markupPct',
    value: number
  ) => {
    onBracketsChange(
      brackets.map((b) =>
        b.id === id
          ? {
              ...b,
              [field]: Math.max(0, Number.isFinite(value) ? value : 0),
            }
          : b
      )
    );
  };

  const handleAddBracket = () => {
    const finite = brackets.filter((b) => b.upToCost !== null);
    const lastMax = finite.length > 0 ? Math.max(...finite.map((b) => b.upToCost ?? 0)) : 10;
    const newTier: CostBracket = {
      id: `b-${Date.now()}`,
      upToCost: lastMax + 25,
      markupPct: 80,
    };
    const catchAll = brackets.filter((b) => b.upToCost === null);
    const sortedFinite = [...finite, newTier].sort(
      (a, b) => (a.upToCost ?? 0) - (b.upToCost ?? 0)
    );
    onBracketsChange([...sortedFinite, ...catchAll]);
  };

  const handleRemoveBracket = (id: string) => {
    onBracketsChange(brackets.filter((b) => b.id !== id));
  };

  // Price composition percentages for visual bar
  const totalCharged = Math.max(0.01, result.customerTotal);
  const printCostSharePct = Math.min(100, (result.cost / totalCharged) * 100);
  const logisticsSharePct = Math.min(
    100 - printCostSharePct,
    ((result.shippingCost + result.rushFee) / totalCharged) * 100
  );
  const taxSharePct = taxConfig.enabled
    ? Math.min(
        100 - printCostSharePct - logisticsSharePct,
        (result.salesTaxAmount / totalCharged) * 100
      )
    : 0;
  const feeSharePct = feeConfig.enabled
    ? Math.min(
        100 - printCostSharePct - logisticsSharePct - taxSharePct,
        (result.processingFee / totalCharged) * 100
      )
    : 0;
  const profitSharePct = Math.max(
    0,
    100 - printCostSharePct - logisticsSharePct - taxSharePct - feeSharePct
  );

  const availableServices = getAvailableServiceLevels(shippingConfig.region);

  const activePresetId =
    SHOP_PROFILE_PRESETS.find(
      (p) =>
        p.curve.minCost === curve.minCost &&
        p.curve.maxCost === curve.maxCost &&
        p.curve.maxMarkup === curve.maxMarkup &&
        p.curve.minMarkup === curve.minMarkup &&
        Math.abs(p.curve.steepness - curve.steepness) < 0.01
    )?.id ?? 'custom';

  return (
    <section id="calculator" aria-label="Pricing calculator">
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left Column: Cost & Quote Inputs */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="space-y-6">
            {/* Print Job / Preset Loader */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="job-name-input" className="block text-xs font-medium text-slate-700">
                  Print Job Name
                </label>
                <input
                  id="job-name-input"
                  type="text"
                  value={jobName}
                  onChange={(e) => onJobNameChange(e.target.value)}
                  placeholder="e.g. Die-Cut Stickers"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="preset-select" className="block text-xs font-medium text-slate-700">
                  Load Catalog Item
                </label>
                <select
                  id="preset-select"
                  value=""
                  onChange={handleSelectCatalogPreset}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-700 focus:border-blue-700 focus:bg-white focus:outline-none cursor-pointer"
                >
                  <option value="" disabled>
                    Select a print item...
                  </option>
                  {catalogItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({formatCurrency(item.cost)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Base Production Cost Input & Slider */}
            <div className="border-t border-slate-100 pt-5">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="base-cost-input" className="text-sm font-semibold text-slate-900">
                  Production Cost
                </label>
                <span className="text-xs text-slate-500">Enter unit or batch cost</span>
              </div>

              <div className="mt-2 flex items-center rounded-lg border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 focus-within:border-blue-700 focus-within:bg-white">
                <span className="font-mono text-xl font-medium text-slate-400">$</span>
                <input
                  id="base-cost-input"
                  type="number"
                  min="0.01"
                  step="0.10"
                  value={cost}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (Number.isFinite(val) && val >= 0) {
                      onCostChange(val);
                    }
                  }}
                  className="ml-1.5 w-full bg-transparent font-mono text-2xl font-semibold text-slate-900 tabular-nums focus:outline-none"
                />
              </div>

              <div className="mt-3.5">
                <input
                  type="range"
                  aria-label="Production cost slider"
                  min={0.5}
                  max={Math.max(400, curve.maxCost * 1.25)}
                  step={0.5}
                  value={Math.min(cost, Math.max(400, curve.maxCost * 1.25))}
                  onChange={(e) => onCostChange(parseFloat(e.target.value))}
                  className="press-slider w-full"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs text-slate-500">Quick test:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_TEST_COSTS.map((presetCost) => (
                      <button
                        key={presetCost}
                        type="button"
                        onClick={() => onCostChange(presetCost)}
                        className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                          Math.abs(cost - presetCost) < 0.01
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        ${presetCost}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Optional Itemized Print Cost Breakdown */}
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowItemized((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                >
                  {showItemized ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {showItemized ? 'Hide cost breakdown' : 'Break down paper, ink, finishing & packaging'}
                  </span>
                </button>

                {showItemized && (
                  <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                    <div>
                      <label htmlFor="cost-media" className="block text-xs text-slate-600">
                        Paper / Media ($)
                      </label>
                      <input
                        id="cost-media"
                        type="number"
                        min="0"
                        step="0.1"
                        value={breakdown.media}
                        onChange={(e) => handleBreakdownChange('media', parseFloat(e.target.value))}
                        className="mt-1 h-9 w-full rounded-md border border-slate-200 px-2.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="cost-ink" className="block text-xs text-slate-600">
                        Ink / Clicks ($)
                      </label>
                      <input
                        id="cost-ink"
                        type="number"
                        min="0"
                        step="0.1"
                        value={breakdown.ink}
                        onChange={(e) => handleBreakdownChange('ink', parseFloat(e.target.value))}
                        className="mt-1 h-9 w-full rounded-md border border-slate-200 px-2.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="cost-finishing" className="block text-xs text-slate-600">
                        Cut / Finishing ($)
                      </label>
                      <input
                        id="cost-finishing"
                        type="number"
                        min="0"
                        step="0.1"
                        value={breakdown.finishing}
                        onChange={(e) =>
                          handleBreakdownChange('finishing', parseFloat(e.target.value))
                        }
                        className="mt-1 h-9 w-full rounded-md border border-slate-200 px-2.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="cost-packaging" className="block text-xs text-slate-600">
                        Packaging / Box ($)
                      </label>
                      <input
                        id="cost-packaging"
                        type="number"
                        min="0"
                        step="0.1"
                        value={breakdown.packaging}
                        onChange={(e) =>
                          handleBreakdownChange('packaging', parseFloat(e.target.value))
                        }
                        className="mt-1 h-9 w-full rounded-md border border-slate-200 px-2.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* TOG.ink Shipping & Rush Production */}
            <div className="space-y-3.5 border-t border-slate-100 pt-5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">TOG.ink Shipping</span>
                {shippingConfig.handlingMode !== 'none' && (
                  <span className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                    +{formatCurrency(result.shippingCost + result.rushFee)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { value: 'passthrough', label: 'Pass-Through' },
                    { value: 'markup_included', label: 'Bake Into Cost' },
                    { value: 'none', label: 'Exclude' },
                  ] as Array<{ value: ShippingHandlingMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onShippingConfigChange({ ...shippingConfig, handlingMode: opt.value })
                    }
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      shippingConfig.handlingMode === opt.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {shippingConfig.handlingMode !== 'none' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="shipping-region" className="block text-xs font-medium text-slate-600">
                        Destination Zone
                      </label>
                      <select
                        id="shipping-region"
                        value={shippingConfig.region}
                        onChange={(e) => {
                          const nextRegion = e.target.value as ShippingRegion;
                          const nextService = normalizeServiceForRegion(
                            nextRegion,
                            shippingConfig.serviceLevel
                          );
                          onShippingConfigChange({
                            ...shippingConfig,
                            region: nextRegion,
                            serviceLevel: nextService,
                          });
                        }}
                        className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                      >
                        {SHIPPING_REGION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="shipping-service" className="block text-xs font-medium text-slate-600">
                        Shipping Method
                      </label>
                      <select
                        id="shipping-service"
                        value={result.shippingDetails.serviceLevel}
                        onChange={(e) =>
                          onShippingConfigChange({
                            ...shippingConfig,
                            serviceLevel: e.target.value as ShippingServiceLevel,
                          })
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                      >
                        {availableServices.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="rush-option" className="block text-xs font-medium text-slate-600">
                      Rush Production (Optional)
                    </label>
                    <select
                      id="rush-option"
                      value={shippingConfig.rushOption}
                      onChange={(e) =>
                        onShippingConfigChange({
                          ...shippingConfig,
                          rushOption: e.target.value as RushProductionOption,
                        })
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                    >
                      {RUSH_PRODUCTION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="text-xs text-slate-500">
                    <span>
                      Tier: <strong className="font-mono text-slate-700 tabular-nums">{result.shippingDetails.tierLabel}</strong>
                    </span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      Shipping: <strong className="font-mono text-slate-700 tabular-nums">{formatCurrency(result.shippingCost)}</strong>
                    </span>
                    {result.rushFee > 0 && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>
                          Rush: <strong className="font-mono text-slate-700 tabular-nums">{formatCurrency(result.rushFee)}</strong>
                        </span>
                      </>
                    )}
                    {result.shippingDetails.note && (
                      <p className="mt-1 text-[11px] text-slate-500">{result.shippingDetails.note}</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Rounding & Processing Fee Controls */}
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <div>
                <span className="block text-xs font-medium text-slate-700">Price Rounding</span>
                <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { value: 'none', label: 'Exact' },
                      { value: '99', label: '.99' },
                      { value: '95', label: '.95' },
                      { value: '00', label: '.00' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onRoundingChange(opt.value)}
                      className={`rounded-md py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        rounding === opt.value
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="fee-toggle"
                    className="text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Account for card/checkout fees
                  </label>
                  <button
                    id="fee-toggle"
                    type="button"
                    role="switch"
                    aria-checked={feeConfig.enabled}
                    onClick={() =>
                      onFeeConfigChange({ ...feeConfig, enabled: !feeConfig.enabled })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      feeConfig.enabled ? 'bg-blue-700' : 'bg-slate-200'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        feeConfig.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {feeConfig.enabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="fee-pct" className="block text-xs text-slate-500">
                        Rate (%)
                      </label>
                      <input
                        id="fee-pct"
                        type="number"
                        min="0"
                        max="25"
                        step="0.1"
                        value={feeConfig.percentFee}
                        onChange={(e) =>
                          onFeeConfigChange({
                            ...feeConfig,
                            percentFee: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className="mt-1 h-9 w-full rounded-md border border-slate-200 px-2.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="fee-fixed" className="block text-xs text-slate-500">
                        Fixed ($)
                      </label>
                      <input
                        id="fee-fixed"
                        type="number"
                        min="0"
                        max="10"
                        step="0.05"
                        value={feeConfig.fixedFee}
                        onChange={(e) =>
                          onFeeConfigChange({
                            ...feeConfig,
                            fixedFee: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className="mt-1 h-9 w-full rounded-md border border-slate-200 px-2.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Sales Tax Controls */}
              <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="tax-toggle"
                    className="text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Collect customer sales tax
                  </label>
                  <button
                    id="tax-toggle"
                    type="button"
                    role="switch"
                    aria-checked={taxConfig.enabled}
                    onClick={() =>
                      onTaxConfigChange({ ...taxConfig, enabled: !taxConfig.enabled })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      taxConfig.enabled ? 'bg-blue-700' : 'bg-slate-200'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        taxConfig.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {taxConfig.enabled && (
                  <div className="space-y-2.5">
                    <div className="flex items-end gap-3">
                      <div className="flex-1">
                        <label htmlFor="tax-rate" className="block text-xs text-slate-500">
                          Tax Rate (%)
                        </label>
                        <input
                          id="tax-rate"
                          type="number"
                          min="0"
                          max="30"
                          step="0.05"
                          value={taxConfig.ratePct}
                          onChange={(e) =>
                            onTaxConfigChange({
                              ...taxConfig,
                              ratePct: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          className="mt-1 h-9 w-full rounded-md border border-slate-200 px-2.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                        />
                      </div>

                      {suggestedStateTax && (
                        <button
                          type="button"
                          onClick={() =>
                            onTaxConfigChange({
                              ...taxConfig,
                              ratePct: suggestedStateTax.rate,
                            })
                          }
                          className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Use {suggestedStateTax.label} ({suggestedStateTax.rate}%)
                        </button>
                      )}
                    </div>

                    {shippingConfig.handlingMode === 'passthrough' && (
                      <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={taxConfig.taxShipping}
                          onChange={(e) =>
                            onTaxConfigChange({
                              ...taxConfig,
                              taxShipping: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                        />
                        <span>Apply sales tax to shipping &amp; rush fees</span>
                      </label>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleSaveCurrentJob}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 cursor-pointer"
            >
              {savedNotice ? 'Added to Catalog Price Sheet' : 'Add Current Job to Catalog Sheet'}
            </button>
          </div>
        </div>

        {/* Right Column: Live Price Output & Dynamic Scaling Rules */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          {/* Primary Output Section */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {taxConfig.enabled ? 'Total Customer Charge (Incl. Tax)' : 'Recommended Customer Quote'}
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                {mode === 'curve' ? 'Dynamic Inverse Curve' : 'Cost Bracket Tiers'}
                {shippingConfig.handlingMode === 'passthrough' && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>Includes Pass-Through Shipping</span>
                  </>
                )}
                {shippingConfig.handlingMode === 'markup_included' && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>Shipping Marked Up</span>
                  </>
                )}
              </span>
              {rounding !== 'none' && (
                <span>
                  Pre-tax unrounded: <span className="font-mono tabular-nums">{formatCurrency(result.rawSellingPrice)}</span>
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <div className="font-mono text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl tabular-nums">
                  {formatCurrency(taxConfig.enabled ? result.customerTotal : result.sellingPrice)}
                </div>
                {(shippingConfig.handlingMode === 'passthrough' || taxConfig.enabled) && (
                  <p className="mt-1 text-xs text-slate-500">
                    {shippingConfig.handlingMode === 'passthrough' ? (
                      <>
                        Print item{' '}
                        <span className="font-mono font-medium text-slate-700 tabular-nums">
                          {formatCurrency(result.sellingPrice - result.shippingCost - result.rushFee)}
                        </span>{' '}
                        + Shipping{' '}
                        <span className="font-mono font-medium text-slate-700 tabular-nums">
                          {formatCurrency(result.shippingCost + result.rushFee)}
                        </span>
                      </>
                    ) : (
                      <>
                        Pre-tax quote{' '}
                        <span className="font-mono font-medium text-slate-700 tabular-nums">
                          {formatCurrency(result.sellingPrice)}
                        </span>
                      </>
                    )}
                    {taxConfig.enabled && (
                      <>
                        {' '}
                        + Tax{' '}
                        <span className="font-mono font-medium text-slate-700 tabular-nums">
                          {formatCurrency(result.salesTaxAmount)}
                        </span>{' '}
                        ({taxConfig.ratePct.toFixed(2)}%)
                      </>
                    )}
                  </p>
                )}
              </div>

              <div className="text-right">
                <div className="text-xs font-medium text-slate-500">Applied Markup</div>
                <div className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
                  +{formatPercent(result.effectiveMarkupPct)}
                </div>
              </div>
            </div>

            {/* 4-Column Metric Strip */}
            <div className="mt-5 grid grid-cols-2 divide-y divide-slate-100 border-y border-slate-100 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="py-3 sm:pr-4">
                <div className="text-xs text-slate-500">TOG.ink Print Cost</div>
                <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(result.cost)}
                </div>
              </div>

              <div className="py-3 sm:px-4">
                <div className="text-xs text-slate-500">Shipping &amp; Rush</div>
                <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {shippingConfig.handlingMode === 'none'
                    ? 'Excluded'
                    : formatCurrency(result.shippingCost + result.rushFee)}
                </div>
              </div>

              <div className="py-3 sm:px-4">
                <div className="text-xs text-slate-500">
                  {taxConfig.enabled ? `Sales Tax (${taxConfig.ratePct.toFixed(1)}%)` : `Gross Profit (${formatPercent(result.grossMarginPct, 0)})`}
                </div>
                <div
                  className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                    taxConfig.enabled ? 'text-slate-900' : 'text-emerald-700'
                  }`}
                >
                  {taxConfig.enabled
                    ? formatCurrency(result.salesTaxAmount)
                    : formatCurrency(result.grossProfit)}
                </div>
              </div>

              <div className="py-3 sm:pl-4">
                <div className="text-xs text-slate-500">
                  {feeConfig.enabled ? 'Net Profit (After Fee)' : 'Gross Profit'}
                </div>
                <div
                  className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                    (feeConfig.enabled ? result.netProfit : result.grossProfit) >= 0
                      ? 'text-emerald-700'
                      : 'text-red-600'
                  }`}
                >
                  {formatCurrency(feeConfig.enabled ? result.netProfit : result.grossProfit)}
                </div>
              </div>
            </div>

            {/* Price Breakdown Composition Bar */}
            <div className="mt-4">
              <div
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                role="img"
                aria-label={`Price composition: ${printCostSharePct.toFixed(0)}% print cost, ${logisticsSharePct.toFixed(0)}% shipping, ${taxSharePct.toFixed(0)}% sales tax, ${profitSharePct.toFixed(0)}% profit`}
              >
                <div
                  className="bg-slate-400 transition-all duration-150"
                  style={{ width: `${printCostSharePct}%` }}
                />
                {logisticsSharePct > 0 && (
                  <div
                    className="bg-blue-400 transition-all duration-150"
                    style={{ width: `${logisticsSharePct}%` }}
                  />
                )}
                {taxSharePct > 0 && (
                  <div
                    className="bg-slate-700 transition-all duration-150"
                    style={{ width: `${taxSharePct}%` }}
                  />
                )}
                {feeSharePct > 0 && (
                  <div
                    className="bg-amber-500 transition-all duration-150"
                    style={{ width: `${feeSharePct}%` }}
                  />
                )}
                <div
                  className="bg-emerald-600 transition-all duration-150"
                  style={{ width: `${profitSharePct}%` }}
                />
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-slate-400" aria-hidden="true" />
                  <span>
                    Print Cost ({printCostSharePct.toFixed(1)}%)
                  </span>
                </span>
                {logisticsSharePct > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-xs bg-blue-400" aria-hidden="true" />
                    <span>
                      Shipping &amp; Rush ({logisticsSharePct.toFixed(1)}%)
                    </span>
                  </span>
                )}
                {taxConfig.enabled && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-xs bg-slate-700" aria-hidden="true" />
                    <span>
                      Sales Tax ({formatCurrency(result.salesTaxAmount)})
                    </span>
                  </span>
                )}
                {feeConfig.enabled && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-xs bg-amber-500" aria-hidden="true" />
                    <span>
                      Checkout Fee ({formatCurrency(result.processingFee)})
                    </span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-emerald-600" aria-hidden="true" />
                  <span>
                    {feeConfig.enabled ? 'Net Profit' : 'Gross Profit'} ({profitSharePct.toFixed(1)}%)
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Dynamic Markup Configuration Section */}
          <div className="mt-6 border-t border-slate-200 pt-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Dynamic Markup Scaling Rules
                </h2>
                <p className="text-xs text-slate-500">
                  Configure how markup percentage drops as production cost increases.
                </p>
              </div>

              <div className="inline-flex items-center rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => onModeChange('curve')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'curve'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Inverse Curve
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange('brackets')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'brackets'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cost Brackets
                </button>
              </div>
            </div>

            {mode === 'curve' ? (
              <div className="mt-4 space-y-4">
                {/* Profile Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">Shop profile:</span>
                  {SHOP_PROFILE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onCurveChange({ ...preset.curve })}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        activePresetId === preset.id
                          ? 'border-blue-700 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Anchor Controls */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label htmlFor="min-cost-anchor" className="block text-xs font-medium text-slate-600">
                      Low-Cost Anchor ($)
                    </label>
                    <input
                      id="min-cost-anchor"
                      type="number"
                      min="0.1"
                      step="0.5"
                      value={curve.minCost}
                      onChange={(e) => {
                        const val = Math.max(0.1, parseFloat(e.target.value) || 0.1);
                        onCurveChange({
                          ...curve,
                          minCost: val,
                          maxCost: Math.max(val + 1, curve.maxCost),
                        });
                      }}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="max-markup-anchor" className="block text-xs font-medium text-slate-600">
                      Max Markup (%)
                    </label>
                    <input
                      id="max-markup-anchor"
                      type="number"
                      min="1"
                      max="2000"
                      step="5"
                      value={curve.maxMarkup}
                      onChange={(e) => {
                        const val = Math.max(1, parseFloat(e.target.value) || 1);
                        onCurveChange({
                          ...curve,
                          maxMarkup: val,
                          minMarkup: Math.min(curve.minMarkup, val),
                        });
                      }}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-sm text-blue-700 font-medium tabular-nums focus:border-blue-700 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="max-cost-anchor" className="block text-xs font-medium text-slate-600">
                      High-Cost Anchor ($)
                    </label>
                    <input
                      id="max-cost-anchor"
                      type="number"
                      min="1"
                      step="5"
                      value={curve.maxCost}
                      onChange={(e) => {
                        const val = Math.max(curve.minCost + 1, parseFloat(e.target.value) || curve.minCost + 1);
                        onCurveChange({ ...curve, maxCost: val });
                      }}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="min-markup-anchor" className="block text-xs font-medium text-slate-600">
                      Min Markup (%)
                    </label>
                    <input
                      id="min-markup-anchor"
                      type="number"
                      min="0"
                      max="1000"
                      step="1"
                      value={curve.minMarkup}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(curve.maxMarkup, parseFloat(e.target.value) || 0));
                        onCurveChange({ ...curve, minMarkup: val });
                      }}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-sm text-blue-700 font-medium tabular-nums focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Steepness Slider */}
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="steepness-slider" className="font-medium text-slate-700">
                      Curve Drop-Off Steepness
                    </label>
                    <span className="font-mono font-medium text-slate-900 tabular-nums">
                      {curve.steepness.toFixed(2)}×{' '}
                      <span className="font-sans font-normal text-slate-500">
                        ({curve.steepness < 0.85 ? 'Gradual' : curve.steepness > 1.5 ? 'Aggressive' : 'Balanced'})
                      </span>
                    </span>
                  </div>
                  <input
                    id="steepness-slider"
                    type="range"
                    min="0.4"
                    max="2.5"
                    step="0.05"
                    value={curve.steepness}
                    onChange={(e) =>
                      onCurveChange({ ...curve, steepness: parseFloat(e.target.value) })
                    }
                    className="press-slider mt-2 w-full"
                  />
                </div>

                {!isMonotonic && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                      <span>
                        Steepness is high relative to your cost span, which can cause selling price to dip slightly in mid-tiers.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCurveChange({ ...curve, steepness: 1.0 })}
                      className="rounded-md bg-amber-900 px-2.5 py-1 font-medium text-white hover:bg-amber-800 whitespace-nowrap cursor-pointer"
                    >
                      Balance Curve
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                        <th className="px-3 py-2 font-medium">Cost Threshold</th>
                        <th className="px-3 py-2 font-medium text-right">Markup %</th>
                        <th className="w-10 px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {brackets.map((b) => (
                        <tr key={b.id}>
                          <td className="px-3 py-2">
                            {b.upToCost === null ? (
                              <span className="font-medium text-slate-600">
                                Above highest tier (Catch-all)
                              </span>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <span className="text-slate-500">Up to $</span>
                                <input
                                  type="number"
                                  min="0.5"
                                  step="1"
                                  aria-label="Bracket max cost"
                                  value={b.upToCost}
                                  onChange={(e) =>
                                    handleBracketChange(b.id, 'upToCost', parseFloat(e.target.value))
                                  }
                                  className="h-7 w-20 rounded border border-slate-200 px-2 font-mono text-xs tabular-nums focus:border-blue-700 focus:outline-none"
                                />
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min="0"
                                step="5"
                                aria-label="Bracket markup percentage"
                                value={b.markupPct}
                                onChange={(e) =>
                                  handleBracketChange(b.id, 'markupPct', parseFloat(e.target.value))
                                }
                                className="h-7 w-20 rounded border border-slate-200 px-2 text-right font-mono text-xs font-medium text-blue-700 tabular-nums focus:border-blue-700 focus:outline-none"
                              />
                              <span className="font-mono text-slate-400">%</span>
                            </div>
                          </td>
                          <td className="px-2 py-2 text-right">
                            {b.upToCost !== null && (
                              <button
                                type="button"
                                onClick={() => handleRemoveBracket(b.id)}
                                aria-label="Remove tier"
                                className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  onClick={handleAddBracket}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Cost Bracket</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
