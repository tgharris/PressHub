import { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUpRight,
  Lock,
  LogIn,
  LogOut,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ORDER_STATUS_OPTIONS,
  OrderStatus,
  SavedCustomerRecord,
  SavedOrderRecord,
} from '../services/recordsService';
import { formatCurrency } from '../utils/pricing';

interface CustomersPageProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  customers: SavedCustomerRecord[];
  orders: SavedOrderRecord[];
  selectedCustomerId: string | null;
  onLoadCustomer: (customer: SavedCustomerRecord) => void;
  onDeleteCustomer: (customerId: string) => void;
  onLoadOrder: (order: SavedOrderRecord) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onNewOrderForCustomer?: (customerId: string) => void;
  onNewCustomer?: () => void;
  onBackToCalculator: () => void;
}

type CountryFilter = 'all' | 'United States' | 'Canada';
type OrderActivityFilter = 'all' | 'with_orders' | 'no_orders' | 'active_orders';
type CustomerSortOption = 'updated_desc' | 'name_asc' | 'orders_desc' | 'spend_desc';

function formatShortDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

function getStatusLabel(status: OrderStatus): string {
  return ORDER_STATUS_OPTIONS.find((opt) => opt.value === status)?.label ?? status;
}

export function CustomersPage({
  user,
  authReady,
  onSignIn,
  onSignOut,
  customers,
  orders,
  selectedCustomerId,
  onLoadCustomer,
  onDeleteCustomer,
  onLoadOrder,
  onUpdateOrderStatus,
  onNewOrderForCustomer,
  onNewCustomer,
  onBackToCalculator,
}: CustomersPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState<CountryFilter>('all');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [activityFilter, setActivityFilter] = useState<OrderActivityFilter>('all');
  const [sortBy, setSortBy] = useState<CustomerSortOption>('updated_desc');

  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Group orders by customerId once for fast lookup & summary calculations
  const ordersByCustomer = useMemo(() => {
    const map = new Map<string, SavedOrderRecord[]>();
    for (const order of orders) {
      const existing = map.get(order.customerId);
      if (existing) {
        existing.push(order);
      } else {
        map.set(order.customerId, [order]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
    return map;
  }, [orders]);

  const enrichedCustomers = useMemo(() => {
    return customers.map((customer) => {
      const customerOrders = ordersByCustomer.get(customer.id) ?? [];
      const nonCancelledOrders = customerOrders.filter((o) => o.status !== 'cancelled');
      const totalSpend = nonCancelledOrders.reduce((sum, o) => sum + o.customerTotal, 0);
      const hasActiveOrder = customerOrders.some(
        (o) => o.status !== 'completed' && o.status !== 'cancelled'
      );
      const fullName = [customer.firstName, customer.lastName].filter(Boolean).join(' ').trim();

      return {
        customer,
        fullName,
        orders: customerOrders,
        orderCount: customerOrders.length,
        totalSpend,
        hasActiveOrder,
      };
    });
  }, [customers, ordersByCustomer]);

  const availableStates = useMemo(() => {
    const states = Array.from(
      new Set(
        customers
          .map((c) => c.state.trim().toUpperCase())
          .filter(Boolean)
      )
    );
    return states.sort((a, b) => a.localeCompare(b));
  }, [customers]);

  const summary = useMemo(() => {
    const customersWithOrders = enrichedCustomers.filter((c) => c.orderCount > 0).length;
    const totalRevenue = enrichedCustomers.reduce((sum, c) => sum + c.totalSpend, 0);
    return {
      totalCustomers: customers.length,
      customersWithOrders,
      totalOrders: orders.length,
      totalRevenue,
    };
  }, [enrichedCustomers, customers.length, orders.length]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matches = enrichedCustomers.filter((entry) => {
      const c = entry.customer;

      if (countryFilter !== 'all' && c.country !== countryFilter) {
        return false;
      }
      if (stateFilter !== 'all' && c.state.trim().toUpperCase() !== stateFilter) {
        return false;
      }
      if (activityFilter === 'with_orders' && entry.orderCount === 0) {
        return false;
      }
      if (activityFilter === 'no_orders' && entry.orderCount > 0) {
        return false;
      }
      if (activityFilter === 'active_orders' && !entry.hasActiveOrder) {
        return false;
      }

      if (!q) return true;

      const haystack = [
        entry.fullName,
        c.firstName,
        c.lastName,
        c.company,
        c.email,
        c.phone,
        c.addressLine1,
        c.addressLine2,
        c.city,
        c.state,
        c.postalCode,
        c.country,
        c.notes,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });

    const sorted = [...matches];
    if (sortBy === 'name_asc') {
      sorted.sort((a, b) => a.fullName.localeCompare(b.fullName));
    } else if (sortBy === 'orders_desc') {
      sorted.sort((a, b) => b.orderCount - a.orderCount || b.totalSpend - a.totalSpend);
    } else if (sortBy === 'spend_desc') {
      sorted.sort((a, b) => b.totalSpend - a.totalSpend || b.orderCount - a.orderCount);
    } else {
      sorted.sort((a, b) => b.customer.updatedAtMs - a.customer.updatedAtMs);
    }

    return sorted;
  }, [enrichedCustomers, countryFilter, stateFilter, activityFilter, searchQuery, sortBy]);

  const detailEntry = useMemo(() => {
    if (!detailCustomerId) return null;
    return enrichedCustomers.find((entry) => entry.customer.id === detailCustomerId) ?? null;
  }, [enrichedCustomers, detailCustomerId]);

  useEffect(() => {
    if (!detailEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailCustomerId(null);
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailEntry]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    countryFilter !== 'all' ||
    stateFilter !== 'all' ||
    activityFilter !== 'all';

  const handleClearFilters = () => {
    setSearchQuery('');
    setCountryFilter('all');
    setStateFilter('all');
    setActivityFilter('all');
  };

  const handleRequestDelete = (customerId: string) => {
    if (confirmDeleteId === customerId) {
      setConfirmDeleteId(null);
      if (detailCustomerId === customerId) {
        setDetailCustomerId(null);
      }
      onDeleteCustomer(customerId);
    } else {
      setConfirmDeleteId(customerId);
    }
  };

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
            Customers
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Search and filter your saved print shop clients, or select any customer to inspect their full details and order history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {authReady && user && (
            <>
              <span className="text-xs text-slate-600">
                Signed in as <span className="font-medium text-slate-900">{user.email ?? 'Shop Owner'}</span>
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </>
          )}
          {onNewCustomer && (
            <button
              type="button"
              onClick={onNewCustomer}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Customer</span>
            </button>
          )}
        </div>
      </div>

      {!authReady ? (
        <div className="rounded-xl border border-slate-200 bg-white py-14 text-center text-sm text-slate-500">
          Checking account session...
        </div>
      ) : !user ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
          <div className="max-w-xl">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Sign in to view your customer directory
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Customer contact records and order histories are stored privately per account. Sign in with Google to search and inspect your clients.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : !user.emailVerified ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          Your Google account email is not verified. Please sign in with a verified email address to view saved customers.
        </div>
      ) : (
        <>
          <section
            aria-label="Customer directory summary"
            className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0"
          >
            <div className="px-5 py-4">
              <div className="text-xs font-medium text-slate-500">Saved Customers</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {summary.totalCustomers}
              </div>
            </div>

            <div className="px-5 py-4">
              <div className="text-xs font-medium text-slate-500">With Order History</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {summary.customersWithOrders}
              </div>
            </div>

            <div className="px-5 py-4">
              <div className="text-xs font-medium text-slate-500">Total Saved Orders</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {summary.totalOrders}
              </div>
            </div>

            <div className="px-5 py-4">
              <div className="text-xs font-medium text-slate-500">Quoted &amp; Sold Total</div>
              <div className="mt-1 font-mono text-xl font-semibold text-blue-700 tabular-nums">
                {formatCurrency(summary.totalRevenue)}
              </div>
            </div>
          </section>

          <section
            aria-label="Customers list"
            className="rounded-xl border border-slate-200 bg-white"
          >
            <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setConfirmDeleteId(null);
                  }}
                  placeholder="Search name, company, email, phone, address, or notes..."
                  aria-label="Search customers"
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
                  aria-label="Filter by country"
                  value={countryFilter}
                  onChange={(e) => setCountryFilter(e.target.value as CountryFilter)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none cursor-pointer"
                >
                  <option value="all">All Countries</option>
                  <option value="United States">United States</option>
                  <option value="Canada">Canada</option>
                </select>

                <select
                  aria-label="Filter by state or province"
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none cursor-pointer"
                >
                  <option value="all">All States / Provinces</option>
                  {availableStates.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by order activity"
                  value={activityFilter}
                  onChange={(e) => setActivityFilter(e.target.value as OrderActivityFilter)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none cursor-pointer"
                >
                  <option value="all">All Order Activity</option>
                  <option value="with_orders">Has Orders</option>
                  <option value="active_orders">Active / Open Orders</option>
                  <option value="no_orders">No Orders Yet</option>
                </select>

                <select
                  aria-label="Sort customers"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as CustomerSortOption)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none cursor-pointer"
                >
                  <option value="updated_desc">Sort: Recently Updated</option>
                  <option value="name_asc">Sort: Name (A–Z)</option>
                  <option value="orders_desc">Sort: Most Orders</option>
                  <option value="spend_desc">Sort: Highest Total</option>
                </select>
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-semibold text-slate-900">
                  {customers.length === 0
                    ? 'No saved customers yet.'
                    : 'No customers match your search or filters.'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {customers.length === 0
                    ? 'Click "New Customer" to add your first client to the directory.'
                    : 'Clear one or more filters to view all saved customers.'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )}
                  {customers.length === 0 && (
                    <button
                      type="button"
                      onClick={onNewCustomer ?? onBackToCalculator}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>New Customer</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 pl-6 pr-3">Customer / Company</th>
                      <th className="px-3 py-3">Contact</th>
                      <th className="px-3 py-3">Shipping Location</th>
                      <th className="px-3 py-3 text-right">Orders</th>
                      <th className="px-3 py-3 text-right">Order Total</th>
                      <th className="py-3 pl-3 pr-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCustomers.map(({ customer, fullName, orderCount, totalSpend }) => {
                      const isSelected = selectedCustomerId === customer.id;
                      const isConfirming = confirmDeleteId === customer.id;
                      const cityStateZip = [
                        customer.city,
                        [customer.state, customer.postalCode].filter(Boolean).join(' '),
                      ]
                        .filter(Boolean)
                        .join(', ');

                      return (
                        <tr
                          key={customer.id}
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setDetailCustomerId(customer.id);
                          }}
                          className={`cursor-pointer transition-colors hover:bg-slate-50/90 ${
                            isSelected ? 'bg-blue-50/40' : ''
                          }`}
                        >
                          <td className="py-3.5 pl-6 pr-3 align-middle">
                            <div className="font-medium text-slate-900">
                              {fullName || 'Unnamed Customer'}
                              {isSelected && (
                                <span className="ml-2 text-xs font-semibold text-blue-700">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              {customer.company ? (
                                <span>{customer.company}</span>
                              ) : (
                                <span>Updated {formatShortDate(customer.updatedAtMs)}</span>
                              )}
                            </div>
                          </td>

                          <td className="px-3 py-3.5 align-middle text-xs">
                            <div className="text-slate-700">
                              {customer.email || <span className="text-slate-400">No email</span>}
                            </div>
                            {customer.phone && (
                              <div className="mt-0.5 font-mono text-slate-500 tabular-nums">
                                {customer.phone}
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-3.5 align-middle text-xs">
                            {customer.addressLine1 && (
                              <div className="text-slate-700">{customer.addressLine1}</div>
                            )}
                            <div className="text-slate-500">
                              {cityStateZip
                                ? `${cityStateZip} · ${customer.country}`
                                : customer.country}
                            </div>
                          </td>

                          <td className="px-3 py-3.5 text-right align-middle font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                            {orderCount} {orderCount === 1 ? 'order' : 'orders'}
                          </td>

                          <td className="px-3 py-3.5 text-right align-middle font-mono text-sm font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                            {formatCurrency(totalSpend)}
                          </td>

                          <td
                            className="py-3.5 pl-3 pr-6 text-right align-middle whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setDetailCustomerId(customer.id);
                                }}
                                className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                              >
                                Details
                              </button>

                              <button
                                type="button"
                                onClick={() => onLoadCustomer(customer)}
                                title="Load customer into calculator form"
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                              >
                                <span>Load</span>
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRequestDelete(customer.id)}
                                aria-label={`Delete ${fullName || 'customer'}`}
                                className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer ${
                                  isConfirming
                                    ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : 'border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:text-rose-700'
                                }`}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                {isConfirming && <span>Confirm</span>}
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
              <span>
                Showing{' '}
                <strong className="font-mono text-slate-900 tabular-nums">
                  {filteredCustomers.length}
                </strong>{' '}
                of{' '}
                <strong className="font-mono text-slate-900 tabular-nums">
                  {customers.length}
                </strong>{' '}
                customers · Click any row to inspect details and order history
              </span>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="text-xs font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </section>
        </>
      )}

      {detailEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 sm:p-6"
          onClick={() => {
            setDetailCustomerId(null);
            setConfirmDeleteId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-detail-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
              <div>
                <h2
                  id="customer-detail-modal-title"
                  className="font-display text-xl font-bold text-slate-900"
                >
                  {detailEntry.fullName || 'Unnamed Customer'}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  {detailEntry.customer.company && (
                    <>
                      <span className="font-medium text-slate-700">
                        {detailEntry.customer.company}
                      </span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>Added {formatShortDate(detailEntry.customer.createdAtMs)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {formatShortDate(detailEntry.customer.updatedAtMs)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setDetailCustomerId(null);
                  setConfirmDeleteId(null);
                }}
                aria-label="Close customer details"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              <div className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-6 sm:grid-cols-2">
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-slate-500">
                    Contact Information
                  </h3>
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">First / Last Name</dt>
                      <dd className="font-medium text-slate-900 text-right">
                        {detailEntry.fullName || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">Company</dt>
                      <dd className="font-medium text-slate-900 text-right">
                        {detailEntry.customer.company || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">Email</dt>
                      <dd className="font-medium text-slate-900 text-right break-all">
                        {detailEntry.customer.email || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">Phone</dt>
                      <dd className="font-mono font-medium text-slate-900 text-right tabular-nums">
                        {detailEntry.customer.phone || '—'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-slate-500">
                    Shipping Address
                  </h3>
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">Street Address</dt>
                      <dd className="font-medium text-slate-900 text-right">
                        {detailEntry.customer.addressLine1 || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">Apt / Suite</dt>
                      <dd className="font-medium text-slate-900 text-right">
                        {detailEntry.customer.addressLine2 || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">City / State / ZIP</dt>
                      <dd className="font-medium text-slate-900 text-right">
                        {[
                          detailEntry.customer.city,
                          [detailEntry.customer.state, detailEntry.customer.postalCode]
                            .filter(Boolean)
                            .join(' '),
                        ]
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">Country</dt>
                      <dd className="font-medium text-slate-900 text-right">
                        {detailEntry.customer.country}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="sm:col-span-2">
                  <h3 className="text-xs font-semibold text-slate-500">Notes</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                    {detailEntry.customer.notes || 'No delivery or customer notes recorded.'}
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Order History
                  </h3>
                  <div className="font-mono text-xs text-slate-600 tabular-nums">
                    {detailEntry.orderCount}{' '}
                    {detailEntry.orderCount === 1 ? 'order' : 'orders'} ·{' '}
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(detailEntry.totalSpend)}
                    </span>{' '}
                    total
                  </div>
                </div>

                {detailEntry.orders.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center">
                    <p className="text-xs font-medium text-slate-700">
                      No orders or quotes saved for this customer yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailEntry.customer;
                        setDetailCustomerId(null);
                        if (onNewOrderForCustomer) {
                          onNewOrderForCustomer(target.id);
                        } else {
                          onLoadCustomer(target);
                        }
                      }}
                      className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{onNewOrderForCustomer ? 'New Order for Customer' : 'Create Quote for Customer'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                          <th className="px-3.5 py-2.5">Order # / Date</th>
                          <th className="px-3.5 py-2.5">Print Job &amp; Breakdown</th>
                          <th className="px-3.5 py-2.5 text-right">Total / Profit</th>
                          <th className="px-3.5 py-2.5">Status</th>
                          <th className="px-3.5 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detailEntry.orders.map((order) => {
                          const isLocked =
                            order.status === 'completed' || order.status === 'cancelled';

                          return (
                            <tr key={order.id} className="hover:bg-slate-50/70">
                              <td className="px-3.5 py-3 align-top whitespace-nowrap">
                                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {order.orderNumber}
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-500">
                                  {formatShortDate(order.createdAtMs)}
                                </div>
                              </td>

                              <td className="px-3.5 py-3 align-top">
                                <div className="flex flex-wrap items-baseline gap-x-1.5">
                                  <span className="font-medium text-slate-900">
                                    {order.projectName || order.jobName}
                                  </span>
                                  {order.items.length > 1 && (
                                    <span className="text-[11px] font-medium text-blue-700">
                                      · {order.items.length} items
                                    </span>
                                  )}
                                </div>
                                {order.items.length > 1 ? (
                                  <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                                    {order.items.map((item, idx) => {
                                      const displayTitle = item.itemName || item.productName;
                                      return (
                                        <li key={`${order.id}-item-${idx}`}>
                                          <span className="font-medium text-slate-700">
                                            {displayTitle}
                                          </span>
                                          {item.itemName &&
                                            item.productName &&
                                            item.itemName !== item.productName && (
                                              <span className="text-slate-500">
                                                {' '}
                                                · {item.productName}
                                              </span>
                                            )}
                                          {item.quantity > 0 && (
                                            <span className="text-slate-500">
                                              {' '}
                                              (Qty {item.quantity.toLocaleString('en-US')})
                                            </span>
                                          )}
                                          {(item.customerPrice > 0 || item.printCost > 0) && (
                                            <span className="font-mono text-slate-600 tabular-nums">
                                              {' '}
                                              —{' '}
                                              {item.customerPrice > 0
                                                ? formatCurrency(item.customerPrice)
                                                : formatCurrency(item.printCost)}
                                              {item.customerPrice > 0 && item.printCost > 0 && (
                                                <span className="text-slate-400">
                                                  {' '}
                                                  (cost {formatCurrency(item.printCost)})
                                                </span>
                                              )}
                                            </span>
                                          )}
                                        </li>
                                      );
                                    })}
                                  </ul>
                                ) : (
                                  order.projectName &&
                                  order.projectName !== order.jobName && (
                                    <div className="mt-0.5 text-[11px] text-slate-700">
                                      {order.jobName}
                                    </div>
                                  )
                                )}
                                <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                                  Cost {formatCurrency(order.printCost)} · {order.markupPct.toFixed(1)}% markup ·{' '}
                                  <span className="font-sans">
                                    {order.shippingService || 'Standard'}
                                  </span>
                                  {order.shippingCost > 0
                                    ? ` (${formatCurrency(order.shippingCost)})`
                                    : ''}
                                  {order.deadline ? ` · Due ${order.deadline}` : ''}
                                </div>
                                {order.notes && (
                                  <div className="mt-1 text-[11px] text-slate-500">
                                    {order.notes}
                                  </div>
                                )}
                              </td>

                              <td className="px-3.5 py-3 align-top text-right whitespace-nowrap">
                                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {formatCurrency(order.customerTotal)}
                                </div>
                                <div
                                  className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                                    order.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                  }`}
                                >
                                  {formatCurrency(order.netProfit)} net
                                  {order.salesTaxAmount > 0
                                    ? ` · ${formatCurrency(order.salesTaxAmount)} tax`
                                    : ''}
                                </div>
                              </td>

                              <td className="px-3.5 py-3 align-top whitespace-nowrap">
                                {isLocked ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                                    <Lock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                    <span>{getStatusLabel(order.status)}</span>
                                  </span>
                                ) : (
                                  <select
                                    aria-label={`Order status for ${order.orderNumber}`}
                                    value={order.status}
                                    onChange={(e) =>
                                      onUpdateOrderStatus(
                                        order.id,
                                        e.target.value as OrderStatus
                                      )
                                    }
                                    className="h-7 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none cursor-pointer"
                                  >
                                    {ORDER_STATUS_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </td>

                              <td className="px-3.5 py-3 align-top text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDetailCustomerId(null);
                                    onLoadOrder(order);
                                  }}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                                >
                                  <span>Load Quote</span>
                                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
              <button
                type="button"
                onClick={() => handleRequestDelete(detailEntry.customer.id)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                  confirmDeleteId === detailEntry.customer.id
                    ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-rose-200 hover:text-rose-700'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {confirmDeleteId === detailEntry.customer.id
                    ? 'Confirm Delete Customer'
                    : 'Delete Customer'}
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setDetailCustomerId(null);
                    setConfirmDeleteId(null);
                  }}
                  className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailEntry.customer;
                    setDetailCustomerId(null);
                    onLoadCustomer(target);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                >
                  <span>Load into Calculator</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {onNewOrderForCustomer && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = detailEntry.customer.id;
                      setDetailCustomerId(null);
                      onNewOrderForCustomer(targetId);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>New Order</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
