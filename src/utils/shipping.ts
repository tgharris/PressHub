export type ShippingRegion = 'us_contiguous' | 'us_ak_hi' | 'canada';

export type ShippingServiceLevel =
  | 'ground'
  | 'third_day'
  | 'second_day'
  | 'next_day'
  | 'saturday'
  | 'canada_standard'
  | 'canada_expedited';

export type ShippingHandlingMode = 'none' | 'passthrough' | 'markup_included';

export type RushProductionOption =
  | 'none'
  | 'standard_1_2'
  | 'standard_3_5'
  | 'holiday_1_2'
  | 'holiday_3_5';

export interface ShippingConfig {
  handlingMode: ShippingHandlingMode;
  region: ShippingRegion;
  serviceLevel: ShippingServiceLevel;
  rushOption: RushProductionOption;
}

export interface ShippingCalculationResult {
  region: ShippingRegion;
  serviceLevel: ShippingServiceLevel;
  serviceLabel: string;
  tierLabel: string;
  shippingCost: number;
  rushFee: number;
  totalLogisticsCost: number;
  isAvailable: boolean;
  note?: string;
}

interface UsFlatTier {
  min: number;
  max: number;
  label: string;
  ground: number;
  third_day: number;
  second_day: number;
  next_day: number;
  saturday: number;
}

// Official TOG.ink U.S. Flat Rate Shipping table (effective 5/14/26)
const US_FLAT_RATE_TIERS: UsFlatTier[] = [
  { min: 0.01, max: 12.5, label: '$0.01 – $12.50', ground: 16.95, third_day: 20.95, second_day: 26.95, next_day: 37.95, saturday: 57.95 },
  { min: 12.51, max: 25.0, label: '$12.51 – $25.00', ground: 17.95, third_day: 21.95, second_day: 28.95, next_day: 39.95, saturday: 60.95 },
  { min: 25.01, max: 37.5, label: '$25.01 – $37.50', ground: 18.95, third_day: 22.95, second_day: 30.95, next_day: 43.95, saturday: 64.95 },
  { min: 37.51, max: 50.0, label: '$37.51 – $50.00', ground: 18.95, third_day: 23.95, second_day: 32.95, next_day: 46.95, saturday: 67.95 },
  { min: 50.01, max: 62.5, label: '$50.01 – $62.50', ground: 19.95, third_day: 26.95, second_day: 34.95, next_day: 49.95, saturday: 70.95 },
  { min: 62.51, max: 75.0, label: '$62.51 – $75.00', ground: 19.95, third_day: 28.95, second_day: 36.95, next_day: 52.95, saturday: 73.95 },
  { min: 75.01, max: 125.0, label: '$75.01 – $125.00', ground: 20.95, third_day: 32.95, second_day: 38.95, next_day: 55.95, saturday: 76.95 },
  { min: 125.01, max: 250.0, label: '$125.01 – $250.00', ground: 20.95, third_day: 32.95, second_day: 40.95, next_day: 58.95, saturday: 80.95 },
  { min: 250.01, max: 375.0, label: '$250.01 – $375.00', ground: 24.95, third_day: 35.95, second_day: 53.95, next_day: 64.95, saturday: 85.95 },
  { min: 375.01, max: 500.0, label: '$375.01 – $500.00', ground: 28.95, third_day: 42.95, second_day: 58.95, next_day: 88.95, saturday: 90.95 },
  { min: 500.01, max: 1000.0, label: '$500.01 – $1,000.00', ground: 32.95, third_day: 50.95, second_day: 66.95, next_day: 120.95, saturday: 130.95 },
];

const US_OVER_1000_PERCENTAGES: Record<'ground' | 'third_day' | 'second_day' | 'next_day' | 'saturday', number> = {
  ground: 0.06,
  third_day: 0.08,
  second_day: 0.10,
  next_day: 0.14,
  saturday: 0.14,
};

interface CanadaFlatTier {
  min: number;
  max: number;
  label: string;
  canada_standard: number;
  canada_expedited: number;
}

const CANADA_TIERS: CanadaFlatTier[] = [
  { min: 0.01, max: 49.99, label: '$0.01 – $49.99', canada_standard: 52.95, canada_expedited: 82.95 },
  { min: 50.0, max: 99.99, label: '$50.00 – $99.99', canada_standard: 55.95, canada_expedited: 92.95 },
  { min: 100.0, max: 249.99, label: '$100.00 – $249.99', canada_standard: 58.95, canada_expedited: 107.95 },
  { min: 250.0, max: 374.99, label: '$250.00 – $374.99', canada_standard: 61.95, canada_expedited: 132.95 },
  { min: 375.0, max: Infinity, label: '$375.00 and above', canada_standard: 64.95, canada_expedited: 157.95 },
];

export const SHIPPING_REGION_OPTIONS: Array<{ value: ShippingRegion; label: string }> = [
  { value: 'us_contiguous', label: 'Contiguous U.S.' },
  { value: 'us_ak_hi', label: 'Alaska & Hawaii (+$25)' },
  { value: 'canada', label: 'Canada (UPS)' },
];

export function getAvailableServiceLevels(
  region: ShippingRegion
): Array<{ value: ShippingServiceLevel; label: string }> {
  if (region === 'canada') {
    return [
      { value: 'canada_standard', label: 'UPS Canada Standard Ground' },
      { value: 'canada_expedited', label: 'UPS Canada Expedited' },
    ];
  }
  if (region === 'us_ak_hi') {
    return [
      { value: 'ground', label: 'Ground (2–7 transit days)' },
      { value: 'second_day', label: 'Second-Day Air' },
      { value: 'next_day', label: 'Next-Day Air' },
      { value: 'saturday', label: 'Saturday Delivery' },
    ];
  }
  return [
    { value: 'ground', label: 'Ground (2–7 transit days)' },
    { value: 'third_day', label: 'Third-Day Select' },
    { value: 'second_day', label: 'Second-Day Air' },
    { value: 'next_day', label: 'Next-Day Air' },
    { value: 'saturday', label: 'Saturday Delivery' },
  ];
}

export function normalizeServiceForRegion(
  region: ShippingRegion,
  current: ShippingServiceLevel
): ShippingServiceLevel {
  const available = getAvailableServiceLevels(region);
  if (available.some((opt) => opt.value === current)) {
    return current;
  }
  if (region === 'canada') {
    return current === 'second_day' || current === 'next_day' || current === 'saturday'
      ? 'canada_expedited'
      : 'canada_standard';
  }
  if (region === 'us_ak_hi' && current === 'third_day') {
    return 'second_day';
  }
  return 'ground';
}

export function getRushFee(rushOption: RushProductionOption): number {
  switch (rushOption) {
    case 'standard_1_2':
      return 19.99;
    case 'standard_3_5':
      return 39.99;
    case 'holiday_1_2':
      return 39.99;
    case 'holiday_3_5':
      return 79.99;
    default:
      return 0;
  }
}

export const RUSH_PRODUCTION_OPTIONS: Array<{ value: RushProductionOption; label: string }> = [
  { value: 'none', label: 'Standard Production ($0.00)' },
  { value: 'standard_1_2', label: 'Rush: 1–2 items (+$19.99)' },
  { value: 'standard_3_5', label: 'Rush: 3–5 items (+$39.99)' },
  { value: 'holiday_1_2', label: 'Holiday Rush (Nov–Dec): 1–2 items (+$39.99)' },
  { value: 'holiday_3_5', label: 'Holiday Rush (Nov–Dec): 3–5 items (+$79.99)' },
];

export function detectRegionFromAddress(country: string, state: string): ShippingRegion {
  const c = country.trim().toLowerCase();
  const s = state.trim().toUpperCase();

  const canadianProvinces = new Set([
    'AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT',
    'ONTARIO', 'QUEBEC', 'BRITISH COLUMBIA', 'ALBERTA', 'MANITOBA', 'SASKATCHEWAN',
    'NOVA SCOTIA', 'NEW BRUNSWICK', 'NEWFOUNDLAND', 'PRINCE EDWARD ISLAND',
  ]);

  if (c === 'canada' || c === 'ca' || canadianProvinces.has(s)) {
    return 'canada';
  }
  if (s === 'AK' || s === 'HI' || s === 'ALASKA' || s === 'HAWAII') {
    return 'us_ak_hi';
  }
  return 'us_contiguous';
}

export function calculateTogShipping(
  merchandiseCost: number,
  config: ShippingConfig
): ShippingCalculationResult {
  const safeCost = Math.max(0, Number.isFinite(merchandiseCost) ? merchandiseCost : 0);
  const effectiveService = normalizeServiceForRegion(config.region, config.serviceLevel);
  const serviceOptions = getAvailableServiceLevels(config.region);
  const serviceLabel =
    serviceOptions.find((o) => o.value === effectiveService)?.label ?? 'Ground';

  const rushFee = getRushFee(config.rushOption);

  if (config.handlingMode === 'none' || safeCost <= 0) {
    return {
      region: config.region,
      serviceLevel: effectiveService,
      serviceLabel,
      tierLabel: 'Not applied',
      shippingCost: 0,
      rushFee: config.handlingMode === 'none' ? 0 : rushFee,
      totalLogisticsCost: config.handlingMode === 'none' ? 0 : rushFee,
      isAvailable: true,
    };
  }

  let shippingCost = 0;
  let tierLabel = '';
  let note: string | undefined;

  if (config.region === 'canada') {
    const tier =
      CANADA_TIERS.find((t) => safeCost <= t.max) ?? CANADA_TIERS[CANADA_TIERS.length - 1];
    const key =
      effectiveService === 'canada_expedited' ? 'canada_expedited' : 'canada_standard';
    shippingCost = tier[key];
    tierLabel = tier.label;
    note = 'GST, duties, and customs brokerage fees are billed separately to recipient.';
  } else {
    const usKey: 'ground' | 'third_day' | 'second_day' | 'next_day' | 'saturday' =
      effectiveService === 'third_day' ||
      effectiveService === 'second_day' ||
      effectiveService === 'next_day' ||
      effectiveService === 'saturday'
        ? effectiveService
        : 'ground';

    const akHiSurcharge = config.region === 'us_ak_hi' ? 25 : 0;

    if (safeCost > 1000) {
      const pct = US_OVER_1000_PERCENTAGES[usKey];
      shippingCost = Math.round((safeCost * pct + akHiSurcharge) * 100) / 100;
      tierLabel = `$1,000.01+ (${Math.round(pct * 100)}% of order${akHiSurcharge ? ' + $25' : ''})`;
    } else {
      const tier =
        US_FLAT_RATE_TIERS.find((t) => safeCost <= t.max) ??
        US_FLAT_RATE_TIERS[US_FLAT_RATE_TIERS.length - 1];
      shippingCost = Math.round((tier[usKey] + akHiSurcharge) * 100) / 100;
      tierLabel = tier.label;
    }

    if (config.region === 'us_ak_hi') {
      note = 'Includes +$25.00 Alaska/Hawaii flat-rate surcharge (Third-Day unavailable).';
    }
  }

  return {
    region: config.region,
    serviceLevel: effectiveService,
    serviceLabel,
    tierLabel,
    shippingCost,
    rushFee,
    totalLogisticsCost: Math.round((shippingCost + rushFee) * 100) / 100,
    isAvailable: true,
    note,
  };
}
