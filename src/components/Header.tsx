import { Download } from 'lucide-react';

export type AppPage = 'overview' | 'calculator' | 'orders' | 'customers' | 'product-catalog';

interface HeaderProps {
  activePage: AppPage;
  onNavigate: (page: AppPage, sectionId?: string) => void;
  onExportCsv: () => void;
}

export function Header({ activePage, onNavigate, onExportCsv }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2.5 px-3 py-4 sm:gap-8 sm:px-6">
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('calculator');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
        >
          PressHub
        </a>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-3 overflow-x-auto text-xs font-medium text-slate-600 sm:gap-6 sm:text-sm"
        >
          <a
            href="#overview"
            aria-current={activePage === 'overview' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('overview');
            }}
            className={`py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 ${
              activePage === 'overview'
                ? 'font-semibold text-slate-900 underline underline-offset-4'
                : ''
            }`}
          >
            Overview
          </a>
          <a
            href="#orders"
            aria-current={activePage === 'orders' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('orders');
            }}
            className={`py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 ${
              activePage === 'orders'
                ? 'font-semibold text-slate-900 underline underline-offset-4'
                : ''
            }`}
          >
            Orders
          </a>
          <a
            href="#customers"
            aria-current={activePage === 'customers' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('customers');
            }}
            className={`py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 ${
              activePage === 'customers'
                ? 'font-semibold text-slate-900 underline underline-offset-4'
                : ''
            }`}
          >
            Customers
          </a>
          <a
            href="#product-catalog"
            aria-current={activePage === 'product-catalog' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('product-catalog');
            }}
            className={`py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 ${
              activePage === 'product-catalog'
                ? 'font-semibold text-slate-900 underline underline-offset-4'
                : ''
            }`}
          >
            Catalog
          </a>
          <a
            href="#"
            aria-current={activePage === 'calculator' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('calculator');
            }}
            className={`py-1 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 ${
              activePage === 'calculator'
                ? 'font-semibold text-slate-900 underline underline-offset-4'
                : ''
            }`}
          >
            Calculator
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0 sm:gap-2 sm:px-4 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Export Price CSV</span>
            <span className="sm:hidden">CSV</span>
          </button>
        </div>
      </div>
    </header>
  );
}
