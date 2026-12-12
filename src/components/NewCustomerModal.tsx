import { LogIn, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { CustomerInfo, EMPTY_CUSTOMER_INFO } from './CustomerInfoSection';

interface NewCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSubmitCustomer: (customer: CustomerInfo) => Promise<void>;
}

export function NewCustomerModal({
  isOpen,
  onClose,
  isSignedIn,
  onSignIn,
  onSubmitCustomer,
}: NewCustomerModalProps) {
  const [customer, setCustomer] = useState<CustomerInfo>(EMPTY_CUSTOMER_INFO);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCustomer(EMPTY_CUSTOMER_INFO);
    setFormError(null);
    setIsSubmitting(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) {
    return null;
  }

  const updateField = <K extends keyof CustomerInfo>(field: K, value: CustomerInfo[K]) => {
    setCustomer((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setFormError('Please sign in with Google before saving a new customer.');
      return;
    }
    if (!customer.firstName.trim()) {
      setFormError('Customer First Name is required.');
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      await onSubmitCustomer(customer);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 sm:p-6"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-customer-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="new-customer-modal-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              New Customer
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Add a client&apos;s contact information and shipping address to your customer directory.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close new customer modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                {formError}
              </div>
            )}

            {!isSignedIn && (
              <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center">
                <span className="text-xs font-medium text-amber-900">
                  Sign in with Google to save new customers to your account.
                </span>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign in with Google</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label htmlFor="new-cust-first" className="block text-xs font-medium text-slate-700">
                  First Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="new-cust-first"
                  type="text"
                  autoFocus
                  autoComplete="given-name"
                  value={customer.firstName}
                  onChange={(e) => updateField('firstName', e.target.value)}
                  placeholder="Alex"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cust-last" className="block text-xs font-medium text-slate-700">
                  Last Name
                </label>
                <input
                  id="new-cust-last"
                  type="text"
                  autoComplete="family-name"
                  value={customer.lastName}
                  onChange={(e) => updateField('lastName', e.target.value)}
                  placeholder="Morgan"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cust-company" className="block text-xs font-medium text-slate-700">
                  Company / Studio (Optional)
                </label>
                <input
                  id="new-cust-company"
                  type="text"
                  autoComplete="organization"
                  value={customer.company}
                  onChange={(e) => updateField('company', e.target.value)}
                  placeholder="Northstar Events"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cust-email" className="block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  id="new-cust-email"
                  type="email"
                  autoComplete="email"
                  value={customer.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="alex@example.com"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cust-phone" className="block text-xs font-medium text-slate-700">
                  Phone Number
                </label>
                <input
                  id="new-cust-phone"
                  type="tel"
                  autoComplete="tel"
                  value={customer.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="(555) 234-5678"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cust-country" className="block text-xs font-medium text-slate-700">
                  Country
                </label>
                <select
                  id="new-cust-country"
                  value={customer.country}
                  onChange={(e) =>
                    updateField('country', e.target.value as 'United States' | 'Canada')
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                >
                  <option value="United States">United States</option>
                  <option value="Canada">Canada</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="new-cust-addr1" className="block text-xs font-medium text-slate-700">
                  Street Address
                </label>
                <input
                  id="new-cust-addr1"
                  type="text"
                  autoComplete="address-line1"
                  value={customer.addressLine1}
                  onChange={(e) => updateField('addressLine1', e.target.value)}
                  placeholder="420 Market St"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cust-addr2" className="block text-xs font-medium text-slate-700">
                  Apt / Suite (Optional)
                </label>
                <input
                  id="new-cust-addr2"
                  type="text"
                  autoComplete="address-line2"
                  value={customer.addressLine2}
                  onChange={(e) => updateField('addressLine2', e.target.value)}
                  placeholder="Suite 300"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cust-city" className="block text-xs font-medium text-slate-700">
                  City
                </label>
                <input
                  id="new-cust-city"
                  type="text"
                  autoComplete="address-level2"
                  value={customer.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  placeholder="Portland"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cust-state" className="block text-xs font-medium text-slate-700">
                  State / Province
                </label>
                <input
                  id="new-cust-state"
                  type="text"
                  autoComplete="address-level1"
                  value={customer.state}
                  onChange={(e) => updateField('state', e.target.value)}
                  placeholder="OR"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cust-zip" className="block text-xs font-medium text-slate-700">
                  ZIP / Postal Code
                </label>
                <input
                  id="new-cust-zip"
                  type="text"
                  autoComplete="postal-code"
                  value={customer.postalCode}
                  onChange={(e) => updateField('postalCode', e.target.value)}
                  placeholder="97204"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="new-cust-notes" className="block text-xs font-medium text-slate-700">
                  Delivery / Account Notes (Optional)
                </label>
                <textarea
                  id="new-cust-notes"
                  rows={2}
                  value={customer.notes}
                  onChange={(e) => updateField('notes', e.target.value)}
                  placeholder="Preferred paper stocks, billing contact, or shipping instructions..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isSignedIn}
              className="inline-flex h-9 items-center rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Saving Customer...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
