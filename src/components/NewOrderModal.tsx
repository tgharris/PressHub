import { Check, ChevronUp, LogIn, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { OrderLineItem, OrderStatus, SavedCustomerRecord } from '../services/recordsService';
import {
  CostBracket,
  CurveConfig,
  FeeConfig,
  PriceCalculationResult,
  PricingModelMode,
  PrintProductItem,
  RoundingMode,
  TRIM_IMAGE_BY_LABEL,
  TaxConfig,
  applyRounding,
  calculateDynamicMarkup,
  formatCurrency,
  formatPercent,
  getSuggestedTaxRate,
  parseCatalogQuantitySchedule,
  parsePaperMediaUnitCost,
  splitCatalogOptionList,
} from '../utils/pricing';
import {
  RUSH_PRODUCTION_OPTIONS,
  RushProductionOption,
  SHIPPING_REGION_OPTIONS,
  ShippingConfig,
  ShippingHandlingMode,
  ShippingRegion,
  ShippingServiceLevel,
  calculateTogShipping,
  detectRegionFromAddress,
  getAvailableServiceLevels,
  normalizeServiceForRegion,
} from '../utils/shipping';
import { CustomerInfo, EMPTY_CUSTOMER_INFO } from './CustomerInfoSection';

export interface NewOrderSubmitPayload {
  customerMode: 'existing' | 'new';
  existingCustomerId: string | null;
  newCustomer: CustomerInfo;
  projectName: string;
  deadline: string;
  jobName: string;
  items: OrderLineItem[];
  status: OrderStatus;
  notes: string;
  shippingConfig: ShippingConfig;
  taxConfig: TaxConfig;
  priceResult: PriceCalculationResult;
}

interface NewOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  onSignIn: () => void;
  customers: SavedCustomerRecord[];
  initialCustomerId?: string | null;
  catalogItems: PrintProductItem[];
  curve: CurveConfig;
  brackets: CostBracket[];
  mode: PricingModelMode;
  rounding: RoundingMode;
  feeConfig: FeeConfig;
  defaultShippingConfig: ShippingConfig;
  defaultTaxConfig: TaxConfig;
  onSubmitOrder: (payload: NewOrderSubmitPayload) => Promise<void>;
}

interface DraftOrderItem {
  key: string;
  itemName: string;
  catalogId: string;
  printProcess: string;
  size: string;
  paperMedia: string;
  trim: string;
  flap: string;
  quantity: string;
  costInput: string;
  isCostEditing: boolean;
  isCostOverridden: boolean;
  customerPriceInput: string;
  isCustomerPriceEditing: boolean;
  isCustomerPriceOverridden: boolean;
}

const MAX_ORDER_ITEMS = 25;
const CUSTOM_ITEM_ID = '__custom__';

function createEmptyDraftItem(key: string): DraftOrderItem {
  return {
    key,
    itemName: '',
    catalogId: '',
    printProcess: '',
    size: '',
    paperMedia: '',
    trim: '',
    flap: '',
    quantity: '',
    costInput: '',
    isCostEditing: false,
    isCostOverridden: false,
    customerPriceInput: '',
    isCustomerPriceEditing: false,
    isCustomerPriceOverridden: false,
  };
}

export function NewOrderModal({
  isOpen,
  onClose,
  isSignedIn,
  onSignIn,
  customers,
  initialCustomerId = null,
  catalogItems,
  curve,
  brackets,
  mode,
  rounding,
  feeConfig,
  defaultShippingConfig,
  defaultTaxConfig,
  onSubmitOrder,
}: NewOrderModalProps) {
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('new');
  const [selectedExistingId, setSelectedExistingId] = useState<string>('');
  const [newCustomer, setNewCustomer] = useState<CustomerInfo>(EMPTY_CUSTOMER_INFO);

  const [projectName, setProjectName] = useState('');
  const [deadline, setDeadline] = useState('');
  const [orderItems, setOrderItems] = useState<DraftOrderItem[]>(() => [
    createEmptyDraftItem('item-1'),
  ]);
  const [activeItemKey, setActiveItemKey] = useState<string>('item-1');
  const [orderNotes, setOrderNotes] = useState('');

  const [shippingConfig, setShippingConfig] = useState<ShippingConfig>(defaultShippingConfig);
  const [taxConfig, setTaxConfig] = useState<TaxConfig>(defaultTaxConfig);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const wasOpenRef = useRef(false);
  const nextItemCounterRef = useRef(2);
  const costInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const customerPriceInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Reset modal fields each time it opens
  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!justOpened) return;

    const matchedCustomer =
      (initialCustomerId && customers.find((c) => c.id === initialCustomerId)) ||
      customers[0] ||
      null;

    if (matchedCustomer) {
      setCustomerMode('existing');
      setSelectedExistingId(matchedCustomer.id);
      const region = detectRegionFromAddress(matchedCustomer.country, matchedCustomer.state);
      setShippingConfig({
        ...defaultShippingConfig,
        region,
        serviceLevel: normalizeServiceForRegion(region, defaultShippingConfig.serviceLevel),
      });
    } else {
      setCustomerMode('new');
      setSelectedExistingId('');
      setShippingConfig(defaultShippingConfig);
    }

    setNewCustomer(EMPTY_CUSTOMER_INFO);
    setTaxConfig(defaultTaxConfig);

    setProjectName('');
    setDeadline('');
    nextItemCounterRef.current = 2;
    setOrderItems([createEmptyDraftItem('item-1')]);
    setActiveItemKey('item-1');
    setOrderNotes('');
    setFormError(null);
    setIsSubmitting(false);
  }, [isOpen, initialCustomerId, customers, catalogItems, defaultShippingConfig, defaultTaxConfig]);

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

  const activeCustomerLocation = useMemo(() => {
    if (customerMode === 'existing') {
      const found = customers.find((c) => c.id === selectedExistingId);
      if (found) {
        return { country: found.country, state: found.state };
      }
    }
    return { country: newCustomer.country, state: newCustomer.state };
  }, [customerMode, customers, selectedExistingId, newCustomer.country, newCustomer.state]);

  const suggestedTax = useMemo(
    () => getSuggestedTaxRate(activeCustomerLocation.country, activeCustomerLocation.state),
    [activeCustomerLocation.country, activeCustomerLocation.state]
  );

  const totalPrintCost = useMemo(() => {
    const sum = orderItems.reduce((acc, item) => {
      const parsed = parseFloat(item.costInput);
      return acc + (Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
    }, 0);
    return Math.round(sum * 100) / 100;
  }, [orderItems]);

  const totalItemsCustomerPrice = useMemo(() => {
    const sum = orderItems.reduce((acc, item) => {
      const parsed = parseFloat(item.customerPriceInput);
      return acc + (Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
    }, 0);
    return Math.round(sum * 100) / 100;
  }, [orderItems]);

  const priceResult = useMemo<PriceCalculationResult>(() => {
    const shippingDetails = calculateTogShipping(totalPrintCost, shippingConfig);
    const shippingCost = shippingDetails.shippingCost;
    const rushFee = shippingDetails.rushFee;
    const logisticsCost = shippingDetails.totalLogisticsCost;
    const totalFulfillmentCost = Math.round((totalPrintCost + logisticsCost) * 100) / 100;

    const hasAnyValue = totalItemsCustomerPrice > 0 || totalPrintCost > 0;
    const sellingPrice = hasAnyValue
      ? Math.round((totalItemsCustomerPrice + logisticsCost) * 100) / 100
      : 0;

    const effectiveMarkupPct =
      totalPrintCost > 0
        ? ((totalItemsCustomerPrice - totalPrintCost) / totalPrintCost) * 100
        : 0;

    const taxableAmount =
      taxConfig.enabled && sellingPrice > 0
        ? Math.max(
            0,
            taxConfig.taxShipping || shippingConfig.handlingMode !== 'passthrough'
              ? sellingPrice
              : totalItemsCustomerPrice
          )
        : 0;

    const safeTaxRate = Math.max(0, Number.isFinite(taxConfig.ratePct) ? taxConfig.ratePct : 0);
    const salesTaxAmount =
      taxConfig.enabled && taxableAmount > 0
        ? Math.round(taxableAmount * (safeTaxRate / 100) * 100) / 100
        : 0;

    const customerTotal = Math.round((sellingPrice + salesTaxAmount) * 100) / 100;

    const grossProfit = Math.round((sellingPrice - totalFulfillmentCost) * 100) / 100;
    const grossMarginPct = sellingPrice > 0 ? (grossProfit / sellingPrice) * 100 : 0;

    const processingFee =
      feeConfig.enabled && customerTotal > 0
        ? Math.round(
            (customerTotal * (feeConfig.percentFee / 100) + feeConfig.fixedFee) * 100
          ) / 100
        : 0;

    const netProfit = Math.round((grossProfit - processingFee) * 100) / 100;
    const netMarginPct = sellingPrice > 0 ? (netProfit / sellingPrice) * 100 : 0;

    return {
      cost: totalPrintCost,
      shippingCost,
      rushFee,
      totalFulfillmentCost,
      shippingDetails,
      rawMarkupPct: effectiveMarkupPct,
      rawSellingPrice: sellingPrice,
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
  }, [totalPrintCost, totalItemsCustomerPrice, feeConfig, shippingConfig, taxConfig]);

  const categoryCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of catalogItems) {
      const cat = item.category.trim();
      if (cat) {
        counts.set(cat, (counts.get(cat) ?? 0) + 1);
      }
    }
    return counts;
  }, [catalogItems]);

  const catalogById = useMemo(() => {
    const map = new Map<string, PrintProductItem>();
    for (const item of catalogItems) {
      map.set(item.id, item);
    }
    return map;
  }, [catalogItems]);

  if (!isOpen) {
    return null;
  }

  const getCatalogDisplayName = (item: PrintProductItem) => {
    const cat = item.category.trim();
    if (cat && (categoryCountMap.get(cat) ?? 0) === 1) {
      return cat;
    }
    return item.name || cat;
  };

  const computeCatalogCost = (
    product: PrintProductItem,
    paperOption: string,
    qtyRaw: string
  ) => {
    const qty = Number(qtyRaw);
    const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
    const perPiecePaper = parsePaperMediaUnitCost(paperOption);
    return Math.round((product.cost + perPiecePaper * safeQty) * 100) / 100;
  };

  const computeMarkedUpPrice = (itemCost: number) => {
    if (!Number.isFinite(itemCost) || itemCost <= 0) return 0;
    const rawMarkupPct = calculateDynamicMarkup(itemCost, curve, brackets, mode);
    const rawPrice = itemCost * (1 + rawMarkupPct / 100);
    return applyRounding(rawPrice, itemCost, rounding);
  };

  const availableServices = getAvailableServiceLevels(shippingConfig.region);
  const selectedSavedCustomer =
    customerMode === 'existing'
      ? customers.find((c) => c.id === selectedExistingId) ?? null
      : null;

  const syncShippingRegion = (country: string, state: string) => {
    const nextRegion = detectRegionFromAddress(country, state);
    setShippingConfig((prev) => ({
      ...prev,
      region: nextRegion,
      serviceLevel: normalizeServiceForRegion(nextRegion, prev.serviceLevel),
    }));
  };

  const handleSelectExistingCustomer = (id: string) => {
    setSelectedExistingId(id);
    const found = customers.find((c) => c.id === id);
    if (found) {
      syncShippingRegion(found.country, found.state);
    }
  };

  const handleNewCustomerField = <K extends keyof CustomerInfo>(
    field: K,
    value: CustomerInfo[K]
  ) => {
    const updated = { ...newCustomer, [field]: value };
    setNewCustomer(updated);
    if (field === 'country' || field === 'state') {
      syncShippingRegion(updated.country, updated.state);
    }
  };

  const updateDraftItem = (key: string, updater: (prev: DraftOrderItem) => DraftOrderItem) => {
    setOrderItems((prev) => prev.map((item) => (item.key === key ? updater(item) : item)));
  };

  const handleAddOrderItem = () => {
    if (orderItems.length >= MAX_ORDER_ITEMS) return;
    const nextKey = `item-${nextItemCounterRef.current++}`;
    setOrderItems((prev) => [...prev, createEmptyDraftItem(nextKey)]);
    setActiveItemKey(nextKey);
  };

  const handleRemoveOrderItem = (key: string) => {
    if (orderItems.length <= 1) return;
    const removedIdx = orderItems.findIndex((item) => item.key === key);
    const nextList = orderItems.filter((item) => item.key !== key);
    setOrderItems(nextList);
    if (activeItemKey === key) {
      const fallbackIdx = Math.max(0, removedIdx - 1);
      setActiveItemKey(nextList[fallbackIdx]?.key ?? nextList[0].key);
    }
  };

  const handleSelectCatalogProduct = (key: string, catalogId: string) => {
    if (!catalogId || catalogId === CUSTOM_ITEM_ID) {
      updateDraftItem(key, (prev) => ({
        ...prev,
        itemName: '',
        catalogId,
        printProcess: '',
        size: '',
        paperMedia: '',
        trim: '',
        flap: '',
        quantity: '',
        costInput: '',
        isCostEditing: false,
        isCostOverridden: false,
        customerPriceInput: '',
        isCustomerPriceEditing: false,
        isCustomerPriceOverridden: false,
      }));
      return;
    }

    const product = catalogById.get(catalogId);
    if (!product) return;

    const processList = splitCatalogOptionList(product.printProcess);
    const sizeList = splitCatalogOptionList(product.size);
    const paperList = splitCatalogOptionList(product.paperMedia);
    const trimList = splitCatalogOptionList(product.trim);
    const flapList = splitCatalogOptionList(product.flap);
    const qtySchedule = parseCatalogQuantitySchedule(product);

    const firstPaper = paperList[0] ?? '';
    const initialQty = String(qtySchedule.min);
    const nextCost = computeCatalogCost(product, firstPaper, initialQty);
    const nextCustomerPrice = computeMarkedUpPrice(nextCost);

    updateDraftItem(key, (prev) => ({
      ...prev,
      catalogId,
      printProcess: processList[0] ?? '',
      size: sizeList[0] ?? '',
      paperMedia: firstPaper,
      trim: trimList[0] ?? '',
      flap: flapList[0] ?? '',
      quantity: initialQty,
      costInput: nextCost.toFixed(2),
      isCostEditing: false,
      isCostOverridden: false,
      customerPriceInput: nextCustomerPrice > 0 ? nextCustomerPrice.toFixed(2) : '0.00',
      isCustomerPriceEditing: false,
      isCustomerPriceOverridden: false,
    }));
  };

  const handleChangeCatalogPaper = (key: string, nextPaper: string) => {
    updateDraftItem(key, (prev) => {
      const product = prev.catalogId ? catalogById.get(prev.catalogId) : undefined;
      const nextCostStr =
        product && !prev.isCostOverridden
          ? computeCatalogCost(product, nextPaper, prev.quantity).toFixed(2)
          : prev.costInput;
      const nextCostNum = parseFloat(nextCostStr);
      const nextPriceStr =
        product && !prev.isCostOverridden && !prev.isCustomerPriceOverridden
          ? computeMarkedUpPrice(Number.isFinite(nextCostNum) ? nextCostNum : 0).toFixed(2)
          : prev.customerPriceInput;

      return {
        ...prev,
        paperMedia: nextPaper,
        costInput: nextCostStr,
        customerPriceInput: nextPriceStr,
      };
    });
  };

  const handleChangeCatalogQuantity = (key: string, nextQty: string) => {
    updateDraftItem(key, (prev) => {
      const product = prev.catalogId ? catalogById.get(prev.catalogId) : undefined;
      const nextCostStr =
        product && !prev.isCostOverridden
          ? computeCatalogCost(product, prev.paperMedia, nextQty).toFixed(2)
          : prev.costInput;
      const nextCostNum = parseFloat(nextCostStr);
      const nextPriceStr =
        product && !prev.isCostOverridden && !prev.isCustomerPriceOverridden
          ? computeMarkedUpPrice(Number.isFinite(nextCostNum) ? nextCostNum : 0).toFixed(2)
          : prev.customerPriceInput;

      return {
        ...prev,
        quantity: nextQty,
        costInput: nextCostStr,
        customerPriceInput: nextPriceStr,
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setFormError('Please sign in with Google before saving a new order.');
      return;
    }

    if (customerMode === 'existing' && !selectedSavedCustomer) {
      setFormError('Please select a customer or switch to New Customer.');
      return;
    }

    if (customerMode === 'new' && !newCustomer.firstName.trim()) {
      setFormError('Customer First Name is required.');
      return;
    }

    if (!projectName.trim()) {
      setFormError('Project Name is required.');
      return;
    }

    for (let idx = 0; idx < orderItems.length; idx += 1) {
      const draft = orderItems[idx];
      const itemLabel =
        orderItems.length > 1 ? `${draft.itemName.trim() || `Item ${idx + 1}`}: ` : '';

      if (!draft.catalogId) {
        setActiveItemKey(draft.key);
        setFormError(`${itemLabel}Please select a product or Custom item.`);
        return;
      }

      const product =
        draft.catalogId && draft.catalogId !== CUSTOM_ITEM_ID
          ? catalogById.get(draft.catalogId) ?? null
          : null;

      if (product) {
        const qtySchedule = parseCatalogQuantitySchedule(product);
        const qtyNum = Number(draft.quantity);
        if (
          !draft.quantity.trim() ||
          !Number.isInteger(qtyNum) ||
          qtyNum < qtySchedule.min ||
          qtyNum > qtySchedule.max
        ) {
          setActiveItemKey(draft.key);
          setFormError(
            `${itemLabel}Quantity must be a whole number between ${qtySchedule.min.toLocaleString('en-US')} and ${qtySchedule.max.toLocaleString('en-US')}.`
          );
          return;
        }
      } else if (draft.quantity.trim() !== '') {
        const normalizedCustomQty = draft.quantity.replace(/,/g, '').trim();
        const qtyNum = Number(normalizedCustomQty);
        if (!Number.isInteger(qtyNum) || qtyNum < 0 || qtyNum > 999999) {
          setActiveItemKey(draft.key);
          setFormError(`${itemLabel}Quantity must be a whole number between 0 and 999,999.`);
          return;
        }
      }

      const parsedItemCost = parseFloat(draft.costInput);
      if (draft.costInput.trim() !== '' && (!Number.isFinite(parsedItemCost) || parsedItemCost < 0)) {
        setActiveItemKey(draft.key);
        setFormError(`${itemLabel}Print Cost must be $0.00 or greater.`);
        return;
      }

      const parsedCustomerPrice = parseFloat(draft.customerPriceInput);
      if (
        draft.customerPriceInput.trim() !== '' &&
        (!Number.isFinite(parsedCustomerPrice) || parsedCustomerPrice < 0)
      ) {
        setActiveItemKey(draft.key);
        setFormError(`${itemLabel}Customer Price must be $0.00 or greater.`);
        return;
      }
    }

    const resolvedLineItems: OrderLineItem[] = orderItems.map((draft, idx) => {
      const product =
        draft.catalogId && draft.catalogId !== CUSTOM_ITEM_ID
          ? catalogById.get(draft.catalogId) ?? null
          : null;
      const parsedItemCost = parseFloat(draft.costInput);
      const safeItemCost =
        Number.isFinite(parsedItemCost) && parsedItemCost > 0
          ? Math.round(parsedItemCost * 100) / 100
          : 0;
      const parsedCustomerPrice = parseFloat(draft.customerPriceInput);
      const safeCustomerPrice =
        Number.isFinite(parsedCustomerPrice) && parsedCustomerPrice > 0
          ? Math.round(parsedCustomerPrice * 100) / 100
          : 0;
      const normalizedCustomQty = draft.quantity.replace(/,/g, '').trim();
      const parsedCustomQty = Number(normalizedCustomQty);
      const qtyNum = product
        ? Number(draft.quantity) || 1
        : normalizedCustomQty !== '' && Number.isFinite(parsedCustomQty)
          ? Math.round(parsedCustomQty)
          : 1;
      const customName = draft.itemName.trim();

      return {
        itemName: customName,
        productName: product
          ? getCatalogDisplayName(product)
          : customName || (orderItems.length > 1 ? `Item ${idx + 1}` : projectName.trim()),
        printProcess: draft.printProcess.trim(),
        size: draft.size.trim(),
        paperMedia: draft.paperMedia.trim(),
        trim: draft.trim.trim(),
        flap: draft.flap.trim(),
        quantity: qtyNum,
        printCost: safeItemCost,
        customerPrice: safeCustomerPrice,
      };
    });

    const resolvedJobName =
      resolvedLineItems.length === 1
        ? resolvedLineItems[0].itemName || resolvedLineItems[0].productName
        : resolvedLineItems.map((item) => item.itemName || item.productName).join(', ');

    const itemSpecLines: string[] = [];
    resolvedLineItems.forEach((line, idx) => {
      const parts: string[] = [];
      const isCatalogProduct = Boolean(
        orderItems[idx].catalogId && orderItems[idx].catalogId !== CUSTOM_ITEM_ID
      );
      if (
        (isCatalogProduct || orderItems[idx].quantity.trim() !== '') &&
        line.quantity > 0
      ) {
        parts.push(`Qty ${line.quantity.toLocaleString('en-US')}`);
      }
      if (line.printProcess) parts.push(line.printProcess);
      if (line.size) parts.push(line.size);
      if (line.paperMedia) parts.push(line.paperMedia);
      if (line.trim) parts.push(line.trim);
      if (line.flap) parts.push(`${line.flap} Flap`);

      if (parts.length > 0) {
        const itemHeading =
          line.itemName && line.itemName !== line.productName
            ? `${line.itemName} (${line.productName})`
            : line.itemName || `Item ${idx + 1} (${line.productName})`;
        const prefix =
          resolvedLineItems.length > 1
            ? itemHeading
            : line.itemName
              ? `${itemHeading} Specs`
              : 'Specs';
        itemSpecLines.push(`${prefix}: ${parts.join(' · ')}`);
      }
    });

    const trimmedUserNotes = orderNotes.trim();
    const combinedNotes = [...itemSpecLines, trimmedUserNotes].filter(Boolean).join(' | ');

    setFormError(null);
    setIsSubmitting(true);
    try {
      await onSubmitOrder({
        customerMode,
        existingCustomerId: selectedSavedCustomer ? selectedSavedCustomer.id : null,
        newCustomer,
        projectName: projectName.trim(),
        deadline: deadline.trim(),
        jobName: resolvedJobName,
        items: resolvedLineItems,
        status: 'ordered',
        notes: combinedNotes,
        shippingConfig,
        taxConfig,
        priceResult,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save order.');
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
        aria-labelledby="new-order-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="new-order-modal-title" className="font-display text-lg font-bold text-slate-900">
              New Order
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Complete customer information, order details, and shipping and tax before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close new order modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-5 space-y-6">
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
                  Sign in with Google to save new customers and orders to your account.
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

            <div className="border-b border-slate-200 pb-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  1. Customer Information
                </h3>

                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    disabled={customers.length === 0}
                    onClick={() => setCustomerMode('existing')}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-45 cursor-pointer ${
                      customerMode === 'existing'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Saved Customer ({customers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerMode('new')}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      customerMode === 'new'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    New Customer
                  </button>
                </div>
              </div>

              {customerMode === 'existing' ? (
                <div className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor="modal-existing-customer"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Select Saved Customer
                    </label>
                    <select
                      id="modal-existing-customer"
                      value={selectedExistingId}
                      onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                    >
                      {customers.map((c) => {
                        const name = [c.firstName, c.lastName].filter(Boolean).join(' ');
                        const labelParts = [
                          name,
                          c.company ? `(${c.company})` : null,
                          c.city || c.state ? `· ${[c.city, c.state].filter(Boolean).join(', ')}` : null,
                        ].filter(Boolean);
                        return (
                          <option key={c.id} value={c.id}>
                            {labelParts.join(' ')}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {selectedSavedCustomer && (
                    <div className="text-xs text-slate-600">
                      {selectedSavedCustomer.email || 'No email'}
                      {selectedSavedCustomer.phone ? ` · ${selectedSavedCustomer.phone}` : ''}
                      {selectedSavedCustomer.addressLine1
                        ? ` · ${selectedSavedCustomer.addressLine1}`
                        : ''}
                      {selectedSavedCustomer.city || selectedSavedCustomer.state
                        ? `, ${[selectedSavedCustomer.city, selectedSavedCustomer.state]
                            .filter(Boolean)
                            .join(', ')}`
                        : ''}
                      {` · ${selectedSavedCustomer.country}`}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="modal-cust-first" className="block text-xs font-medium text-slate-700">
                      First Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="modal-cust-first"
                      type="text"
                      value={newCustomer.firstName}
                      onChange={(e) => handleNewCustomerField('firstName', e.target.value)}
                      placeholder="Alex"
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="modal-cust-last" className="block text-xs font-medium text-slate-700">
                      Last Name
                    </label>
                    <input
                      id="modal-cust-last"
                      type="text"
                      value={newCustomer.lastName}
                      onChange={(e) => handleNewCustomerField('lastName', e.target.value)}
                      placeholder="Morgan"
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="modal-cust-company" className="block text-xs font-medium text-slate-700">
                      Company (Optional)
                    </label>
                    <input
                      id="modal-cust-company"
                      type="text"
                      value={newCustomer.company}
                      onChange={(e) => handleNewCustomerField('company', e.target.value)}
                      placeholder="Northstar Events"
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="modal-cust-email" className="block text-xs font-medium text-slate-700">
                      Email
                    </label>
                    <input
                      id="modal-cust-email"
                      type="email"
                      value={newCustomer.email}
                      onChange={(e) => handleNewCustomerField('email', e.target.value)}
                      placeholder="alex@example.com"
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="modal-cust-phone" className="block text-xs font-medium text-slate-700">
                      Phone
                    </label>
                    <input
                      id="modal-cust-phone"
                      type="tel"
                      value={newCustomer.phone}
                      onChange={(e) => handleNewCustomerField('phone', e.target.value)}
                      placeholder="(555) 234-5678"
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:font-sans focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="modal-cust-country" className="block text-xs font-medium text-slate-700">
                      Country
                    </label>
                    <select
                      id="modal-cust-country"
                      value={newCustomer.country}
                      onChange={(e) =>
                        handleNewCustomerField('country', e.target.value as 'United States' | 'Canada')
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                    >
                      <option value="United States">United States</option>
                      <option value="Canada">Canada</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="modal-cust-addr1" className="block text-xs font-medium text-slate-700">
                      Street Address
                    </label>
                    <input
                      id="modal-cust-addr1"
                      type="text"
                      value={newCustomer.addressLine1}
                      onChange={(e) => handleNewCustomerField('addressLine1', e.target.value)}
                      placeholder="420 Market St"
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-1">
                      <label htmlFor="modal-cust-city" className="block text-xs font-medium text-slate-700">
                        City
                      </label>
                      <input
                        id="modal-cust-city"
                        type="text"
                        value={newCustomer.city}
                        onChange={(e) => handleNewCustomerField('city', e.target.value)}
                        placeholder="Portland"
                        className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="modal-cust-state" className="block text-xs font-medium text-slate-700">
                        State
                      </label>
                      <input
                        id="modal-cust-state"
                        type="text"
                        value={newCustomer.state}
                        onChange={(e) => handleNewCustomerField('state', e.target.value)}
                        placeholder="OR"
                        className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="modal-cust-zip" className="block text-xs font-medium text-slate-700">
                        ZIP
                      </label>
                      <input
                        id="modal-cust-zip"
                        type="text"
                        value={newCustomer.postalCode}
                        onChange={(e) => handleNewCustomerField('postalCode', e.target.value)}
                        placeholder="97204"
                        className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900 placeholder:font-sans focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="border-b border-slate-200 pb-6">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                2. Order Details
              </h3>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-8">
                  <label htmlFor="modal-project-name" className="block text-xs font-medium text-slate-700">
                    Project Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="modal-project-name"
                    type="text"
                    required
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g. Morgan Wedding Invitation Suite"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div className="min-w-0 sm:col-span-4">
                  <label htmlFor="modal-project-deadline" className="block text-xs font-medium text-slate-700">
                    Deadline
                  </label>
                  <input
                    id="modal-project-deadline"
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="mt-1 block h-9 w-full min-w-0 max-w-full appearance-none rounded-lg border border-slate-300 bg-white px-3 text-left font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div className="min-w-0 space-y-3 sm:col-span-12">
                  {orderItems.map((draft, idx) => {
                    const isCustomItem = draft.catalogId === CUSTOM_ITEM_ID;
                    const catalogProduct =
                      draft.catalogId && !isCustomItem
                        ? catalogById.get(draft.catalogId) ?? null
                        : null;
                    const catalogOptions = catalogProduct
                      ? {
                          printProcesses: splitCatalogOptionList(catalogProduct.printProcess),
                          sizes: splitCatalogOptionList(catalogProduct.size),
                          paperMedias: splitCatalogOptionList(catalogProduct.paperMedia),
                          trims: splitCatalogOptionList(catalogProduct.trim),
                          flaps: splitCatalogOptionList(catalogProduct.flap),
                          quantitySchedule: parseCatalogQuantitySchedule(catalogProduct),
                        }
                      : null;

                    const parsedItemCost = parseFloat(draft.costInput);
                    const catalogSuggestedCost = catalogProduct
                      ? computeCatalogCost(catalogProduct, draft.paperMedia, draft.quantity)
                      : null;
                    const isUsingCatalogCost =
                      catalogSuggestedCost !== null &&
                      !draft.isCostOverridden &&
                      Math.abs(
                        (Number.isFinite(parsedItemCost) ? parsedItemCost : 0) -
                          catalogSuggestedCost
                      ) < 0.005;
                    const showResetToCatalogCost =
                      catalogSuggestedCost !== null &&
                      (!Number.isFinite(parsedItemCost) ||
                        Math.abs(parsedItemCost - catalogSuggestedCost) >= 0.005);

                    const safeParsedItemCost =
                      Number.isFinite(parsedItemCost) && parsedItemCost > 0 ? parsedItemCost : 0;
                    const parsedCustomerPrice = parseFloat(draft.customerPriceInput);
                    const suggestedCustomerPrice =
                      safeParsedItemCost > 0 ? computeMarkedUpPrice(safeParsedItemCost) : 0;
                    const itemMarkupPct =
                      safeParsedItemCost > 0 && Number.isFinite(parsedCustomerPrice)
                        ? ((parsedCustomerPrice - safeParsedItemCost) / safeParsedItemCost) * 100
                        : 0;
                    const isUsingAutoCustomerPrice =
                      safeParsedItemCost > 0 &&
                      !draft.isCustomerPriceOverridden &&
                      Number.isFinite(parsedCustomerPrice) &&
                      Math.abs(parsedCustomerPrice - suggestedCustomerPrice) < 0.005;
                    const showResetToMarkupPrice =
                      safeParsedItemCost > 0 &&
                      (!Number.isFinite(parsedCustomerPrice) ||
                        Math.abs(parsedCustomerPrice - suggestedCustomerPrice) >= 0.005);

                    const itemNameInputId = `modal-item-name-${draft.key}`;
                    const productSelectId = `modal-catalog-preset-${draft.key}`;
                    const processSelectId = `modal-catalog-process-${draft.key}`;
                    const sizeSelectId = `modal-catalog-size-${draft.key}`;
                    const paperSelectId = `modal-catalog-paper-${draft.key}`;
                    const trimSelectId = `modal-catalog-trim-${draft.key}`;
                    const flapSelectId = `modal-catalog-flap-${draft.key}`;
                    const qtyInputId = `modal-catalog-quantity-${draft.key}`;
                    const costFieldId = `modal-print-cost-${draft.key}`;
                    const customerPriceFieldId = `modal-customer-price-${draft.key}`;

                    const isMultiItem = orderItems.length > 1;
                    const isExpanded = !isMultiItem || activeItemKey === draft.key;
                    const customItemName = draft.itemName.trim();
                    const catalogProductName = catalogProduct
                      ? getCatalogDisplayName(catalogProduct)
                      : '';
                    const displayItemTitle = customItemName || `Item ${idx + 1}`;
                    const displayCollapsedName =
                      customItemName ||
                      catalogProductName ||
                      (isCustomItem ? 'Custom Item' : `Item ${idx + 1}`);
                    const parsedQty = Number(draft.quantity.replace(/,/g, '').trim());
                    const displayQty =
                      draft.quantity.trim() !== '' &&
                      Number.isFinite(parsedQty) &&
                      parsedQty >= 0
                        ? Math.round(parsedQty)
                        : 1;
                    const displayPrice =
                      Number.isFinite(parsedCustomerPrice) && parsedCustomerPrice >= 0
                        ? parsedCustomerPrice
                        : 0;

                    if (!isExpanded) {
                      return (
                        <div
                          key={draft.key}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/75 px-4 py-2.5 transition-colors hover:border-slate-300 hover:bg-slate-100/70"
                        >
                          <button
                            type="button"
                            onClick={() => setActiveItemKey(draft.key)}
                            aria-expanded={false}
                            className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left cursor-pointer"
                          >
                            <span className="truncate text-xs font-semibold text-slate-900">
                              {displayCollapsedName}
                              {customItemName &&
                                catalogProductName &&
                                customItemName !== catalogProductName && (
                                  <span className="ml-1.5 font-normal text-slate-500">
                                    ({catalogProductName})
                                  </span>
                                )}
                            </span>
                            <span className="flex shrink-0 items-center gap-4 font-mono text-xs tabular-nums">
                              <span className="text-slate-600">
                                Qty {displayQty.toLocaleString('en-US')}
                              </span>
                              <span className="font-semibold text-slate-900">
                                {formatCurrency(displayPrice)}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveOrderItem(draft.key)}
                            aria-label={`Remove ${displayCollapsedName}`}
                            className="inline-flex shrink-0 items-center rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    }

                    const printCostBlock = (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor={costFieldId}
                              className="block text-xs font-medium text-slate-700"
                            >
                              Print Cost ($)
                            </label>
                            {isUsingCatalogCost && (
                              <span className="text-[11px] font-medium text-slate-500">
                                Loaded from Catalog
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <input
                              ref={(el) => {
                                costInputRefs.current[draft.key] = el;
                              }}
                              id={costFieldId}
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              readOnly={!draft.isCostEditing}
                              tabIndex={draft.isCostEditing ? undefined : -1}
                              onWheel={(e) => e.currentTarget.blur()}
                              value={draft.costInput}
                              onChange={(e) => {
                                if (!draft.isCostEditing) return;
                                const nextVal = e.target.value;
                                updateDraftItem(draft.key, (prev) => {
                                  const nextCostNum = parseFloat(nextVal);
                                  let nextCustomerPrice = prev.customerPriceInput;
                                  if (!prev.isCustomerPriceOverridden) {
                                    if (nextVal.trim() === '') {
                                      nextCustomerPrice = '';
                                    } else if (Number.isFinite(nextCostNum) && nextCostNum > 0) {
                                      nextCustomerPrice = computeMarkedUpPrice(nextCostNum).toFixed(2);
                                    } else {
                                      nextCustomerPrice = '0.00';
                                    }
                                  }
                                  return {
                                    ...prev,
                                    isCostOverridden: true,
                                    costInput: nextVal,
                                    customerPriceInput: nextCustomerPrice,
                                  };
                                });
                              }}
                              className={`h-9 min-w-0 flex-1 rounded-lg border px-2.5 font-mono text-xs tabular-nums placeholder:text-slate-400 focus:outline-none ${
                                draft.isCostEditing
                                  ? 'border-blue-600 bg-white text-slate-900 ring-1 ring-blue-600/20'
                                  : 'border-slate-200 bg-slate-100/90 text-slate-700 cursor-default'
                              }`}
                            />
                            {draft.isCostEditing ? (
                              <button
                                type="button"
                                onClick={() => {
                                  updateDraftItem(draft.key, (prev) => {
                                    let formatted = prev.costInput;
                                    if (prev.costInput.trim() !== '') {
                                      const num = parseFloat(prev.costInput);
                                      if (Number.isFinite(num) && num >= 0) {
                                        formatted = num.toFixed(2);
                                      }
                                    }
                                    return {
                                      ...prev,
                                      costInput: formatted,
                                      isCostEditing: false,
                                    };
                                  });
                                }}
                                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Done</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  updateDraftItem(draft.key, (prev) => ({
                                    ...prev,
                                    isCostEditing: true,
                                  }));
                                  window.requestAnimationFrame(() => {
                                    const el = costInputRefs.current[draft.key];
                                    el?.focus();
                                    el?.select();
                                  });
                                }}
                                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-700 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            )}
                          </div>
                          {(showResetToCatalogCost ||
                            (draft.isCostEditing && catalogSuggestedCost !== null)) &&
                            catalogSuggestedCost !== null && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateDraftItem(draft.key, (prev) => ({
                                    ...prev,
                                    isCostOverridden: false,
                                    isCostEditing: false,
                                    costInput: catalogSuggestedCost.toFixed(2),
                                    customerPriceInput: prev.isCustomerPriceOverridden
                                      ? prev.customerPriceInput
                                      : computeMarkedUpPrice(catalogSuggestedCost).toFixed(2),
                                  }));
                                }}
                                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2 cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>
                                  Reset to Catalog ({formatCurrency(catalogSuggestedCost)})
                                </span>
                              </button>
                            )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor={customerPriceFieldId}
                              className="block text-xs font-medium text-slate-700"
                            >
                              Customer Price ($)
                            </label>
                            {isUsingAutoCustomerPrice && (
                              <span className="text-[11px] font-medium text-slate-500">
                                After {formatPercent(itemMarkupPct)} markup
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <input
                              ref={(el) => {
                                customerPriceInputRefs.current[draft.key] = el;
                              }}
                              id={customerPriceFieldId}
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              readOnly={!draft.isCustomerPriceEditing}
                              tabIndex={draft.isCustomerPriceEditing ? undefined : -1}
                              onWheel={(e) => e.currentTarget.blur()}
                              value={draft.customerPriceInput}
                              onChange={(e) => {
                                if (!draft.isCustomerPriceEditing) return;
                                const nextVal = e.target.value;
                                updateDraftItem(draft.key, (prev) => ({
                                  ...prev,
                                  isCustomerPriceOverridden: true,
                                  customerPriceInput: nextVal,
                                }));
                              }}
                              className={`h-9 min-w-0 flex-1 rounded-lg border px-2.5 font-mono text-xs tabular-nums placeholder:text-slate-400 focus:outline-none ${
                                draft.isCustomerPriceEditing
                                  ? 'border-blue-600 bg-white text-slate-900 ring-1 ring-blue-600/20'
                                  : 'border-slate-200 bg-slate-100/90 text-slate-900 font-semibold cursor-default'
                              }`}
                            />
                            {draft.isCustomerPriceEditing ? (
                              <button
                                type="button"
                                onClick={() => {
                                  updateDraftItem(draft.key, (prev) => {
                                    let formatted = prev.customerPriceInput;
                                    if (prev.customerPriceInput.trim() !== '') {
                                      const num = parseFloat(prev.customerPriceInput);
                                      if (Number.isFinite(num) && num >= 0) {
                                        formatted = num.toFixed(2);
                                      }
                                    }
                                    return {
                                      ...prev,
                                      customerPriceInput: formatted,
                                      isCustomerPriceEditing: false,
                                    };
                                  });
                                }}
                                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Done</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  updateDraftItem(draft.key, (prev) => ({
                                    ...prev,
                                    isCustomerPriceEditing: true,
                                  }));
                                  window.requestAnimationFrame(() => {
                                    const el = customerPriceInputRefs.current[draft.key];
                                    el?.focus();
                                    el?.select();
                                  });
                                }}
                                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-700 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            )}
                          </div>
                          {(showResetToMarkupPrice ||
                            (draft.isCustomerPriceEditing && suggestedCustomerPrice > 0)) &&
                            suggestedCustomerPrice > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateDraftItem(draft.key, (prev) => ({
                                    ...prev,
                                    isCustomerPriceOverridden: false,
                                    isCustomerPriceEditing: false,
                                    customerPriceInput: suggestedCustomerPrice.toFixed(2),
                                  }));
                                }}
                                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2 cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>
                                  Reset to Markup ({formatCurrency(suggestedCustomerPrice)})
                                </span>
                              </button>
                            )}
                        </div>
                      </div>
                    );

                    return (
                      <div
                        key={draft.key}
                        className={
                          isMultiItem
                            ? 'rounded-xl border border-slate-200 bg-white p-4 space-y-3'
                            : 'space-y-3'
                        }
                      >
                        {isMultiItem && (
                          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                            <span className="text-xs font-semibold text-slate-800">
                              {displayItemTitle}
                              {isCustomItem
                                ? ' · Custom Item'
                                : catalogProductName && customItemName !== catalogProductName
                                  ? ` · ${catalogProductName}`
                                  : ''}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setActiveItemKey('')}
                                aria-expanded={true}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              >
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Collapse</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveOrderItem(draft.key)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="min-w-0">
                          <label
                            htmlFor={productSelectId}
                            className="block text-xs font-medium text-slate-700"
                          >
                            Product
                          </label>
                          <select
                            id={productSelectId}
                            value={draft.catalogId}
                            onChange={(e) =>
                              handleSelectCatalogProduct(draft.key, e.target.value)
                            }
                            className={`mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-blue-700 focus:outline-none cursor-pointer ${
                              draft.catalogId ? 'text-slate-900' : 'text-slate-500'
                            }`}
                          >
                            <option value="">Select Product</option>
                            <option value={CUSTOM_ITEM_ID} className="text-slate-900">
                              Custom item...
                            </option>
                            {catalogItems.map((item) => (
                              <option key={item.id} value={item.id} className="text-slate-900">
                                {getCatalogDisplayName(item)} ({formatCurrency(item.cost)})
                              </option>
                            ))}
                          </select>
                        </div>

                        {catalogProduct && catalogOptions ? (
                          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/75 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-800">
                                {getCatalogDisplayName(catalogProduct)} Options
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Loaded from Catalog
                              </span>
                            </div>

                            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                              <div className="min-w-0 sm:col-span-12">
                                <label
                                  htmlFor={itemNameInputId}
                                  className="block text-xs font-medium text-slate-700"
                                >
                                  Item Name
                                </label>
                                <input
                                  id={itemNameInputId}
                                  type="text"
                                  maxLength={160}
                                  value={draft.itemName}
                                  onChange={(e) =>
                                    updateDraftItem(draft.key, (prev) => ({
                                      ...prev,
                                      itemName: e.target.value,
                                    }))
                                  }
                                  placeholder={`Item ${idx + 1}`}
                                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                                />
                              </div>
                              {catalogOptions.printProcesses.length > 0 && (
                                <div className="min-w-0 sm:col-span-4">
                                  <label
                                    htmlFor={processSelectId}
                                    className="block text-xs font-medium text-slate-700"
                                  >
                                    Print Process
                                  </label>
                                  <select
                                    id={processSelectId}
                                    value={draft.printProcess}
                                    onChange={(e) =>
                                      updateDraftItem(draft.key, (prev) => ({
                                        ...prev,
                                        printProcess: e.target.value,
                                      }))
                                    }
                                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                                  >
                                    {catalogOptions.printProcesses.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              {catalogOptions.sizes.length > 0 && (
                                <div className="min-w-0 sm:col-span-4">
                                  <label
                                    htmlFor={sizeSelectId}
                                    className="block text-xs font-medium text-slate-700"
                                  >
                                    Size
                                  </label>
                                  <select
                                    id={sizeSelectId}
                                    value={draft.size}
                                    onChange={(e) =>
                                      updateDraftItem(draft.key, (prev) => ({
                                        ...prev,
                                        size: e.target.value,
                                      }))
                                    }
                                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                                  >
                                    {catalogOptions.sizes.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              {catalogOptions.paperMedias.length > 0 && (
                                <div className="min-w-0 sm:col-span-4">
                                  <label
                                    htmlFor={paperSelectId}
                                    className="block text-xs font-medium text-slate-700"
                                  >
                                    Paper/Media
                                  </label>
                                  <select
                                    id={paperSelectId}
                                    value={draft.paperMedia}
                                    onChange={(e) =>
                                      handleChangeCatalogPaper(draft.key, e.target.value)
                                    }
                                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                                  >
                                    {catalogOptions.paperMedias.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              {catalogOptions.trims.length > 0 && (
                                <div className="min-w-0 sm:col-span-4">
                                  <label
                                    htmlFor={trimSelectId}
                                    className="block text-xs font-medium text-slate-700"
                                  >
                                    Trim
                                  </label>
                                  <div className="mt-1 flex items-center gap-2">
                                    {TRIM_IMAGE_BY_LABEL[draft.trim] && (
                                      <img
                                        src={TRIM_IMAGE_BY_LABEL[draft.trim]}
                                        alt=""
                                        className="h-8 w-6 shrink-0 object-contain mix-blend-multiply"
                                      />
                                    )}
                                    <select
                                      id={trimSelectId}
                                      value={draft.trim}
                                      onChange={(e) =>
                                        updateDraftItem(draft.key, (prev) => ({
                                          ...prev,
                                          trim: e.target.value,
                                        }))
                                      }
                                      className="h-9 w-full min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                                    >
                                      {catalogOptions.trims.map((opt) => (
                                        <option key={opt} value={opt}>
                                          {opt}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                              )}

                              {catalogOptions.flaps.length > 0 && (
                                <div className="min-w-0 sm:col-span-4">
                                  <label
                                    htmlFor={flapSelectId}
                                    className="block text-xs font-medium text-slate-700"
                                  >
                                    Flap
                                  </label>
                                  <select
                                    id={flapSelectId}
                                    value={draft.flap}
                                    onChange={(e) =>
                                      updateDraftItem(draft.key, (prev) => ({
                                        ...prev,
                                        flap: e.target.value,
                                      }))
                                    }
                                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                                  >
                                    {catalogOptions.flaps.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              <div className="min-w-0 sm:col-span-4">
                                <label
                                  htmlFor={qtyInputId}
                                  className="block text-xs font-medium text-slate-700"
                                >
                                  Quantity
                                </label>
                                {catalogOptions.quantitySchedule.discreteValues ? (
                                  <select
                                    id={qtyInputId}
                                    value={draft.quantity}
                                    onChange={(e) =>
                                      handleChangeCatalogQuantity(draft.key, e.target.value)
                                    }
                                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none cursor-pointer"
                                  >
                                    {catalogOptions.quantitySchedule.discreteValues.map((qty) => (
                                      <option key={qty} value={String(qty)}>
                                        {qty.toLocaleString('en-US')}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <div className="mt-1">
                                    <input
                                      id={qtyInputId}
                                      type="number"
                                      min={catalogOptions.quantitySchedule.min}
                                      max={catalogOptions.quantitySchedule.max}
                                      step={catalogOptions.quantitySchedule.increment}
                                      value={draft.quantity}
                                      onChange={(e) =>
                                        handleChangeCatalogQuantity(draft.key, e.target.value)
                                      }
                                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
                                    />
                                    <p className="mt-1 text-[11px] text-slate-500">
                                      Catalog range: {catalogOptions.quantitySchedule.displayLabel}
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>

                            {parsePaperMediaUnitCost(draft.paperMedia) > 0 && (
                              <p className="mt-2.5 text-[11px] text-slate-600">
                                Paper add-on applied: Base {formatCurrency(catalogProduct.cost)} +{' '}
                                {formatCurrency(parsePaperMediaUnitCost(draft.paperMedia))}/ea ×{' '}
                                {(Number(draft.quantity) || 1).toLocaleString('en-US')} ={' '}
                                <span className="font-mono font-medium text-slate-900">
                                  {formatCurrency(
                                    computeCatalogCost(
                                      catalogProduct,
                                      draft.paperMedia,
                                      draft.quantity
                                    )
                                  )}
                                </span>
                              </p>
                            )}

                            <div className="mt-3 border-t border-slate-200/80 pt-3">
                              {printCostBlock}
                            </div>
                          </div>
                        ) : isCustomItem ? (
                          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/75 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-800">
                                Custom Item Options
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Custom specifications
                              </span>
                            </div>

                            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                              <div className="min-w-0 sm:col-span-12">
                                <label
                                  htmlFor={itemNameInputId}
                                  className="block text-xs font-medium text-slate-700"
                                >
                                  Item Name
                                </label>
                                <input
                                  id={itemNameInputId}
                                  type="text"
                                  maxLength={160}
                                  value={draft.itemName}
                                  onChange={(e) =>
                                    updateDraftItem(draft.key, (prev) => ({
                                      ...prev,
                                      itemName: e.target.value,
                                    }))
                                  }
                                  placeholder={`Item ${idx + 1}`}
                                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                                />
                              </div>

                              <div className="min-w-0 sm:col-span-4">
                                <label
                                  htmlFor={processSelectId}
                                  className="block text-xs font-medium text-slate-700"
                                >
                                  Print Process
                                </label>
                                <input
                                  id={processSelectId}
                                  type="text"
                                  maxLength={120}
                                  value={draft.printProcess}
                                  onChange={(e) =>
                                    updateDraftItem(draft.key, (prev) => ({
                                      ...prev,
                                      printProcess: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. Digital, Foil"
                                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                                />
                              </div>

                              <div className="min-w-0 sm:col-span-4">
                                <label
                                  htmlFor={sizeSelectId}
                                  className="block text-xs font-medium text-slate-700"
                                >
                                  Size
                                </label>
                                <input
                                  id={sizeSelectId}
                                  type="text"
                                  maxLength={120}
                                  value={draft.size}
                                  onChange={(e) =>
                                    updateDraftItem(draft.key, (prev) => ({
                                      ...prev,
                                      size: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. 5 x 7 (A7)"
                                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                                />
                              </div>

                              <div className="min-w-0 sm:col-span-4">
                                <label
                                  htmlFor={paperSelectId}
                                  className="block text-xs font-medium text-slate-700"
                                >
                                  Paper/Media
                                </label>
                                <input
                                  id={paperSelectId}
                                  type="text"
                                  maxLength={160}
                                  value={draft.paperMedia}
                                  onChange={(e) =>
                                    updateDraftItem(draft.key, (prev) => ({
                                      ...prev,
                                      paperMedia: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. 120 lb Eggshell Cover"
                                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                                />
                              </div>

                              <div className="min-w-0 sm:col-span-4">
                                <label
                                  htmlFor={trimSelectId}
                                  className="block text-xs font-medium text-slate-700"
                                >
                                  Trim
                                </label>
                                <input
                                  id={trimSelectId}
                                  type="text"
                                  maxLength={80}
                                  value={draft.trim}
                                  onChange={(e) =>
                                    updateDraftItem(draft.key, (prev) => ({
                                      ...prev,
                                      trim: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. Square Corners"
                                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                                />
                              </div>

                              <div className="min-w-0 sm:col-span-4">
                                <label
                                  htmlFor={flapSelectId}
                                  className="block text-xs font-medium text-slate-700"
                                >
                                  Flap
                                </label>
                                <input
                                  id={flapSelectId}
                                  type="text"
                                  maxLength={80}
                                  value={draft.flap}
                                  onChange={(e) =>
                                    updateDraftItem(draft.key, (prev) => ({
                                      ...prev,
                                      flap: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. Euro, Square"
                                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                                />
                              </div>

                              <div className="min-w-0 sm:col-span-4">
                                <label
                                  htmlFor={qtyInputId}
                                  className="block text-xs font-medium text-slate-700"
                                >
                                  Quantity
                                </label>
                                <input
                                  id={qtyInputId}
                                  type="text"
                                  maxLength={10}
                                  value={draft.quantity}
                                  onChange={(e) =>
                                    updateDraftItem(draft.key, (prev) => ({
                                      ...prev,
                                      quantity: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. 100"
                                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 tabular-nums placeholder:font-sans placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="mt-3 border-t border-slate-200/80 pt-3">
                              {printCostBlock}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      disabled={orderItems.length >= MAX_ORDER_ITEMS}
                      onClick={handleAddOrderItem}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3.5 text-xs font-semibold text-blue-700 transition-colors hover:border-blue-400 hover:bg-blue-50/60 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Item</span>
                    </button>

                    {orderItems.length > 1 && (
                      <div className="text-xs text-slate-600">
                        {orderItems.length} items · Print Cost:{' '}
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(totalPrintCost)}
                        </span>
                        {' · '}Customer Price:{' '}
                        <span className="font-mono font-semibold text-blue-700 tabular-nums">
                          {formatCurrency(totalItemsCustomerPrice)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="sm:col-span-12">
                  <label htmlFor="modal-order-notes" className="block text-xs font-medium text-slate-700">
                    Production Notes (Optional)
                  </label>
                  <textarea
                    id="modal-order-notes"
                    rows={2}
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Paper stock, finishing instructions, packaging preferences..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                3. Shipping and Tax
              </h3>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <label htmlFor="modal-shipping-mode" className="block text-xs font-medium text-slate-700">
                    Shipping Handling
                  </label>
                  <select
                    id="modal-shipping-mode"
                    value={shippingConfig.handlingMode}
                    onChange={(e) =>
                      setShippingConfig((prev) => ({
                        ...prev,
                        handlingMode: e.target.value as ShippingHandlingMode,
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none cursor-pointer"
                  >
                    <option value="passthrough">Pass-Through</option>
                    <option value="markup_included">Bake Into Cost</option>
                    <option value="none">Exclude Shipping</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor="modal-shipping-region" className="block text-xs font-medium text-slate-700">
                    Destination Region
                  </label>
                  <select
                    id="modal-shipping-region"
                    disabled={shippingConfig.handlingMode === 'none'}
                    value={shippingConfig.region}
                    onChange={(e) => {
                      const nextRegion = e.target.value as ShippingRegion;
                      setShippingConfig((prev) => ({
                        ...prev,
                        region: nextRegion,
                        serviceLevel: normalizeServiceForRegion(nextRegion, prev.serviceLevel),
                      }));
                    }}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 disabled:opacity-50 focus:border-blue-700 focus:outline-none cursor-pointer"
                  >
                    {SHIPPING_REGION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor="modal-shipping-service" className="block text-xs font-medium text-slate-700">
                    Shipping Service
                  </label>
                  <select
                    id="modal-shipping-service"
                    disabled={shippingConfig.handlingMode === 'none'}
                    value={shippingConfig.serviceLevel}
                    onChange={(e) =>
                      setShippingConfig((prev) => ({
                        ...prev,
                        serviceLevel: e.target.value as ShippingServiceLevel,
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 disabled:opacity-50 focus:border-blue-700 focus:outline-none cursor-pointer"
                  >
                    {availableServices.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor="modal-rush-option" className="block text-xs font-medium text-slate-700">
                    Rush Production
                  </label>
                  <select
                    id="modal-rush-option"
                    disabled={shippingConfig.handlingMode === 'none'}
                    value={shippingConfig.rushOption}
                    onChange={(e) =>
                      setShippingConfig((prev) => ({
                        ...prev,
                        rushOption: e.target.value as RushProductionOption,
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 disabled:opacity-50 focus:border-blue-700 focus:outline-none cursor-pointer"
                  >
                    {RUSH_PRODUCTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-12 flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={taxConfig.enabled}
                      onChange={(e) =>
                        setTaxConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                    />
                    <span>Apply Sales Tax</span>
                  </label>

                  {taxConfig.enabled && (
                    <>
                      <div className="inline-flex items-center gap-1.5">
                        <label htmlFor="modal-tax-rate" className="text-xs text-slate-600">
                          Rate (%):
                        </label>
                        <input
                          id="modal-tax-rate"
                          type="number"
                          min="0"
                          max="25"
                          step="0.01"
                          value={taxConfig.ratePct}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (Number.isFinite(val) && val >= 0) {
                              setTaxConfig((prev) => ({ ...prev, ratePct: val }));
                            }
                          }}
                          className="h-8 w-20 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
                        />
                      </div>

                      {suggestedTax && (
                        <button
                          type="button"
                          onClick={() =>
                            setTaxConfig((prev) => ({ ...prev, ratePct: suggestedTax.rate }))
                          }
                          className="text-xs font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2 cursor-pointer"
                        >
                          Use {suggestedTax.label} ({suggestedTax.rate}%)
                        </button>
                      )}

                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={taxConfig.taxShipping}
                          onChange={(e) =>
                            setTaxConfig((prev) => ({ ...prev, taxShipping: e.target.checked }))
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                        />
                        <span>Tax shipping</span>
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-lg bg-slate-50 px-4 py-3.5 sm:grid-cols-5">
              <div>
                <div className="text-[11px] font-medium text-slate-500">Dynamic Markup</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-blue-700 tabular-nums">
                  {formatPercent(priceResult.effectiveMarkupPct)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Shipping + Rush</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(priceResult.shippingCost + priceResult.rushFee)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Pre-Tax Subtotal</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(priceResult.sellingPrice)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">
                  {taxConfig.enabled ? 'Total w/ Tax' : 'Customer Total'}
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {formatCurrency(
                    taxConfig.enabled ? priceResult.customerTotal : priceResult.sellingPrice
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Net Profit</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                    priceResult.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {formatCurrency(priceResult.netProfit)}
                </div>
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
              {isSubmitting ? 'Creating Order...' : 'Create Order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
