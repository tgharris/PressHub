import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { useEffect, useRef, useState } from 'react';
import { CalculatorWorkspace } from './components/CalculatorWorkspace';
import { CatalogPriceSheet } from './components/CatalogPriceSheet';
import {
  CustomerInfo,
  EMPTY_CUSTOMER_INFO,
} from './components/CustomerInfoSection';
import { CustomersPage } from './components/CustomersPage';
import { AppPage, Header } from './components/Header';
import { MarkupCurveChart } from './components/MarkupCurveChart';
import { NewCustomerModal } from './components/NewCustomerModal';
import { NewOrderModal, NewOrderSubmitPayload } from './components/NewOrderModal';
import { OrdersPage } from './components/OrdersPage';
import { OverviewPage } from './components/OverviewPage';
import { PricingGuideSection } from './components/PricingGuideSection';
import { ProductCatalogPage } from './components/ProductCatalogPage';
import { auth, googleProvider } from './firebase';
import {
  OrderStatus,
  SavedCustomerRecord,
  SavedOrderRecord,
  createCustomerRecord,
  createOrderRecord,
  deleteCustomerRecord,
  deleteOrderRecord,
  subscribeCustomers,
  subscribeOrders,
  updateOrderStatusRecord,
} from './services/recordsService';
import {
  CostBracket,
  CurveConfig,
  DEFAULT_BRACKETS,
  DEFAULT_CATALOG_ITEMS,
  FeeConfig,
  PricingModelMode,
  PrintProductItem,
  RoundingMode,
  SHOP_PROFILE_PRESETS,
  TaxConfig,
  exportCatalogToCsv,
} from './utils/pricing';
import {
  ShippingConfig,
  detectRegionFromAddress,
  normalizeServiceForRegion,
} from './utils/shipping';

const STORAGE_KEY = 'pressscale_pricing_state_v1';

const DEFAULT_SHIPPING_CONFIG: ShippingConfig = {
  handlingMode: 'passthrough',
  region: 'us_contiguous',
  serviceLevel: 'ground',
  rushOption: 'none',
};

const DEFAULT_TAX_CONFIG: TaxConfig = {
  enabled: false,
  ratePct: 7.25,
  taxShipping: true,
};

interface PersistedState {
  cost: number;
  jobName: string;
  curve: CurveConfig;
  brackets: CostBracket[];
  mode: PricingModelMode;
  rounding: RoundingMode;
  feeConfig: FeeConfig;
  shippingConfig: ShippingConfig;
  taxConfig: TaxConfig;
  catalogItems: PrintProductItem[];
  customer: CustomerInfo;
}

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        cost: typeof parsed.cost === 'number' && parsed.cost > 0 ? parsed.cost : 14.0,
        jobName: typeof parsed.jobName === 'string' ? parsed.jobName : 'Matte Business Cards',
        curve: parsed.curve ?? SHOP_PROFILE_PRESETS[0].curve,
        brackets: Array.isArray(parsed.brackets) && parsed.brackets.length > 0 ? parsed.brackets : DEFAULT_BRACKETS,
        mode: parsed.mode === 'brackets' ? 'brackets' : 'curve',
        rounding: parsed.rounding ?? '99',
        feeConfig: parsed.feeConfig ?? { enabled: true, percentFee: 2.9, fixedFee: 0.3 },
        shippingConfig: parsed.shippingConfig
          ? { ...DEFAULT_SHIPPING_CONFIG, ...parsed.shippingConfig }
          : DEFAULT_SHIPPING_CONFIG,
        taxConfig: parsed.taxConfig
          ? { ...DEFAULT_TAX_CONFIG, ...parsed.taxConfig }
          : DEFAULT_TAX_CONFIG,
        catalogItems: Array.isArray(parsed.catalogItems)
          ? parsed.catalogItems.map((item) => {
              const def = DEFAULT_CATALOG_ITEMS.find((d) => d.id === item.id);
              return {
                ...item,
                printProcess: item.printProcess ?? def?.printProcess,
                size: item.size ?? def?.size,
                paperMedia: item.paperMedia ?? def?.paperMedia,
                trim: item.trim ?? def?.trim,
                flap: item.flap ?? def?.flap,
                quantity: item.quantity ?? def?.quantity ?? item.unitLabel,
              };
            })
          : DEFAULT_CATALOG_ITEMS,
        customer: parsed.customer ? { ...EMPTY_CUSTOMER_INFO, ...parsed.customer } : EMPTY_CUSTOMER_INFO,
      };
    }
  } catch {
    // Fallback cleanly to defaults if storage is unavailable
  }

  return {
    cost: 14.0,
    jobName: 'Matte Business Cards',
    curve: SHOP_PROFILE_PRESETS[0].curve,
    brackets: DEFAULT_BRACKETS,
    mode: 'curve',
    rounding: '99',
    feeConfig: { enabled: true, percentFee: 2.9, fixedFee: 0.3 },
    shippingConfig: DEFAULT_SHIPPING_CONFIG,
    taxConfig: DEFAULT_TAX_CONFIG,
    catalogItems: DEFAULT_CATALOG_ITEMS,
    customer: EMPTY_CUSTOMER_INFO,
  };
}

export default function App() {
  const [initial] = useState<PersistedState>(loadInitialState);

  const [cost, setCost] = useState<number>(initial.cost);
  const [jobName, setJobName] = useState<string>(initial.jobName);
  const [curve, setCurve] = useState<CurveConfig>(initial.curve);
  const [brackets, setBrackets] = useState<CostBracket[]>(initial.brackets);
  const [mode, setMode] = useState<PricingModelMode>(initial.mode);
  const [rounding, setRounding] = useState<RoundingMode>(initial.rounding);
  const [feeConfig, setFeeConfig] = useState<FeeConfig>(initial.feeConfig);
  const [shippingConfig, setShippingConfig] = useState<ShippingConfig>(initial.shippingConfig);
  const [taxConfig, setTaxConfig] = useState<TaxConfig>(initial.taxConfig);
  const [catalogItems, setCatalogItems] = useState<PrintProductItem[]>(initial.catalogItems);
  const [customer, setCustomer] = useState<CustomerInfo>(initial.customer);
  const [activePage, setActivePage] = useState<AppPage>(() => {
    if (typeof window === 'undefined') return 'calculator';
    if (window.location.hash === '#product-catalog') return 'product-catalog';
    if (window.location.hash === '#customers') return 'customers';
    if (window.location.hash === '#orders') return 'orders';
    if (window.location.hash === '#overview') return 'overview';
    return 'calculator';
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [customers, setCustomers] = useState<SavedCustomerRecord[]>([]);
  const [orders, setOrders] = useState<SavedOrderRecord[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [isNewCustomerModalOpen, setIsNewCustomerModalOpen] = useState(false);
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [newOrderInitialCustomerId, setNewOrderInitialCustomerId] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const showFeedback = (type: 'success' | 'error', text: string) => {
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setSaveFeedback({ type, text });
    feedbackTimerRef.current = window.setTimeout(() => {
      setSaveFeedback(null);
    }, 4500);
  };

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCustomers([]);
        setOrders([]);
        setSelectedCustomerId(null);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !user.emailVerified) {
      setCustomers([]);
      setOrders([]);
      return;
    }

    const handleAsyncError = (err: unknown) => {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    };

    const unsubCustomers = subscribeCustomers(user.uid, setCustomers, handleAsyncError);
    const unsubOrders = subscribeOrders(user.uid, setOrders, handleAsyncError);

    return () => {
      unsubCustomers();
      unsubOrders();
    };
  }, [user]);

  useEffect(() => {
    try {
      const payload: PersistedState = {
        cost,
        jobName,
        curve,
        brackets,
        mode,
        rounding,
        feeConfig,
        shippingConfig,
        taxConfig,
        catalogItems,
        customer,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [cost, jobName, curve, brackets, mode, rounding, feeConfig, shippingConfig, taxConfig, catalogItems, customer]);

  const handleCustomerChange = (nextCustomer: CustomerInfo) => {
    setCustomer(nextCustomer);
    const addressChanged =
      nextCustomer.country !== customer.country || nextCustomer.state !== customer.state;
    if (addressChanged) {
      const detectedRegion = detectRegionFromAddress(nextCustomer.country, nextCustomer.state);
      if (detectedRegion !== shippingConfig.region) {
        setShippingConfig((prev) => ({
          ...prev,
          region: detectedRegion,
          serviceLevel: normalizeServiceForRegion(detectedRegion, prev.serviceLevel),
        }));
      }
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#product-catalog') {
        setActivePage('product-catalog');
      } else if (window.location.hash === '#customers') {
        setActivePage('customers');
      } else if (window.location.hash === '#orders') {
        setActivePage('orders');
      } else if (window.location.hash === '#overview') {
        setActivePage('overview');
      } else if (window.location.hash) {
        setActivePage('calculator');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = (page: AppPage, sectionId?: string) => {
    setActivePage(page);
    if (
      page === 'product-catalog' ||
      page === 'customers' ||
      page === 'orders' ||
      page === 'overview'
    ) {
      window.location.hash = page;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!sectionId) {
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    window.location.hash = sectionId;
    window.setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }, 30);
  };

  const handleAddCatalogItem = (item: Omit<PrintProductItem, 'id'>) => {
    const newItem: PrintProductItem = {
      ...item,
      id: `sku-${Date.now()}`,
    };
    setCatalogItems((prev) => [newItem, ...prev]);
  };

  const handleRestoreCatalogItem = (item: PrintProductItem) => {
    setCatalogItems((prev) => (prev.some((p) => p.id === item.id) ? prev : [item, ...prev]));
  };

  const handleSaveToCatalog = (name: string, itemCost: number) => {
    const newItem: PrintProductItem = {
      id: `sku-${Date.now()}`,
      name,
      category: 'Custom Quote',
      printProcess: 'Custom',
      size: 'Standard',
      paperMedia: 'Standard Stock',
      trim: 'Standard',
      flap: '—',
      quantity: '1',
      unitLabel: '1 run',
      cost: Math.round(itemCost * 100) / 100,
    };
    setCatalogItems((prev) => [newItem, ...prev]);
  };

  const handleUpdateCatalogItem = (id: string, updated: Omit<PrintProductItem, 'id'>) => {
    setCatalogItems((prev) =>
      prev.map((item) => (item.id === id ? { ...updated, id } : item))
    );
  };

  const handleUpdateItemCost = (id: string, nextCost: number) => {
    setCatalogItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, cost: nextCost } : item))
    );
  };

  const handleRemoveItem = (id: string) => {
    setCatalogItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleLoadItemInCalculator = (item: PrintProductItem) => {
    setJobName(item.name);
    setCost(item.cost);
    handleNavigate('calculator', 'calculator');
  };

  const handleExportCsv = () => {
    exportCatalogToCsv(
      catalogItems,
      curve,
      brackets,
      mode,
      rounding,
      feeConfig,
      shippingConfig,
      taxConfig
    );
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setSaveFeedback(null);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      showFeedback('error', 'Could not complete Google sign-in. Please try again.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedCustomerId(null);
    setSaveFeedback(null);
  };

  const handleLoadCustomer = (record: SavedCustomerRecord) => {
    const nextCustomer: CustomerInfo = {
      firstName: record.firstName,
      lastName: record.lastName,
      company: record.company,
      email: record.email,
      phone: record.phone,
      country: record.country,
      addressLine1: record.addressLine1,
      addressLine2: record.addressLine2,
      city: record.city,
      state: record.state,
      postalCode: record.postalCode,
      notes: record.notes,
    };
    handleCustomerChange(nextCustomer);
    setSelectedCustomerId(record.id);
    showFeedback(
      'success',
      `Loaded customer: ${[record.firstName, record.lastName].filter(Boolean).join(' ')}`
    );
    handleNavigate('calculator', 'calculator');
  };

  const handleDeleteCustomer = async (customerId: string) => {
    if (!user) return;
    try {
      await deleteCustomerRecord(user.uid, customerId);
      if (selectedCustomerId === customerId) {
        setSelectedCustomerId(null);
      }
    } catch (error) {
      setFatalError(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const handleLoadOrder = (order: SavedOrderRecord) => {
    setJobName(order.jobName);
    if (order.printCost > 0) {
      setCost(order.printCost);
    }
    const matchingCustomer = customers.find((c) => c.id === order.customerId);
    if (matchingCustomer) {
      handleCustomerChange({
        firstName: matchingCustomer.firstName,
        lastName: matchingCustomer.lastName,
        company: matchingCustomer.company,
        email: matchingCustomer.email,
        phone: matchingCustomer.phone,
        country: matchingCustomer.country,
        addressLine1: matchingCustomer.addressLine1,
        addressLine2: matchingCustomer.addressLine2,
        city: matchingCustomer.city,
        state: matchingCustomer.state,
        postalCode: matchingCustomer.postalCode,
        notes: order.notes || matchingCustomer.notes,
      });
      setSelectedCustomerId(matchingCustomer.id);
    }
    showFeedback('success', `Loaded ${order.orderNumber} (${order.jobName}) into calculator.`);
    handleNavigate('calculator', 'calculator');
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!user) return;
    try {
      await updateOrderStatusRecord(user.uid, orderId, status);
    } catch (error) {
      setFatalError(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!user) return;
    try {
      await deleteOrderRecord(user.uid, orderId);
    } catch (error) {
      setFatalError(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const isSignedInVerified = Boolean(user && user.emailVerified);

  const handleOpenNewOrderModal = (customerId: string | null = null) => {
    setNewOrderInitialCustomerId(customerId);
    setIsNewOrderModalOpen(true);
  };

  const handleSubmitNewCustomer = async (nextCustomer: CustomerInfo) => {
    if (!user || !user.emailVerified) {
      throw new Error('Please sign in with a verified Google account to add a customer.');
    }

    const newId = await createCustomerRecord(user.uid, nextCustomer);
    setSelectedCustomerId(newId);
    setIsNewCustomerModalOpen(false);
    const displayCustomer =
      [nextCustomer.firstName, nextCustomer.lastName].filter(Boolean).join(' ') || 'customer';
    showFeedback('success', `Customer ${displayCustomer} added to your directory.`);
  };

  const handleSubmitNewOrder = async (payload: NewOrderSubmitPayload) => {
    if (!user || !user.emailVerified) {
      throw new Error('Please sign in with a verified Google account to create an order.');
    }

    let targetCustomerId = payload.existingCustomerId;
    let customerInfo: CustomerInfo;

    if (payload.customerMode === 'new') {
      targetCustomerId = await createCustomerRecord(user.uid, payload.newCustomer);
      customerInfo = payload.newCustomer;
    } else {
      const existing = customers.find((c) => c.id === payload.existingCustomerId);
      if (!existing) {
        throw new Error('Selected customer was not found. Please pick another customer.');
      }
      targetCustomerId = existing.id;
      customerInfo = {
        firstName: existing.firstName,
        lastName: existing.lastName,
        company: existing.company,
        email: existing.email,
        phone: existing.phone,
        country: existing.country,
        addressLine1: existing.addressLine1,
        addressLine2: existing.addressLine2,
        city: existing.city,
        state: existing.state,
        postalCode: existing.postalCode,
        notes: existing.notes,
      };
    }

    if (!targetCustomerId) {
      throw new Error('Customer record is required before creating an order.');
    }

    await createOrderRecord(
      user.uid,
      targetCustomerId,
      customerInfo,
      payload.jobName,
      payload.priceResult,
      payload.shippingConfig,
      payload.taxConfig,
      payload.status,
      payload.notes,
      payload.projectName,
      payload.deadline,
      payload.items
    );

    setSelectedCustomerId(targetCustomerId);
    setIsNewOrderModalOpen(false);
    const displayCustomer =
      [customerInfo.firstName, customerInfo.lastName].filter(Boolean).join(' ') || 'customer';
    showFeedback('success', `Order created for ${displayCustomer}.`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        activePage={activePage}
        onNavigate={handleNavigate}
        onExportCsv={handleExportCsv}
      />

      <main className="mx-auto max-w-7xl space-y-8 px-6 py-8">
        {saveFeedback && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
              saveFeedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {saveFeedback.text}
          </div>
        )}

        {activePage === 'overview' ? (
          <OverviewPage
            user={user}
            authReady={authReady}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            customers={customers}
            orders={orders}
            onNewOrder={() => handleOpenNewOrderModal(null)}
            onLoadOrder={handleLoadOrder}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onViewOrders={() => handleNavigate('orders')}
            onViewCustomers={() => handleNavigate('customers')}
          />
        ) : activePage === 'product-catalog' ? (
          <ProductCatalogPage
            items={catalogItems}
            curve={curve}
            brackets={brackets}
            mode={mode}
            rounding={rounding}
            feeConfig={feeConfig}
            shippingConfig={shippingConfig}
            taxConfig={taxConfig}
            activeCost={cost}
            onAddItem={handleAddCatalogItem}
            onUpdateItem={handleUpdateCatalogItem}
            onRestoreItem={handleRestoreCatalogItem}
            onUpdateItemCost={handleUpdateItemCost}
            onRemoveItem={handleRemoveItem}
            onLoadItemInCalculator={handleLoadItemInCalculator}
            onResetCatalog={() => setCatalogItems(DEFAULT_CATALOG_ITEMS)}
            onBackToCalculator={() => handleNavigate('calculator')}
          />
        ) : activePage === 'orders' ? (
          <OrdersPage
            user={user}
            authReady={authReady}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            orders={orders}
            onLoadOrder={handleLoadOrder}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onDeleteOrder={handleDeleteOrder}
            onNewOrder={() => handleOpenNewOrderModal(null)}
            onBackToCalculator={() => handleNavigate('calculator')}
          />
        ) : activePage === 'customers' ? (
          <CustomersPage
            user={user}
            authReady={authReady}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            customers={customers}
            orders={orders}
            selectedCustomerId={selectedCustomerId}
            onLoadCustomer={handleLoadCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            onLoadOrder={handleLoadOrder}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onNewOrderForCustomer={(customerId) => handleOpenNewOrderModal(customerId)}
            onNewCustomer={() => setIsNewCustomerModalOpen(true)}
            onBackToCalculator={() => handleNavigate('calculator')}
          />
        ) : (
          <>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
                Print Shop Dynamic Pricing Calculator
              </h1>
              <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                Calculate selling prices where lower production costs automatically earn higher markup
                percentages, and higher costs scale smoothly down to competitive margins.
              </p>
            </div>

            <CalculatorWorkspace
              jobName={jobName}
              onJobNameChange={setJobName}
              cost={cost}
              onCostChange={setCost}
              curve={curve}
              onCurveChange={setCurve}
              brackets={brackets}
              onBracketsChange={setBrackets}
              mode={mode}
              onModeChange={setMode}
              rounding={rounding}
              onRoundingChange={setRounding}
              feeConfig={feeConfig}
              onFeeConfigChange={setFeeConfig}
              shippingConfig={shippingConfig}
              onShippingConfigChange={setShippingConfig}
              taxConfig={taxConfig}
              onTaxConfigChange={setTaxConfig}
              customerLocation={{ country: customer.country, state: customer.state }}
              catalogItems={catalogItems}
              onSaveToCatalog={handleSaveToCatalog}
            />

            <MarkupCurveChart
              currentCost={cost}
              curve={curve}
              brackets={brackets}
              mode={mode}
              rounding={rounding}
              feeConfig={feeConfig}
              onSelectCost={setCost}
            />

            <CatalogPriceSheet
              items={catalogItems}
              curve={curve}
              brackets={brackets}
              mode={mode}
              rounding={rounding}
              feeConfig={feeConfig}
              shippingConfig={shippingConfig}
              taxConfig={taxConfig}
              activeCost={cost}
              onAddItem={handleAddCatalogItem}
              onUpdateItemCost={handleUpdateItemCost}
              onRemoveItem={handleRemoveItem}
              onLoadItemInCalculator={handleLoadItemInCalculator}
              onResetCatalog={() => setCatalogItems(DEFAULT_CATALOG_ITEMS)}
            />

            <PricingGuideSection
              curve={curve}
              brackets={brackets}
              mode={mode}
              rounding={rounding}
              feeConfig={feeConfig}
            />
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-6 text-xs text-slate-500 sm:flex-row">
          <span>PressHub · Print Shop Dynamic Markup Calculator</span>
          <span>All pricing calculations run locally in your browser.</span>
        </div>
      </footer>

      <NewOrderModal
        isOpen={isNewOrderModalOpen}
        onClose={() => setIsNewOrderModalOpen(false)}
        isSignedIn={isSignedInVerified}
        onSignIn={handleSignIn}
        customers={customers}
        initialCustomerId={newOrderInitialCustomerId}
        catalogItems={catalogItems}
        curve={curve}
        brackets={brackets}
        mode={mode}
        rounding={rounding}
        feeConfig={feeConfig}
        defaultShippingConfig={shippingConfig}
        defaultTaxConfig={taxConfig}
        onSubmitOrder={handleSubmitNewOrder}
      />

      <NewCustomerModal
        isOpen={isNewCustomerModalOpen}
        onClose={() => setIsNewCustomerModalOpen(false)}
        isSignedIn={isSignedInVerified}
        onSignIn={handleSignIn}
        onSubmitCustomer={handleSubmitNewCustomer}
      />
    </div>
  );
}
