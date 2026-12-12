import { Check, Copy, LogIn, ReceiptText, RotateCcw, Save, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { PriceCalculationResult, TaxConfig, formatCurrency } from '../utils/pricing';
import { ShippingConfig } from '../utils/shipping';

export interface CustomerInfo {
  firstName: string;
  lastName: string;
  company: string;
  email: string;
  phone: string;
  country: 'United States' | 'Canada';
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  notes: string;
}

export const EMPTY_CUSTOMER_INFO: CustomerInfo = {
  firstName: '',
  lastName: '',
  company: '',
  email: '',
  phone: '',
  country: 'United States',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  notes: '',
};

interface CustomerInfoSectionProps {
  customer: CustomerInfo;
  onChange: (next: CustomerInfo) => void;
  onClear: () => void;
  jobName: string;
  priceResult: PriceCalculationResult;
  shippingConfig: ShippingConfig;
  taxConfig: TaxConfig;
  isSignedIn?: boolean;
  isSaving?: boolean;
  selectedCustomerId?: string | null;
  saveFeedback?: { type: 'success' | 'error'; text: string } | null;
  onSignIn?: () => void;
  onSaveCustomer?: (asNew?: boolean) => void;
  onSaveOrder?: () => void;
}

export function CustomerInfoSection({
  customer,
  onChange,
  onClear,
  jobName,
  priceResult,
  shippingConfig,
  taxConfig,
  isSignedIn = false,
  isSaving = false,
  selectedCustomerId = null,
  saveFeedback = null,
  onSignIn,
  onSaveCustomer,
  onSaveOrder,
}: CustomerInfoSectionProps) {
  const [copiedQuote, setCopiedQuote] = useState(false);

  const updateField = <K extends keyof CustomerInfo>(field: K, value: CustomerInfo[K]) => {
    onChange({
      ...customer,
      [field]: value,
    });
  };

  const hasAnyValue = Object.entries(customer).some(([key, val]) => {
    if (key === 'country') return val !== 'United States';
    return val.trim().length > 0;
  });

  const handleCopyClientQuote = async () => {
    const fullName = [customer.firstName.trim(), customer.lastName.trim()].filter(Boolean).join(' ');
    const cityStateZip = [
      customer.city.trim(),
      [customer.state.trim(), customer.postalCode.trim()].filter(Boolean).join(' '),
    ]
      .filter(Boolean)
      .join(', ');

    const shippingLine =
      shippingConfig.handlingMode === 'none'
        ? 'Shipping: Not included (calculated separately)'
        : shippingConfig.handlingMode === 'markup_included'
          ? `Shipping Method: ${priceResult.shippingDetails.serviceLabel} (Included)`
          : `Shipping (${priceResult.shippingDetails.serviceLabel}): ${formatCurrency(
              priceResult.shippingCost + priceResult.rushFee
            )}`;

    const lines = [
      'PRINT QUOTE SUMMARY',
      '-------------------',
      `Item / Job: ${jobName.trim() || 'Custom Print Job'}`,
      shippingLine,
      taxConfig.enabled ? `Subtotal (Pre-Tax): ${formatCurrency(priceResult.sellingPrice)}` : null,
      taxConfig.enabled
        ? `Sales Tax (${taxConfig.ratePct.toFixed(2)}%): ${formatCurrency(priceResult.salesTaxAmount)}`
        : null,
      `Total Quoted Price: ${formatCurrency(
        taxConfig.enabled ? priceResult.customerTotal : priceResult.sellingPrice
      )}`,
      '',
      'CUSTOMER DETAILS',
      fullName ? `Name: ${fullName}` : null,
      customer.company.trim() ? `Company: ${customer.company.trim()}` : null,
      customer.email.trim() ? `Email: ${customer.email.trim()}` : null,
      customer.phone.trim() ? `Phone: ${customer.phone.trim()}` : null,
      customer.addressLine1.trim() ? `Address: ${customer.addressLine1.trim()}` : null,
      customer.addressLine2.trim() ? `Address 2: ${customer.addressLine2.trim()}` : null,
      cityStateZip ? `Location: ${cityStateZip}` : null,
      `Country: ${customer.country}`,
      customer.notes.trim() ? `Notes: ${customer.notes.trim()}` : null,
    ].filter((line): line is string => line !== null);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedQuote(true);
      window.setTimeout(() => setCopiedQuote(false), 2000);
    } catch {
      // Clipboard API may be restricted in some contexts; ignore gracefully
    }
  };

  return (
    <section
      id="customer-info"
      className="rounded-xl border border-slate-200 bg-white p-6"
      aria-labelledby="customer-info-heading"
    >
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="customer-info-heading" className="font-display text-lg font-semibold text-slate-900">
            Customer Information
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Attach client contact and shipping details to your current quote ({jobName.trim() || 'Custom Print Job'} ·{' '}
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {formatCurrency(taxConfig.enabled ? priceResult.customerTotal : priceResult.sellingPrice)}
            </span>
            {taxConfig.enabled ? ' incl. tax' : ''}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSignedIn ? (
            <>
              <button
                type="button"
                onClick={() => onSaveCustomer?.(false)}
                disabled={isSaving}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{selectedCustomerId ? 'Update Customer' : 'Save Customer'}</span>
              </button>

              {selectedCustomerId && (
                <button
                  type="button"
                  onClick={() => onSaveCustomer?.(true)}
                  disabled={isSaving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save as New</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onSaveOrder?.()}
                disabled={isSaving}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isSaving ? 'Saving...' : 'Save Order / Quote'}</span>
              </button>
            </>
          ) : (
            onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign in to Save</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={handleCopyClientQuote}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedQuote ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Quote Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Client Quote</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClear}
            disabled={!hasAnyValue && !selectedCustomerId}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {saveFeedback && (
        <div
          role={saveFeedback.type === 'error' ? 'alert' : 'status'}
          className={`mt-4 rounded-lg border px-3.5 py-2 text-xs font-medium ${
            saveFeedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {saveFeedback.text}
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="cust-first-name" className="block text-xs font-medium text-slate-700">
            First Name <span className="text-rose-600">*</span>
          </label>
          <input
            id="cust-first-name"
            type="text"
            autoComplete="given-name"
            value={customer.firstName}
            onChange={(e) => updateField('firstName', e.target.value)}
            placeholder="Alex"
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="cust-last-name" className="block text-xs font-medium text-slate-700">
            Last Name
          </label>
          <input
            id="cust-last-name"
            type="text"
            autoComplete="family-name"
            value={customer.lastName}
            onChange={(e) => updateField('lastName', e.target.value)}
            placeholder="Morgan"
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="cust-company" className="block text-xs font-medium text-slate-700">
            Company / Studio (Optional)
          </label>
          <input
            id="cust-company"
            type="text"
            autoComplete="organization"
            value={customer.company}
            onChange={(e) => updateField('company', e.target.value)}
            placeholder="Northstar Events"
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="cust-email" className="block text-xs font-medium text-slate-700">
            Email Address
          </label>
          <input
            id="cust-email"
            type="email"
            autoComplete="email"
            value={customer.email}
            onChange={(e) => updateField('email', e.target.value)}
            placeholder="alex@example.com"
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="cust-phone" className="block text-xs font-medium text-slate-700">
            Phone Number
          </label>
          <input
            id="cust-phone"
            type="tel"
            autoComplete="tel"
            value={customer.phone}
            onChange={(e) => updateField('phone', e.target.value)}
            placeholder="(555) 234-5678"
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="cust-country" className="block text-xs font-medium text-slate-700">
            Country
          </label>
          <select
            id="cust-country"
            value={customer.country}
            onChange={(e) =>
              updateField('country', e.target.value as 'United States' | 'Canada')
            }
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
          >
            <option value="United States">United States</option>
            <option value="Canada">Canada</option>
          </select>
        </div>

        <div>
          <label htmlFor="cust-address-1" className="block text-xs font-medium text-slate-700">
            Street Address
          </label>
          <input
            id="cust-address-1"
            type="text"
            autoComplete="address-line1"
            value={customer.addressLine1}
            onChange={(e) => updateField('addressLine1', e.target.value)}
            placeholder="420 Market St"
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="cust-address-2" className="block text-xs font-medium text-slate-700">
            Apt / Suite / Unit (Optional)
          </label>
          <input
            id="cust-address-2"
            type="text"
            autoComplete="address-line2"
            value={customer.addressLine2}
            onChange={(e) => updateField('addressLine2', e.target.value)}
            placeholder="Suite 300"
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:col-span-2 lg:col-span-1">
          <div>
            <label htmlFor="cust-city" className="block text-xs font-medium text-slate-700">
              City
            </label>
            <input
              id="cust-city"
              type="text"
              autoComplete="address-level2"
              value={customer.city}
              onChange={(e) => updateField('city', e.target.value)}
              placeholder="Portland"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="cust-state" className="block text-xs font-medium text-slate-700">
                State
              </label>
              <input
                id="cust-state"
                type="text"
                autoComplete="address-level1"
                value={customer.state}
                onChange={(e) => updateField('state', e.target.value)}
                placeholder="OR"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cust-postal" className="block text-xs font-medium text-slate-700">
                ZIP
              </label>
              <input
                id="cust-postal"
                type="text"
                autoComplete="postal-code"
                value={customer.postalCode}
                onChange={(e) => updateField('postalCode', e.target.value)}
                placeholder="97204"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="sm:col-span-2 lg:col-span-3">
          <label htmlFor="cust-notes" className="block text-xs font-medium text-slate-700">
            Order / Delivery Notes (Optional)
          </label>
          <textarea
            id="cust-notes"
            rows={2}
            value={customer.notes}
            onChange={(e) => updateField('notes', e.target.value)}
            placeholder="Event deadline, paper preference, shipping instructions..."
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>
      </div>
    </section>
  );
}
