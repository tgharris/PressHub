import { User } from 'firebase/auth';
import {
  ArrowRight,
  ArrowUpRight,
  LogIn,
  LogOut,
  Plus,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  ORDER_STATUS_OPTIONS,
  OrderStatus,
  SavedCustomerRecord,
  SavedOrderRecord,
} from '../services/recordsService';
import { formatCurrency, formatPercent } from '../utils/pricing';

interface OverviewPageProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  customers: SavedCustomerRecord[];
  orders: SavedOrderRecord[];
  onNewOrder: () => void;
  onLoadOrder: (order: SavedOrderRecord) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onViewOrders: () => void;
  onViewCustomers: () => void;
}

function isOrderActive(status: OrderStatus): boolean {
  return status !== 'completed' && status !== 'cancelled';
}

function isExpeditedShipping(shippingService: string, notes: string): boolean {
  const combined = `${shippingService} ${notes}`.toLowerCase();
  return (
    combined.includes('rush') ||
    combined.includes('next-day') ||
    combined.includes('next day') ||
    combined.includes('second-day') ||
    combined.includes('2nd day') ||
    combined.includes('third-day') ||
    combined.includes('3-day') ||
    combined.includes('expedited') ||
    combined.includes('saturday') ||
    combined.includes('deadline') ||
    combined.includes('urgent')
  );
}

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

function formatDeadlineDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return trimmed;
  try {
    const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(dt);
  } catch {
    return trimmed;
  }
}

export function OverviewPage({
  user,
  authReady,
  onSignIn,
  onSignOut,
  customers,
  orders,
  onNewOrder,
  onLoadOrder,
  onUpdateOrderStatus,
  onViewOrders,
  onViewCustomers,
}: OverviewPageProps) {
  const currentYear = new Date().getFullYear();

  const metrics = useMemo(() => {
    const startOfYearMs = new Date(currentYear, 0, 1).getTime();

    let ytdRevenue = 0;
    let ytdNetProfit = 0;
    let ytdOrderCount = 0;
    let ytdCompletedRevenue = 0;

    let quoteCount = 0;
    let orderedCount = 0;
    let inProductionCount = 0;
    let shippedCount = 0;
    let activePipelineValue = 0;
    let priorityDeadlinesCount = 0;

    const activeOrders: SavedOrderRecord[] = [];
    const spendByCustomer = new Map<string, { orders: number; total: number }>();

    for (const order of orders) {
      const isCancelled = order.status === 'cancelled';
      const isActive = isOrderActive(order.status);

      if (order.createdAtMs >= startOfYearMs && !isCancelled) {
        ytdRevenue += order.customerTotal;
        ytdNetProfit += order.netProfit;
        ytdOrderCount += 1;
        if (order.status === 'completed' || order.status === 'shipped') {
          ytdCompletedRevenue += order.customerTotal;
        }
      }

      if (isActive) {
        activeOrders.push(order);
        activePipelineValue += order.customerTotal;
        if (isExpeditedShipping(order.shippingService, order.notes)) {
          priorityDeadlinesCount += 1;
        }
        if (order.status === 'quote') quoteCount += 1;
        else if (order.status === 'ordered') orderedCount += 1;
        else if (order.status === 'in_production') inProductionCount += 1;
        else if (order.status === 'shipped') shippedCount += 1;
      }

      if (!isCancelled) {
        const prev = spendByCustomer.get(order.customerId) ?? { orders: 0, total: 0 };
        spendByCustomer.set(order.customerId, {
          orders: prev.orders + 1,
          total: prev.total + order.customerTotal,
        });
      }
    }

    activeOrders.sort((a, b) => {
      const aUrgent = isExpeditedShipping(a.shippingService, a.notes) ? 0 : 1;
      const bUrgent = isExpeditedShipping(b.shippingService, b.notes) ? 0 : 1;
      if (aUrgent !== bUrgent) return aUrgent - bUrgent;
      return b.updatedAtMs - a.updatedAtMs || b.createdAtMs - a.createdAtMs;
    });

    const newCustomersYtd = customers.filter((c) => c.createdAtMs >= startOfYearMs).length;
    let customersWithOrders = 0;
    let repeatCustomers = 0;
    let lifetimeCustomerSpend = 0;

    for (const stats of spendByCustomer.values()) {
      if (stats.orders > 0) {
        customersWithOrders += 1;
        lifetimeCustomerSpend += stats.total;
      }
      if (stats.orders >= 2) {
        repeatCustomers += 1;
      }
    }

    const avgCustomerValue =
      customersWithOrders > 0 ? lifetimeCustomerSpend / customersWithOrders : 0;
    const avgOrderValueYtd = ytdOrderCount > 0 ? ytdRevenue / ytdOrderCount : 0;
    const ytdProfitMarginPct = ytdRevenue > 0 ? (ytdNetProfit / ytdRevenue) * 100 : 0;
    const repeatRatePct =
      customersWithOrders > 0 ? (repeatCustomers / customersWithOrders) * 100 : 0;

    const topCustomers = customers
      .map((c) => {
        const stats = spendByCustomer.get(c.id) ?? { orders: 0, total: 0 };
        return {
          customer: c,
          fullName: [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || 'Unnamed Customer',
          orders: stats.orders,
          total: stats.total,
        };
      })
      .filter((entry) => entry.orders > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    return {
      ytdRevenue,
      ytdNetProfit,
      ytdOrderCount,
      ytdCompletedRevenue,
      ytdProfitMarginPct,
      avgOrderValueYtd,
      activeOrders,
      activePipelineValue,
      priorityDeadlinesCount,
      quoteCount,
      orderedCount,
      inProductionCount,
      shippedCount,
      totalCustomers: customers.length,
      newCustomersYtd,
      customersWithOrders,
      repeatCustomers,
      repeatRatePct,
      avgCustomerValue,
      topCustomers,
    };
  }, [customers, orders, currentYear]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
            Overview
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Business snapshot covering active print jobs and deadlines, {currentYear} year-to-date financials, and customer metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {authReady && user && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          )}
          <button
            type="button"
            onClick={onNewOrder}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Order</span>
          </button>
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
              Sign in to view your live business overview
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Sign in with Google to display year-to-date revenue, net profit, active order deadlines, and customer metrics from your saved records.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : !user.emailVerified ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          Your Google account email is not verified. Please sign in with a verified email address to view your business overview.
        </div>
      ) : (
        <>
          <section
            aria-label="Year-to-date financial and business summary"
            className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0"
          >
            <div className="px-6 py-5">
              <div className="text-xs font-medium text-slate-500">
                Revenue YTD ({currentYear})
              </div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(metrics.ytdRevenue)}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {metrics.ytdOrderCount} {metrics.ytdOrderCount === 1 ? 'order' : 'orders'} ·{' '}
                {formatCurrency(metrics.avgOrderValueYtd)} avg
              </div>
            </div>

            <div className="px-6 py-5">
              <div className="text-xs font-medium text-slate-500">
                Net Profit YTD ({currentYear})
              </div>
              <div
                className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
                  metrics.ytdNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {formatCurrency(metrics.ytdNetProfit)}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {formatPercent(metrics.ytdProfitMarginPct)} net margin YTD
              </div>
            </div>

            <div className="px-6 py-5">
              <div className="text-xs font-medium text-slate-500">
                Active Orders &amp; Pipeline
              </div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-blue-700 tabular-nums">
                {metrics.activeOrders.length}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {formatCurrency(metrics.activePipelineValue)} open ·{' '}
                {metrics.priorityDeadlinesCount} priority
              </div>
            </div>

            <div className="px-6 py-5">
              <div className="text-xs font-medium text-slate-500">
                Total Customers
              </div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {metrics.totalCustomers}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {metrics.newCustomersYtd} new YTD · {metrics.repeatCustomers} repeat
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section
              aria-labelledby="overview-active-orders-heading"
              className="rounded-xl border border-slate-200 bg-white lg:col-span-8"
            >
              <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2
                    id="overview-active-orders-heading"
                    className="font-display text-base font-semibold text-slate-900"
                  >
                    Active Orders &amp; Deadlines
                  </h2>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span>In Production: {metrics.inProductionCount}</span>
                    <span aria-hidden="true">·</span>
                    <span>Ordered: {metrics.orderedCount}</span>
                    <span aria-hidden="true">·</span>
                    <span>Shipped: {metrics.shippedCount}</span>
                    <span aria-hidden="true">·</span>
                    <span>Quotes: {metrics.quoteCount}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onViewOrders}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>View All Orders</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {metrics.activeOrders.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    No active orders or open quotes right now.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Start a new quote in the calculator to track production turnaround and deadlines here.
                  </p>
                  <button
                    type="button"
                    onClick={onNewOrder}
                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>New Order</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                        <th className="py-3 pl-6 pr-3">Order / Job</th>
                        <th className="px-3 py-3">Turnaround &amp; Deadline Notes</th>
                        <th className="px-3 py-3 text-right">Total</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="py-3 pl-3 pr-6 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {metrics.activeOrders.slice(0, 8).map((order) => {
                        const priority = isExpeditedShipping(order.shippingService, order.notes);

                        return (
                          <tr key={order.id} className="hover:bg-slate-50/80">
                            <td className="py-3.5 pl-6 pr-3 align-top">
                              <div className="font-medium text-slate-900">
                                {order.projectName || order.jobName}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                <span className="font-mono font-medium text-slate-700 tabular-nums">
                                  {order.orderNumber}
                                </span>
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                <span>{order.customerName}</span>
                                {order.items.length > 1 ? (
                                  <>
                                    <span className="mx-1.5" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="font-medium text-blue-700">
                                      {order.items.length} items
                                    </span>
                                    {order.jobName && (
                                      <>
                                        <span className="mx-1.5" aria-hidden="true">
                                          ·
                                        </span>
                                        <span>{order.jobName}</span>
                                      </>
                                    )}
                                  </>
                                ) : (
                                  order.projectName &&
                                  order.projectName !== order.jobName && (
                                    <>
                                      <span className="mx-1.5" aria-hidden="true">
                                        ·
                                      </span>
                                      <span>{order.jobName}</span>
                                    </>
                                  )
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3.5 align-top">
                              <div className="text-slate-800">
                                <span className="font-medium">
                                  {order.shippingService || 'Standard Shipping'}
                                </span>
                                {priority && (
                                  <span className="ml-1.5 font-semibold text-amber-700">
                                    · Priority
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {order.deadline && (
                                  <span className="font-mono font-medium text-slate-700 tabular-nums">
                                    Due {formatDeadlineDate(order.deadline)}
                                    {order.notes ? ' · ' : ''}
                                  </span>
                                )}
                                {order.notes ? (
                                  <span className="text-slate-700">{order.notes}</span>
                                ) : !order.deadline ? (
                                  <span>Placed {formatShortDate(order.createdAtMs)}</span>
                                ) : null}
                              </div>
                            </td>

                            <td className="px-3 py-3.5 align-top text-right whitespace-nowrap">
                              <div className="font-mono font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(order.customerTotal)}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-emerald-700 tabular-nums">
                                {formatCurrency(order.netProfit)} net
                              </div>
                            </td>

                            <td className="px-3 py-3.5 align-top whitespace-nowrap">
                              <select
                                aria-label={`Status for ${order.orderNumber}`}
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
                            </td>

                            <td className="py-3.5 pl-3 pr-6 align-top text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onLoadOrder(order)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                              >
                                <span>Open</span>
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
            </section>

            <section
              aria-labelledby="overview-customer-metrics-heading"
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4"
            >
              <div>
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2
                      id="overview-customer-metrics-heading"
                      className="font-display text-base font-semibold text-slate-900"
                    >
                      Customer Metrics
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Retention and lifetime order performance
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onViewCustomers}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Directory</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <dl className="mt-4 space-y-3 border-b border-slate-100 pb-5 text-xs">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Saved Customers</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {metrics.totalCustomers}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Customers with Orders</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {metrics.customersWithOrders}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Repeat Clients (2+ orders)</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {metrics.repeatCustomers} ({formatPercent(metrics.repeatRatePct, 0)})
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-slate-600">New Customers ({currentYear} YTD)</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {metrics.newCustomersYtd}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Avg. Spend per Client</dt>
                    <dd className="font-mono font-semibold text-blue-700 tabular-nums">
                      {formatCurrency(metrics.avgCustomerValue)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5">
                  <h3 className="text-xs font-semibold text-slate-700">Top Clients by Order Value</h3>
                  {metrics.topCustomers.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Top customers will appear once orders are saved.
                    </p>
                  ) : (
                    <ul className="mt-2.5 divide-y divide-slate-100 text-xs">
                      {metrics.topCustomers.map(({ customer, fullName, orders: count, total }) => (
                        <li key={customer.id} className="flex items-center justify-between gap-3 py-2">
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-900">{fullName}</div>
                            <div className="truncate text-[11px] text-slate-500">
                              {customer.company ? `${customer.company} · ` : ''}
                              {count} {count === 1 ? 'order' : 'orders'}
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                            {formatCurrency(total)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
