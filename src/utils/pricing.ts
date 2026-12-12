import {
  ShippingCalculationResult,
  ShippingConfig,
  calculateTogShipping,
} from './shipping';

export type PricingModelMode = 'curve' | 'brackets';

export type RoundingMode = 'none' | '99' | '95' | '00';

export interface CurveConfig {
  minCost: number;      // Cost anchor where markup reaches maxMarkup (e.g. $2.00)
  maxCost: number;      // Cost anchor where markup settles to minMarkup (e.g. $250.00)
  maxMarkup: number;    // Markup % at or below minCost (e.g. 250%)
  minMarkup: number;    // Markup % at or above maxCost (e.g. 45%)
  steepness: number;    // Decay exponent (0.4 = gradual, 1.0 = balanced, 2.2 = steep drop)
}

export interface CostBracket {
  id: string;
  upToCost: number | null; // null represents "above previous bracket" (catch-all)
  markupPct: number;
}

export interface FeeConfig {
  enabled: boolean;
  percentFee: number; // e.g., 2.9%
  fixedFee: number;   // e.g., $0.30
}

export interface TaxConfig {
  enabled: boolean;
  ratePct: number;       // Combined state + local rate (%)
  taxShipping: boolean;  // Whether sales tax applies to shipping/rush
}

export interface PrintCostBreakdown {
  media: number;
  ink: number;
  finishing: number;
  packaging: number;
}

export interface PrintProductItem {
  id: string;
  sku?: string;
  name: string;
  category: string;
  printProcess?: string;
  size?: string;
  paperMedia?: string;
  trim?: string;
  flap?: string;
  quantity?: string;
  quantityMin?: number;
  quantityMax?: number;
  quantityIncrement?: number;
  unitLabel: string;
  cost: number;
}

export const CATALOG_TRIM_OPTIONS = [
  { label: 'Square Corners', image: '/assets/aistudio/square_0ea3f84f.jpg' },
  { label: 'Rounded Corners', image: '/assets/aistudio/rounded_477bf5d1.jpg' },
  { label: 'Arch', image: '/assets/aistudio/arch_92593bf8.jpg' },
  { label: 'Deckle', image: '/assets/aistudio/deckle_c329e099.jpg' },
  { label: 'Crest', image: '/assets/aistudio/crest_49a204e4.jpg' },
  { label: 'Ticket', image: '/assets/aistudio/ticket_8d6f604d.jpg' },
  { label: 'Scallop', image: '/assets/aistudio/scallop_61dbf2eb.jpg' },
] as const;

export const TRIM_IMAGE_BY_LABEL: Record<string, string> = Object.fromEntries(
  CATALOG_TRIM_OPTIONS.map((opt) => [opt.label, opt.image])
);

export function splitCatalogOptionList(raw?: string): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '—') return [];
  return trimmed
    .split(',')
    .map((part) => part.trim())
    .filter((part) => Boolean(part) && part !== '—');
}

export function parsePaperMediaUnitCost(option: string): number {
  const match = option.match(/\+\s*\$\s*([0-9]+(?:\.[0-9]+)?)/);
  if (!match) return 0;
  const parsed = parseFloat(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export interface CatalogQuantitySchedule {
  min: number;
  max: number;
  increment: number;
  discreteValues: number[] | null;
  displayLabel: string;
}

export function parseCatalogQuantitySchedule(item: PrintProductItem): CatalogQuantitySchedule {
  const MAX_LIMIT = 9999;
  const fmt = (n: number) => n.toLocaleString('en-US');

  let min = 1;
  let max = 1;
  let increment = 1;

  if (
    typeof item.quantityMin === 'number' &&
    typeof item.quantityMax === 'number' &&
    typeof item.quantityIncrement === 'number' &&
    Number.isFinite(item.quantityMin) &&
    Number.isFinite(item.quantityMax) &&
    Number.isFinite(item.quantityIncrement)
  ) {
    min = Math.min(MAX_LIMIT, Math.max(1, Math.round(item.quantityMin)));
    max = Math.min(MAX_LIMIT, Math.max(min, Math.round(item.quantityMax)));
    increment = Math.min(MAX_LIMIT, Math.max(1, Math.round(item.quantityIncrement)));
  } else {
    const rawQty = (item.quantity || '').trim().replace(/,/g, '');
    const rangeMatch = rawQty.match(/^(\d+)\s*[–-]\s*(\d+)(?:\s*\(by\s*(\d+)\))?$/i);
    if (rangeMatch) {
      min = Math.min(MAX_LIMIT, Math.max(1, Number(rangeMatch[1])));
      max = Math.min(MAX_LIMIT, Math.max(min, Number(rangeMatch[2])));
      increment = rangeMatch[3]
        ? Math.min(MAX_LIMIT, Math.max(1, Number(rangeMatch[3])))
        : 10;
    } else {
      const singleMatch = rawQty.match(/^(\d+)$/);
      if (singleMatch) {
        const val = Math.min(MAX_LIMIT, Math.max(1, Number(singleMatch[1])));
        min = val;
        max = val;
        increment = 1;
      }
    }
  }

  const totalSteps = Math.floor((max - min) / increment) + 1;
  let discreteValues: number[] | null = null;
  if (totalSteps >= 1 && totalSteps <= 250) {
    const list: number[] = [];
    for (let q = min; q <= max; q += increment) {
      list.push(q);
    }
    discreteValues = list;
  }

  const displayLabel =
    min === max ? fmt(min) : `${fmt(min)}–${fmt(max)} (by ${fmt(increment)})`;

  return {
    min,
    max,
    increment,
    discreteValues,
    displayLabel,
  };
}

export interface ShopProfilePreset {
  id: string;
  label: string;
  summary: string;
  curve: CurveConfig;
}

export interface PriceCalculationResult {
  cost: number;
  shippingCost: number;
  rushFee: number;
  totalFulfillmentCost: number;
  shippingDetails: ShippingCalculationResult;
  rawMarkupPct: number;
  rawSellingPrice: number;
  sellingPrice: number;     // Pre-tax subtotal (print + shipping/rush)
  taxableAmount: number;
  salesTaxAmount: number;
  customerTotal: number;    // Total charged to customer (sellingPrice + salesTaxAmount)
  effectiveMarkupPct: number;
  grossProfit: number;
  grossMarginPct: number;
  processingFee: number;
  netProfit: number;
  netMarginPct: number;
}

export const SHOP_PROFILE_PRESETS: ShopProfilePreset[] = [
  {
    id: 'standard',
    label: 'Standard Print Shop',
    summary: 'Balances fixed handling costs on small runs with competitive large-order quotes.',
    curve: {
      minCost: 2,
      maxCost: 250,
      maxMarkup: 250,
      minMarkup: 45,
      steepness: 1.15,
    },
  },
  {
    id: 'boutique',
    label: 'Boutique & Art Prints',
    summary: 'Higher floor margins for custom packaging, fine art paper, and Etsy/Shopify storefronts.',
    curve: {
      minCost: 3,
      maxCost: 200,
      maxMarkup: 320,
      minMarkup: 75,
      steepness: 1.0,
    },
  },
  {
    id: 'wholesale',
    label: 'Trade & Bulk Runs',
    summary: 'Tighter spreads designed for agencies, resellers, and high-volume commercial accounts.',
    curve: {
      minCost: 5,
      maxCost: 500,
      maxMarkup: 160,
      minMarkup: 28,
      steepness: 1.35,
    },
  },
];

export const DEFAULT_BRACKETS: CostBracket[] = [
  { id: 'b1', upToCost: 5, markupPct: 240 },
  { id: 'b2', upToCost: 20, markupPct: 165 },
  { id: 'b3', upToCost: 60, markupPct: 110 },
  { id: 'b4', upToCost: 150, markupPct: 70 },
  { id: 'b5', upToCost: null, markupPct: 45 },
];

export const DEFAULT_CATALOG_ITEMS: PrintProductItem[] = [
  {
    id: 'sku-1',
    name: 'Sample Proof Card',
    category: 'Proofs',
    printProcess: 'Digital Flat',
    size: '4.25×5.5"',
    paperMedia: '110 lb Matte Cover',
    trim: 'Full Bleed / Straight',
    flap: '—',
    quantity: '1',
    unitLabel: 'Single card',
    cost: 1.8,
  },
  {
    id: 'sku-2',
    name: 'Heavyweight Art Poster 18×24"',
    category: 'Posters',
    printProcess: 'Wide-Format Inkjet',
    size: '18×24"',
    paperMedia: '80 lb Matte Poster',
    trim: 'Straight Cut',
    flap: '—',
    quantity: '1',
    unitLabel: '1 print',
    cost: 6.2,
  },
  {
    id: 'sku-3',
    name: 'Die-Cut Vinyl Stickers',
    category: 'Stickers',
    printProcess: 'Eco-Solvent Print & Cut',
    size: '3×3"',
    paperMedia: '4 mil Matte Vinyl',
    trim: 'Custom Die-Cut',
    flap: '—',
    quantity: '500',
    unitLabel: '500 pack',
    cost: 8.5,
  },
  {
    id: 'sku-4',
    name: 'Matte Business Cards',
    category: 'Stationery',
    printProcess: 'Digital Flat',
    size: '3.5×2"',
    paperMedia: '120 lb Eggshell Cover',
    trim: 'Square Corners',
    flap: '—',
    quantity: '1,000',
    unitLabel: '1,000 pcs',
    cost: 14.0,
  },
  {
    id: 'sku-5',
    name: 'Tri-Fold Brochures',
    category: 'Marketing',
    printProcess: 'Digital Offset',
    size: '8.5×11"',
    paperMedia: '100 lb Gloss Text',
    trim: 'Full Bleed · Tri-Fold',
    flap: '—',
    quantity: '500',
    unitLabel: '500 pcs',
    cost: 42.0,
  },
  {
    id: 'sku-6',
    name: 'Retractable Roll-Up Banner',
    category: 'Signage',
    printProcess: 'Latex Wide-Format',
    size: '33×81"',
    paperMedia: '13 oz Curl-Free Vinyl',
    trim: 'Hemmed & Installed',
    flap: '—',
    quantity: '1',
    unitLabel: '33×81" stand',
    cost: 58.0,
  },
  {
    id: 'sku-7',
    name: 'Outdoor Vinyl Banner',
    category: 'Large Format',
    printProcess: 'UV Roll-to-Roll',
    size: '4×8 ft',
    paperMedia: '13 oz Scrim Vinyl',
    trim: 'Hemmed w/ Grommets',
    flap: '—',
    quantity: '1',
    unitLabel: '4×8 ft',
    cost: 74.0,
  },
  {
    id: 'sku-8',
    name: 'Saddle-Stitch Catalog',
    category: 'Booklets',
    printProcess: 'Offset Litho',
    size: '8.5×11"',
    paperMedia: '80 lb Silk Text / Cover',
    trim: '3-Knife Face Trim',
    flap: '—',
    quantity: '250',
    unitLabel: '250 pcs',
    cost: 185.0,
  },
  {
    id: 'sku-9',
    name: 'Trade Show Tension Backdrop',
    category: 'Displays',
    printProcess: 'Dye Sublimation',
    size: '10×8 ft',
    paperMedia: '8.8 oz Stretch Fabric',
    trim: 'Sewn Pillowcase',
    flap: '—',
    quantity: '1',
    unitLabel: '10×8 ft',
    cost: 310.0,
  },
];

/**
 * Computes the dynamic markup percentage for a given cost.
 * Lower cost yields a higher markup percentage; higher cost yields a lower markup percentage.
 */
export function calculateDynamicMarkup(
  cost: number,
  curve: CurveConfig,
  brackets: CostBracket[],
  mode: PricingModelMode
): number {
  const safeCost = Math.max(0, Number.isFinite(cost) ? cost : 0);

  if (mode === 'brackets') {
    const finiteBrackets = brackets
      .filter((b): b is CostBracket & { upToCost: number } => b.upToCost !== null && Number.isFinite(b.upToCost))
      .sort((a, b) => a.upToCost - b.upToCost);

    for (const bracket of finiteBrackets) {
      if (safeCost <= bracket.upToCost) {
        return Math.max(0, bracket.markupPct);
      }
    }

    const catchAll = brackets.find((b) => b.upToCost === null);
    if (catchAll) {
      return Math.max(0, catchAll.markupPct);
    }
    return finiteBrackets.length > 0 ? Math.max(0, finiteBrackets[finiteBrackets.length - 1].markupPct) : 50;
  }

  // Smooth inverse logarithmic-power decay curve
  const minC = Math.max(0.01, curve.minCost);
  const maxC = Math.max(minC + 0.01, curve.maxCost);
  const hiM = Math.max(curve.minMarkup, curve.maxMarkup);
  const loM = Math.min(curve.minMarkup, curve.maxMarkup);
  const k = Math.max(0.2, Math.min(3.0, curve.steepness));

  if (safeCost <= minC) {
    return hiM;
  }
  if (safeCost >= maxC) {
    return loM;
  }

  const t = Math.log(safeCost / minC) / Math.log(maxC / minC);
  const clampedT = Math.max(0, Math.min(1, t));
  return loM + (hiM - loM) * Math.pow(1 - clampedT, k);
}

export function applyRounding(rawPrice: number, cost: number, mode: RoundingMode): number {
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) {
    return 0;
  }
  if (mode === 'none') {
    return Math.round(rawPrice * 100) / 100;
  }

  const whole = Math.floor(rawPrice);
  let rounded = rawPrice;

  if (mode === '99') {
    const candidate = whole + 0.99;
    const altLow = Math.max(0.99, whole - 0.01);
    rounded = Math.abs(rawPrice - candidate) <= Math.abs(rawPrice - altLow) ? candidate : altLow;
    if (rounded < cost) {
      rounded = whole + 0.99;
    }
  } else if (mode === '95') {
    const candidate = whole + 0.95;
    const altLow = Math.max(0.95, whole - 0.05);
    rounded = Math.abs(rawPrice - candidate) <= Math.abs(rawPrice - altLow) ? candidate : altLow;
    if (rounded < cost) {
      rounded = whole + 0.95;
    }
  } else if (mode === '00') {
    rounded = Math.ceil(rawPrice);
  }

  return Math.round(Math.max(cost, rounded) * 100) / 100;
}

const DEFAULT_DISABLED_SHIPPING: ShippingConfig = {
  handlingMode: 'none',
  region: 'us_contiguous',
  serviceLevel: 'ground',
  rushOption: 'none',
};

const DEFAULT_DISABLED_TAX: TaxConfig = {
  enabled: false,
  ratePct: 0,
  taxShipping: true,
};

const US_STATE_BASE_TAX_RATES: Record<string, { label: string; rate: number }> = {
  AL: { label: 'AL', rate: 4.0 },
  AK: { label: 'AK', rate: 0.0 },
  AZ: { label: 'AZ', rate: 5.6 },
  AR: { label: 'AR', rate: 6.5 },
  CA: { label: 'CA', rate: 7.25 },
  CO: { label: 'CO', rate: 2.9 },
  CT: { label: 'CT', rate: 6.35 },
  DE: { label: 'DE', rate: 0.0 },
  DC: { label: 'DC', rate: 6.0 },
  FL: { label: 'FL', rate: 6.0 },
  GA: { label: 'GA', rate: 4.0 },
  HI: { label: 'HI', rate: 4.0 },
  ID: { label: 'ID', rate: 6.0 },
  IL: { label: 'IL', rate: 6.25 },
  IN: { label: 'IN', rate: 7.0 },
  IA: { label: 'IA', rate: 6.0 },
  KS: { label: 'KS', rate: 6.5 },
  KY: { label: 'KY', rate: 6.0 },
  LA: { label: 'LA', rate: 4.45 },
  ME: { label: 'ME', rate: 5.5 },
  MD: { label: 'MD', rate: 6.0 },
  MA: { label: 'MA', rate: 6.25 },
  MI: { label: 'MI', rate: 6.0 },
  MN: { label: 'MN', rate: 6.875 },
  MS: { label: 'MS', rate: 7.0 },
  MO: { label: 'MO', rate: 4.225 },
  MT: { label: 'MT', rate: 0.0 },
  NE: { label: 'NE', rate: 5.5 },
  NV: { label: 'NV', rate: 6.85 },
  NH: { label: 'NH', rate: 0.0 },
  NJ: { label: 'NJ', rate: 6.625 },
  NM: { label: 'NM', rate: 5.125 },
  NY: { label: 'NY', rate: 4.0 },
  NC: { label: 'NC', rate: 4.75 },
  ND: { label: 'ND', rate: 5.0 },
  OH: { label: 'OH', rate: 5.75 },
  OK: { label: 'OK', rate: 4.5 },
  OR: { label: 'OR', rate: 0.0 },
  PA: { label: 'PA', rate: 6.0 },
  RI: { label: 'RI', rate: 7.0 },
  SC: { label: 'SC', rate: 6.0 },
  SD: { label: 'SD', rate: 4.2 },
  TN: { label: 'TN', rate: 7.0 },
  TX: { label: 'TX', rate: 6.25 },
  UT: { label: 'UT', rate: 6.1 },
  VT: { label: 'VT', rate: 6.0 },
  VA: { label: 'VA', rate: 5.3 },
  WA: { label: 'WA', rate: 6.5 },
  WV: { label: 'WV', rate: 6.0 },
  WI: { label: 'WI', rate: 5.0 },
  WY: { label: 'WY', rate: 4.0 },
};

const CANADA_PROVINCE_TAX_RATES: Record<string, { label: string; rate: number }> = {
  AB: { label: 'AB (GST)', rate: 5.0 },
  BC: { label: 'BC (GST+PST)', rate: 12.0 },
  MB: { label: 'MB (GST+PST)', rate: 12.0 },
  NB: { label: 'NB (HST)', rate: 15.0 },
  NL: { label: 'NL (HST)', rate: 15.0 },
  NS: { label: 'NS (HST)', rate: 15.0 },
  NT: { label: 'NT (GST)', rate: 5.0 },
  NU: { label: 'NU (GST)', rate: 5.0 },
  ON: { label: 'ON (HST)', rate: 13.0 },
  PE: { label: 'PE (HST)', rate: 15.0 },
  QC: { label: 'QC (GST+QST)', rate: 14.975 },
  SK: { label: 'SK (GST+PST)', rate: 11.0 },
  YT: { label: 'YT (GST)', rate: 5.0 },
};

export function getSuggestedTaxRate(
  country: string,
  state: string
): { label: string; rate: number } | null {
  const code = state.trim().toUpperCase();
  if (!code) return null;
  if (country.trim().toLowerCase() === 'canada' || CANADA_PROVINCE_TAX_RATES[code]) {
    return CANADA_PROVINCE_TAX_RATES[code] ?? null;
  }
  return US_STATE_BASE_TAX_RATES[code] ?? null;
}

export function calculatePriceDetails(
  cost: number,
  curve: CurveConfig,
  brackets: CostBracket[],
  mode: PricingModelMode,
  rounding: RoundingMode,
  feeConfig: FeeConfig,
  shippingConfig: ShippingConfig = DEFAULT_DISABLED_SHIPPING,
  taxConfig: TaxConfig = DEFAULT_DISABLED_TAX
): PriceCalculationResult {
  const safeCost = Math.max(0, Number.isFinite(cost) ? cost : 0);
  const shippingDetails = calculateTogShipping(safeCost, shippingConfig);
  const shippingCost = shippingDetails.shippingCost;
  const rushFee = shippingDetails.rushFee;
  const logisticsCost = shippingDetails.totalLogisticsCost;
  const totalFulfillmentCost = Math.round((safeCost + logisticsCost) * 100) / 100;

  let rawMarkupPct = 0;
  let rawSellingPrice = 0;

  if (shippingConfig.handlingMode === 'markup_included') {
    rawMarkupPct = calculateDynamicMarkup(totalFulfillmentCost, curve, brackets, mode);
    rawSellingPrice = totalFulfillmentCost * (1 + rawMarkupPct / 100);
  } else {
    rawMarkupPct = calculateDynamicMarkup(safeCost, curve, brackets, mode);
    rawSellingPrice = safeCost * (1 + rawMarkupPct / 100) + logisticsCost;
  }

  const sellingPrice = applyRounding(rawSellingPrice, totalFulfillmentCost, rounding);

  const taxableAmount =
    taxConfig.enabled && sellingPrice > 0
      ? Math.max(
          0,
          taxConfig.taxShipping || shippingConfig.handlingMode !== 'passthrough'
            ? sellingPrice
            : sellingPrice - logisticsCost
        )
      : 0;

  const safeTaxRate = Math.max(0, Number.isFinite(taxConfig.ratePct) ? taxConfig.ratePct : 0);
  const salesTaxAmount =
    taxConfig.enabled && taxableAmount > 0
      ? Math.round(taxableAmount * (safeTaxRate / 100) * 100) / 100
      : 0;

  const customerTotal = Math.round((sellingPrice + salesTaxAmount) * 100) / 100;

  const effectiveMarkupPct =
    shippingConfig.handlingMode === 'markup_included'
      ? totalFulfillmentCost > 0
        ? ((sellingPrice - totalFulfillmentCost) / totalFulfillmentCost) * 100
        : rawMarkupPct
      : safeCost > 0
        ? ((sellingPrice - logisticsCost - safeCost) / safeCost) * 100
        : rawMarkupPct;

  const grossProfit = sellingPrice - totalFulfillmentCost;
  const grossMarginPct = sellingPrice > 0 ? (grossProfit / sellingPrice) * 100 : 0;

  // Card processing fees apply to the full charged total (including shipping & sales tax)
  const processingFee =
    feeConfig.enabled && customerTotal > 0
      ? Math.round((customerTotal * (feeConfig.percentFee / 100) + feeConfig.fixedFee) * 100) / 100
      : 0;

  const netProfit = grossProfit - processingFee;
  const netMarginPct = sellingPrice > 0 ? (netProfit / sellingPrice) * 100 : 0;

  return {
    cost: safeCost,
    shippingCost,
    rushFee,
    totalFulfillmentCost,
    shippingDetails,
    rawMarkupPct,
    rawSellingPrice,
    sellingPrice,
    taxableAmount,
    salesTaxAmount,
    customerTotal,
    effectiveMarkupPct,
    grossProfit,
    grossMarginPct,
    processingFee,
    netProfit,
    netMarginPct,
  };
}

/**
 * Checks whether an aggressive steepness on a tight cost range causes
 * total selling price to temporarily dip as cost increases.
 */
export function checkCurveMonotonicity(curve: CurveConfig): boolean {
  const minC = Math.max(0.01, curve.minCost);
  const maxC = Math.max(minC + 0.01, curve.maxCost);
  const steps = 60;
  let prevPrice = -1;

  for (let i = 0; i <= steps; i++) {
    const ratio = i / steps;
    const c = minC * Math.pow(maxC / minC, ratio);
    const m = calculateDynamicMarkup(c, curve, [], 'curve');
    const p = c * (1 + m / 100);
    if (prevPrice > 0 && p < prevPrice - 0.01) {
      return false;
    }
    prevPrice = p;
  }
  return true;
}

export function formatCurrency(value: number): string {
  if (!Number.isFinite(value)) return '$0.00';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0.0%';
  return `${value.toFixed(decimals)}%`;
}

export function exportCatalogToCsv(
  items: PrintProductItem[],
  curve: CurveConfig,
  brackets: CostBracket[],
  mode: PricingModelMode,
  rounding: RoundingMode,
  feeConfig: FeeConfig,
  shippingConfig: ShippingConfig = DEFAULT_DISABLED_SHIPPING,
  taxConfig: TaxConfig = DEFAULT_DISABLED_TAX
): void {
  const headers = [
    'SKU / Item',
    'Category',
    'Unit Spec',
    'Print Cost (USD)',
    'TOG.ink Shipping (USD)',
    'Rush Fee (USD)',
    'Total Fulfillment Cost (USD)',
    'Dynamic Markup (%)',
    'Pre-Tax Selling Price (USD)',
    'Sales Tax (USD)',
    'Customer Total w/ Tax (USD)',
    'Gross Profit (USD)',
    'Gross Margin (%)',
    'Processing Fee (USD)',
    'Net Profit (USD)',
  ];

  const rows = items.map((item) => {
    const res = calculatePriceDetails(
      item.cost,
      curve,
      brackets,
      mode,
      rounding,
      feeConfig,
      shippingConfig,
      taxConfig
    );
    return [
      `"${item.name.replace(/"/g, '""')}"`,
      `"${item.category.replace(/"/g, '""')}"`,
      `"${item.unitLabel.replace(/"/g, '""')}"`,
      res.cost.toFixed(2),
      res.shippingCost.toFixed(2),
      res.rushFee.toFixed(2),
      res.totalFulfillmentCost.toFixed(2),
      res.effectiveMarkupPct.toFixed(1),
      res.sellingPrice.toFixed(2),
      res.salesTaxAmount.toFixed(2),
      res.customerTotal.toFixed(2),
      res.grossProfit.toFixed(2),
      res.grossMarginPct.toFixed(1),
      res.processingFee.toFixed(2),
      res.netProfit.toFixed(2),
    ].join(',');
  });

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'presshub-print-pricing.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
