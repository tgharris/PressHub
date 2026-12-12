import { User } from 'firebase/auth';
import {
  ArrowUpRight,
  Lock,
  LogIn,
  LogOut,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ORDER_STATUS_OPTIONS,
  OrderStatus,
  SavedCustomerRecord,
  SavedOrderRecord,
} from '../services/recordsService';
import { formatCurrency } from '../utils/pricing';

interface SavedRecordsSectionProps {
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
  onDeleteOrder: (orderId: string) => void;
}

type RecordsTab = 'orders' | 'customers';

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

export function SavedRecordsSection({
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
  onDeleteOrder,
}: SavedRecordsSectionProps) {
  const [activeTab, setActiveTab] = useState<RecordsTab>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) {
        return false;
      }
      if (!normalizedQuery) return true;

      const haystack = [
        order.orderNumber,
        order.jobName,
        order.customerName,
        order.customerEmail,
        order.shippingService,
        order.status,
        getStatusLabel(order.status),
        order.notes,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [orders, statusFilter, normalizedQuery]);

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      if (!normalizedQuery) return true;
      const fullName = `${c.firstName} ${c.lastName}`.trim();
      const haystack = [
        fullName,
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

      return haystack.includes(normalizedQuery);
    });
  }, [customers, normalizedQuery]);

  const handleRequestDelete = (id: string, onConfirm: (targetId: string) => void) => {
    if (confirmDeleteId === id) {
      setConfirmDeleteId(null);
      onConfirm(id);
    } else {
      setConfirmDeleteId(id);
    }
  };

  return (
    <section
      id="saved-records"
      className="rounded-xl border border-slate-200 bg-white p-6"
      aria-labelledby="saved-records-heading"
    >
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="saved-records-heading" className="font-display text-lg font-semibold text-slate-900">
            Saved Customers & Orders
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Store client profiles and priced print quotes, search across all fields, and reload any record into the calculator.
          </p>
        </div>

        {authReady && user && (
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="text-xs text-slate-600">
              Signed in as <span className="font-medium text-slate-900">{user.email ?? 'Shop Owner'}</span>
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>

      {!authReady ? (
        <div className="py-10 text-center text-sm text-slate-500">
          Checking account session...
        </div>
      ) : !user ? (
        <div className="mt-5 flex flex-col items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/70 p-5 sm:flex-row sm:items-center">
          <div className="max-w-xl">
            <h3 className="text-sm font-semibold text-slate-900">
              Sign in to save and search customer & order records
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Your customer directory and order history are stored privately per account so you can look up past quotes, client addresses, and shipping details anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : !user.emailVerified ? (
        <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          Your Google account email is not verified. Please sign in with a verified email address to access saved customer and order records.
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 items-center gap-3">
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
                  placeholder="Search name, company, email, phone, address, order #, or job..."
                  aria-label="Search saved customers and orders"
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

              {activeTab === 'orders' && (
                <select
                  aria-label="Filter orders by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  {ORDER_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start lg:self-auto">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('orders');
                  setConfirmDeleteId(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'orders'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Orders & Quotes ({filteredOrders.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('customers');
                  setConfirmDeleteId(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'customers'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Customers ({filteredCustomers.length})
              </button>
            </div>
          </div>

          {activeTab === 'orders' ? (
            filteredOrders.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                {orders.length === 0
                  ? 'No saved orders or quotes yet. Click "New Order" on the Overview or Orders page to create one.'
                  : 'No orders match your current search or status filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3">Order # / Date</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Print Job & Shipping</th>
                      <th className="px-4 py-3 text-right">Total / Net Profit</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.map((order) => {
                      const isLocked = order.status === 'completed' || order.status === 'cancelled';
                      const isConfirming = confirmDeleteId === order.id;

                      return (
                        <tr key={order.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <div className="font-mono font-semibold text-slate-900 tabular-nums">
                              {order.orderNumber}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {formatShortDate(order.createdAtMs)}
                            </div>
                          </td>

                          <td className="px-4 py-3 align-top">
                            <div className="font-medium text-slate-900">{order.customerName}</div>
                            {order.customerEmail && (
                              <div className="mt-0.5 text-[11px] text-slate-500">{order.customerEmail}</div>
                            )}
                          </td>

                          <td className="px-4 py-3 align-top">
                            <div className="font-medium text-slate-900">{order.jobName}</div>
                            <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                              Cost {formatCurrency(order.printCost)} · {order.markupPct.toFixed(1)}% markup ·{' '}
                              <span className="font-sans">{order.shippingService || 'Standard'}</span>
                            </div>
                            {order.notes && (
                              <div className="mt-1 max-w-xs truncate text-[11px] text-slate-500" title={order.notes}>
                                {order.notes}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3 align-top text-right whitespace-nowrap">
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

                          <td className="px-4 py-3 align-top whitespace-nowrap">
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
                                  onUpdateOrderStatus(order.id, e.target.value as OrderStatus)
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

                          <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onLoadOrder(order)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                              >
                                <span>Load</span>
                                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRequestDelete(order.id, onDeleteOrder)}
                                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer ${
                                  isConfirming
                                    ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : 'border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:text-rose-700'
                                }`}
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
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
            )
          ) : filteredCustomers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
              {customers.length === 0
                ? 'No saved customers yet. Click "New Customer" on the Customers page to add one.'
                : 'No customers match your current search.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">Customer / Company</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Shipping Location</th>
                    <th className="px-4 py-3">Notes</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.map((c) => {
                    const fullName = [c.firstName, c.lastName].filter(Boolean).join(' ');
                    const isSelected = selectedCustomerId === c.id;
                    const isConfirming = confirmDeleteId === c.id;
                    const locationLine = [c.city, [c.state, c.postalCode].filter(Boolean).join(' ')]
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <tr
                        key={c.id}
                        className={isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'}
                      >
                        <td className="px-4 py-3 align-top">
                          <div className="font-medium text-slate-900">
                            {fullName}
                            {isSelected && (
                              <span className="ml-2 text-[11px] font-semibold text-blue-700">
                                Active
                              </span>
                            )}
                          </div>
                          {c.company && (
                            <div className="mt-0.5 text-[11px] text-slate-500">{c.company}</div>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          {c.email ? (
                            <div className="text-slate-700">{c.email}</div>
                          ) : (
                            <div className="text-slate-400">No email</div>
                          )}
                          {c.phone && (
                            <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                              {c.phone}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          {c.addressLine1 && <div className="text-slate-700">{c.addressLine1}</div>}
                          <div className="text-[11px] text-slate-500">
                            {locationLine ? `${locationLine} · ${c.country}` : c.country}
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top max-w-xs">
                          <div className="truncate text-[11px] text-slate-500" title={c.notes}>
                            {c.notes || '—'}
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onLoadCustomer(c)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                            >
                              <span>Load</span>
                              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRequestDelete(c.id, onDeleteCustomer)}
                              className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer ${
                                isConfirming
                                  ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                  : 'border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:text-rose-700'
                              }`}
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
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
        </div>
      )}
    </section>
  );
}
