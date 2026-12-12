import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { CustomerInfo } from '../components/CustomerInfoSection';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { PriceCalculationResult, TaxConfig } from '../utils/pricing';
import { ShippingConfig } from '../utils/shipping';

export type OrderStatus =
  | 'quote'
  | 'ordered'
  | 'in_production'
  | 'shipped'
  | 'completed'
  | 'cancelled';

export const ORDER_STATUS_OPTIONS: Array<{ value: OrderStatus; label: string }> = [
  { value: 'quote', label: 'Quote' },
  { value: 'ordered', label: 'Ordered' },
  { value: 'in_production', label: 'In Production' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export interface SavedCustomerRecord extends CustomerInfo {
  id: string;
  ownerId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface OrderLineItem {
  itemName: string;
  productName: string;
  printProcess: string;
  size: string;
  paperMedia: string;
  trim: string;
  flap: string;
  quantity: number;
  printCost: number;
  customerPrice: number;
}

export interface SavedOrderRecord {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  orderNumber: string;
  jobName: string;
  projectName: string;
  deadline: string;
  items: OrderLineItem[];
  status: OrderStatus;
  printCost: number;
  shippingService: string;
  shippingCost: number;
  markupPct: number;
  preTaxTotal: number;
  salesTaxRatePct: number;
  salesTaxAmount: number;
  customerTotal: number;
  netProfit: number;
  notes: string;
  createdAtMs: number;
  updatedAtMs: number;
}

// Synchronized verbatim with firebase-blueprint.json maxLength limits
const MAX_LEN = {
  firstName: 80,
  lastName: 80,
  company: 120,
  email: 160,
  phone: 40,
  addressLine1: 160,
  addressLine2: 120,
  city: 80,
  state: 60,
  postalCode: 24,
  notes: 1000,
  customerName: 160,
  orderNumber: 40,
  jobName: 160,
  projectName: 160,
  deadline: 40,
  shippingService: 80,
} as const;

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.round(Math.min(max, Math.max(min, val)) * 100) / 100;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function makeOrderNumber(): string {
  const d = new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `ORD-${yy}${mm}${dd}-${rand}`;
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  return Date.now();
}

function buildCustomerPayload(uid: string, info: CustomerInfo) {
  const firstName = clampStr(info.firstName, MAX_LEN.firstName);
  if (!firstName) {
    throw new Error('Customer First Name is required before saving.');
  }

  return {
    ownerId: uid,
    firstName,
    lastName: clampStr(info.lastName, MAX_LEN.lastName),
    company: clampStr(info.company, MAX_LEN.company),
    email: clampStr(info.email, MAX_LEN.email),
    phone: clampStr(info.phone, MAX_LEN.phone),
    country: info.country === 'Canada' ? 'Canada' : 'United States',
    addressLine1: clampStr(info.addressLine1, MAX_LEN.addressLine1),
    addressLine2: clampStr(info.addressLine2, MAX_LEN.addressLine2),
    city: clampStr(info.city, MAX_LEN.city),
    state: clampStr(info.state, MAX_LEN.state),
    postalCode: clampStr(info.postalCode, MAX_LEN.postalCode),
    notes: clampStr(info.notes, MAX_LEN.notes),
  };
}

export function subscribeCustomers(
  uid: string,
  onData: (records: SavedCustomerRecord[]) => void,
  onError: (err: unknown) => void
): () => void {
  const path = `users/${uid}/customers`;
  const q = query(collection(db, path), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: SavedCustomerRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          firstName: String(data.firstName ?? ''),
          lastName: String(data.lastName ?? ''),
          company: String(data.company ?? ''),
          email: String(data.email ?? ''),
          phone: String(data.phone ?? ''),
          country: data.country === 'Canada' ? 'Canada' : 'United States',
          addressLine1: String(data.addressLine1 ?? ''),
          addressLine2: String(data.addressLine2 ?? ''),
          city: String(data.city ?? ''),
          state: String(data.state ?? ''),
          postalCode: String(data.postalCode ?? ''),
          notes: String(data.notes ?? ''),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function subscribeOrders(
  uid: string,
  onData: (records: SavedOrderRecord[]) => void,
  onError: (err: unknown) => void
): () => void {
  const path = `users/${uid}/orders`;
  const q = query(collection(db, path), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: SavedOrderRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        const rawItems = Array.isArray(data.items) ? data.items : [];
        const parsedItems: OrderLineItem[] = rawItems
          .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
          .slice(0, 25)
          .map((entry) => ({
            itemName: String(entry.itemName ?? ''),
            productName: String(entry.productName ?? ''),
            printProcess: String(entry.printProcess ?? ''),
            size: String(entry.size ?? ''),
            paperMedia: String(entry.paperMedia ?? ''),
            trim: String(entry.trim ?? ''),
            flap: String(entry.flap ?? ''),
            quantity: Number(entry.quantity ?? 1),
            printCost: Number(entry.printCost ?? 0),
            customerPrice: Number(entry.customerPrice ?? 0),
          }));

        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          customerId: String(data.customerId ?? ''),
          customerName: String(data.customerName ?? ''),
          customerEmail: String(data.customerEmail ?? ''),
          orderNumber: String(data.orderNumber ?? ''),
          jobName: String(data.jobName ?? ''),
          projectName: String(data.projectName ?? ''),
          deadline: String(data.deadline ?? ''),
          items: parsedItems,
          status: (data.status as OrderStatus) ?? 'quote',
          printCost: Number(data.printCost ?? 0),
          shippingService: String(data.shippingService ?? ''),
          shippingCost: Number(data.shippingCost ?? 0),
          markupPct: Number(data.markupPct ?? 0),
          preTaxTotal: Number(data.preTaxTotal ?? 0),
          salesTaxRatePct: Number(data.salesTaxRatePct ?? 0),
          salesTaxAmount: Number(data.salesTaxAmount ?? 0),
          customerTotal: Number(data.customerTotal ?? 0),
          netProfit: Number(data.netProfit ?? 0),
          notes: String(data.notes ?? ''),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function createCustomerRecord(
  uid: string,
  info: CustomerInfo
): Promise<string> {
  const id = makeDocId('cust');
  const path = `users/${uid}/customers/${id}`;
  const payload = buildCustomerPayload(uid, info);

  try {
    await setDoc(doc(db, 'users', uid, 'customers', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomerRecord(
  uid: string,
  customerId: string,
  info: CustomerInfo
): Promise<void> {
  const path = `users/${uid}/customers/${customerId}`;
  const payload = buildCustomerPayload(uid, info);

  try {
    await updateDoc(doc(db, 'users', uid, 'customers', customerId), {
      firstName: payload.firstName,
      lastName: payload.lastName,
      company: payload.company,
      email: payload.email,
      phone: payload.phone,
      country: payload.country,
      addressLine1: payload.addressLine1,
      addressLine2: payload.addressLine2,
      city: payload.city,
      state: payload.state,
      postalCode: payload.postalCode,
      notes: payload.notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCustomerRecord(uid: string, customerId: string): Promise<void> {
  const path = `users/${uid}/customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOrderRecord(
  uid: string,
  customerId: string,
  customerInfo: CustomerInfo,
  jobName: string,
  priceResult: PriceCalculationResult,
  shippingConfig: ShippingConfig,
  taxConfig: TaxConfig,
  status: OrderStatus = 'quote',
  orderNotes?: string,
  projectName = '',
  deadline = '',
  items: OrderLineItem[] = []
): Promise<string> {
  const id = makeDocId('ord');
  const path = `users/${uid}/orders/${id}`;

  const displayName = clampStr(
    [customerInfo.firstName.trim(), customerInfo.lastName.trim()].filter(Boolean).join(' ') ||
      customerInfo.company.trim() ||
      'Unnamed Customer',
    MAX_LEN.customerName
  );

  const shippingService =
    shippingConfig.handlingMode === 'none'
      ? 'Excluded'
      : clampStr(priceResult.shippingDetails.serviceLabel, MAX_LEN.shippingService);

  const resolvedNotes = orderNotes !== undefined ? orderNotes : customerInfo.notes;

  const sanitizedItems: OrderLineItem[] = items.slice(0, 25).map((item) => ({
    itemName: clampStr(item.itemName || '', 160),
    productName: clampStr(item.productName || 'Custom Print Item', 160),
    printProcess: clampStr(item.printProcess || '', 120),
    size: clampStr(item.size || '', 120),
    paperMedia: clampStr(item.paperMedia || '', 160),
    trim: clampStr(item.trim || '', 80),
    flap: clampStr(item.flap || '', 80),
    quantity: Math.round(Math.min(999999, Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0))),
    printCost: clampNum(item.printCost, 0, 1000000),
    customerPrice: clampNum(item.customerPrice, 0, 10000000),
  }));

  try {
    await setDoc(doc(db, 'users', uid, 'orders', id), {
      ownerId: uid,
      customerId,
      customerName: displayName,
      customerEmail: clampStr(customerInfo.email, MAX_LEN.email),
      orderNumber: clampStr(makeOrderNumber(), MAX_LEN.orderNumber),
      jobName: clampStr(jobName || 'Custom Print Job', MAX_LEN.jobName),
      projectName: clampStr(projectName, MAX_LEN.projectName),
      deadline: clampStr(deadline, MAX_LEN.deadline),
      ...(sanitizedItems.length > 0 ? { items: sanitizedItems } : {}),
      status,
      printCost: clampNum(priceResult.cost, 0, 1000000),
      shippingService,
      shippingCost: clampNum(priceResult.shippingCost + priceResult.rushFee, 0, 1000000),
      markupPct: clampNum(priceResult.effectiveMarkupPct, 0, 10000),
      preTaxTotal: clampNum(priceResult.sellingPrice, 0, 10000000),
      salesTaxRatePct: taxConfig.enabled ? clampNum(taxConfig.ratePct, 0, 100) : 0,
      salesTaxAmount: clampNum(priceResult.salesTaxAmount, 0, 10000000),
      customerTotal: clampNum(
        taxConfig.enabled ? priceResult.customerTotal : priceResult.sellingPrice,
        0,
        10000000
      ),
      netProfit: clampNum(priceResult.netProfit, -1000000, 10000000),
      notes: clampStr(resolvedNotes, MAX_LEN.notes),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderStatusRecord(
  uid: string,
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const path = `users/${uid}/orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrderRecord(uid: string, orderId: string): Promise<void> {
  const path = `users/${uid}/orders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'orders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
