import { CUSTOMERS, PRODUCTS } from '../data/demoData';
import type {
  Customer,
  GpsRecord,
  Invoice,
  LedgerEntry,
  MapPoint,
  PaymentEvent,
  ProductId,
  StockBundle,
  Trip,
  Vehicle,
} from '../types/simulation';

export function formatINR(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat('en-IN').format(abs);
  return amount < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function formatClock(minutesFromMidnight: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.floor(minutesFromMidnight)));
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function getUnitPrice(productId: ProductId, customer?: Customer): number {
  const prod = PRODUCTS.find((p) => p.id === productId);
  if (!prod) return 0;
  if (productId === 'PROD_CRATE' && customer?.specialCratePrice) {
    return customer.specialCratePrice;
  }
  return prod.defaultUnitPrice;
}

export function calculateBundleValue(bundle: StockBundle): number {
  const cratePrice = PRODUCTS.find((p) => p.id === 'PROD_CRATE')?.defaultUnitPrice ?? 85;
  const pouchPrice = PRODUCTS.find((p) => p.id === 'PROD_POUCH')?.defaultUnitPrice ?? 55;
  return bundle.PROD_CRATE * cratePrice + bundle.PROD_POUCH * pouchPrice;
}

export function getTotalUnits(bundle: StockBundle): number {
  return bundle.PROD_CRATE + bundle.PROD_POUCH;
}

/**
 * Available van stock currently remaining on board before return reconciliation:
 * Available = Loaded - (Sold + Free + Damaged)
 */
export function calculateAvailableStock(trip: Trip): StockBundle {
  return {
    PROD_CRATE: Math.max(
      0,
      trip.loadedStock.PROD_CRATE -
        trip.soldStock.PROD_CRATE -
        trip.freeStock.PROD_CRATE -
        trip.damagedStock.PROD_CRATE
    ),
    PROD_POUCH: Math.max(
      0,
      trip.loadedStock.PROD_POUCH -
        trip.soldStock.PROD_POUCH -
        trip.freeStock.PROD_POUCH -
        trip.damagedStock.PROD_POUCH
    ),
  };
}

/**
 * Stock Reconciliation formula:
 * Loaded = Sold + Free + Damaged + Returned + Variance
 * => Variance = Loaded - (Sold + Free + Damaged + Returned)
 * A positive variance means units are MISSING / unexplained.
 * A negative variance means surplus units returned.
 */
export function calculateStockReconciliation(trip: Trip) {
  const returned = trip.returnedStock;
  const calc = (pid: ProductId) => {
    const loaded = trip.loadedStock[pid];
    const sold = trip.soldStock[pid];
    const free = trip.freeStock[pid];
    const damaged = trip.damagedStock[pid];
    const expectedReturn = loaded - (sold + free + damaged);
    const actualReturn = returned ? returned[pid] : null;
    const variance = actualReturn === null ? 0 : loaded - (sold + free + damaged + actualReturn);
    return { loaded, sold, free, damaged, expectedReturn, actualReturn, variance };
  };

  const crates = calc('PROD_CRATE');
  const pouches = calc('PROD_POUCH');
  const totalVarianceUnits = crates.variance + pouches.variance;
  const varianceValue =
    crates.variance * 85 + pouches.variance * 55;

  return {
    crates,
    pouches,
    hasReturnRecorded: returned !== null,
    totalVarianceUnits,
    varianceValue,
    isBalanced: returned !== null && totalVarianceUnits === 0,
  };
}

/**
 * Customer Udhaar calculation strictly derived from append-only ledger entries:
 * Closing = Opening + Invoices - Collections
 */
export function calculateCustomerLedgerSummary(
  customerId: string,
  ledgerEntries: LedgerEntry[]
) {
  const customer = CUSTOMERS.find((c) => c.id === customerId);
  const entries = ledgerEntries.filter((e) => e.customerId === customerId);
  const opening = customer?.openingBalance ?? 0;
  const totalInvoices = entries
    .filter((e) => e.type === 'invoice')
    .reduce((sum, e) => sum + e.debit, 0);
  const totalCollections = entries
    .filter((e) => e.type === 'payment')
    .reduce((sum, e) => sum + e.credit, 0);
  const closing = opening + totalInvoices - totalCollections;
  return { opening, totalInvoices, totalCollections, closing, entries };
}

/**
 * Cash reconciliation formula:
 * Variance = CashSubmitted - ExpectedCash
 * Negative variance = cash shortfall. Positive = excess cash.
 */
export function calculateCashReconciliation(tripId: string, trip: Trip, payments: PaymentEvent[]) {
  const expectedCash = payments
    .filter((p) => p.tripId === tripId && p.method === 'cash')
    .reduce((sum, p) => sum + p.amount, 0);

  const submitted = trip.cashSubmitted;
  const variance = submitted === null ? 0 : submitted - expectedCash;

  return {
    expectedCash,
    cashSubmitted: submitted,
    hasCashDeclared: submitted !== null,
    variance,
    isBalanced: submitted !== null && variance === 0,
  };
}

export function interpolateWaypoints(waypoints: MapPoint[], progress: number): MapPoint {
  if (waypoints.length === 0) return { x: 500, y: 280 };
  if (waypoints.length === 1 || progress <= 0) return waypoints[0];
  if (progress >= 1) return waypoints[waypoints.length - 1];

  const totalSegments = waypoints.length - 1;
  const scaled = progress * totalSegments;
  const segIndex = Math.min(totalSegments - 1, Math.floor(scaled));
  const localT = scaled - segIndex;
  const a = waypoints[segIndex];
  const b = waypoints[segIndex + 1];

  return {
    x: a.x + (b.x - a.x) * localT,
    y: a.y + (b.y - a.y) * localT,
  };
}

export function polylinePointsString(points: MapPoint[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

export type StopStatus =
  | 'pending'
  | 'paid'
  | 'partial'
  | 'credit'
  | 'collection_only'
  | 'gps_review';

export interface CustomerStopSummary {
  status: StopStatus;
  invoiceCount: number;
  cratesDropped: number;
  pouchesDropped: number;
  freeCratesDropped: number;
  billedAmount: number;
  cashCollected: number;
  upiCollected: number;
  totalCollected: number;
  collectionOnlyAmount: number;
  creditAdded: number;
  hasGpsFlag: boolean;
  maxDeviationMeters: number;
}

export function getCustomerStopState(
  customerId: string,
  invoices: Invoice[],
  payments: PaymentEvent[],
  gpsRecords: GpsRecord[]
): CustomerStopSummary {
  const custInvoices = invoices.filter((i) => i.customerId === customerId);
  const custPayments = payments.filter((p) => p.customerId === customerId);
  const custGps = gpsRecords.filter((g) => g.customerId === customerId);

  let cratesDropped = 0;
  let pouchesDropped = 0;
  let freeCratesDropped = 0;
  let billedAmount = 0;

  for (const inv of custInvoices) {
    billedAmount += inv.totalAmount;
    for (const line of inv.lines) {
      if (line.productId === 'PROD_CRATE') {
        cratesDropped += line.qty;
        freeCratesDropped += line.freeQty;
      } else if (line.productId === 'PROD_POUCH') {
        pouchesDropped += line.qty;
      }
    }
  }

  const cashCollected = custPayments
    .filter((p) => p.method === 'cash')
    .reduce((s, p) => s + p.amount, 0);
  const upiCollected = custPayments
    .filter((p) => p.method !== 'cash')
    .reduce((s, p) => s + p.amount, 0);
  const invoicePayments = custPayments
    .filter((p) => !p.isCollectionOnly)
    .reduce((s, p) => s + p.amount, 0);
  const collectionOnlyAmount = custPayments
    .filter((p) => p.isCollectionOnly)
    .reduce((s, p) => s + p.amount, 0);

  const totalCollected = cashCollected + upiCollected;
  const creditAdded = Math.max(0, billedAmount - invoicePayments);
  const flagged = custGps.filter((g) => g.status === 'review_required');
  const maxDeviationMeters = flagged.reduce(
    (m, g) => Math.max(m, g.deviationMeters),
    0
  );
  const hasGpsFlag = flagged.length > 0;

  let status: StopStatus = 'pending';
  if (hasGpsFlag) {
    status = 'gps_review';
  } else if (custInvoices.length > 0) {
    if (invoicePayments >= billedAmount) status = 'paid';
    else if (invoicePayments > 0) status = 'partial';
    else status = 'credit';
  } else if (collectionOnlyAmount > 0) {
    status = 'collection_only';
  }

  return {
    status,
    invoiceCount: custInvoices.length,
    cratesDropped,
    pouchesDropped,
    freeCratesDropped,
    billedAmount,
    cashCollected,
    upiCollected,
    totalCollected,
    collectionOnlyAmount,
    creditAdded,
    hasGpsFlag,
    maxDeviationMeters,
  };
}

/**
 * Finds the exact 0..1 routeProgress position for a customer's registered stop
 * along its vehicle's waypoint list.
 */
export function getCustomerProgressOnRoute(
  vehicle: Vehicle,
  customer: Customer
): number {
  const wps = vehicle.waypoints;
  if (wps.length <= 1) return 0;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < wps.length; i++) {
    const dx = wps[i].x - customer.registeredLocation.x;
    const dy = wps[i].y - customer.registeredLocation.y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx / (wps.length - 1);
}
