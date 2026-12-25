export type ViewRole = 'owner' | 'driver' | 'supervisor';

export type ActNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type ProductId = 'PROD_CRATE' | 'PROD_POUCH';

export interface Product {
  id: ProductId;
  name: string;
  shortName: string;
  unit: string;
  batchCode: string;
  defaultUnitPrice: number;
  defaultLoadPerVehicle: number;
}

export interface MapPoint {
  x: number; // 0..1000 SVG coordinate space
  y: number; // 0..560 SVG coordinate space
}

export interface Vehicle {
  id: string;
  registration: string;
  model: string;
  routeName: string;
  corridor: string;
  color: string;
  plannedStops: number;
  waypoints: MapPoint[];
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  initials: string;
  licenseNo: string;
}

export interface Customer {
  id: string;
  name: string;
  area: string;
  ownerName: string;
  phone: string;
  vehicleId: string;
  openingBalance: number; // Opening Udhaar (₹)
  creditLimit: number;
  specialCratePrice?: number; // Customer-specific price rule
  schemeLabel?: string; // e.g., "10+1 Free Crate"
  registeredLocation: MapPoint;
  distanceLabel: string;
}

export type TripStatus =
  | 'draft'
  | 'dispatched'
  | 'on_route'
  | 'returning'
  | 'returned'
  | 'settled'
  | 'held';

export interface StockBundle {
  PROD_CRATE: number;
  PROD_POUCH: number;
}

export interface Trip {
  id: string;
  tripCode: string;
  vehicleId: string;
  driverId: string;
  status: TripStatus;
  dispatchTime: string;
  routeProgress: number; // 0..1 along waypoints
  completedStops: number;
  plannedStops: number;
  isOffline: boolean;
  forceNextGpsDeviation: boolean;
  loadedStock: StockBundle;
  soldStock: StockBundle;
  freeStock: StockBundle;
  damagedStock: StockBundle;
  returnedStock: StockBundle | null; // Null until supervisor records return
  cashSubmitted: number | null; // Null until driver/supervisor declares
  driverDeclaredEndTrip: boolean;
  holdReason?: string;
  settledAt?: string;
}

export interface InvoiceLine {
  productId: ProductId;
  qty: number;
  freeQty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  idempotencyKey: string;
  tripId: string;
  vehicleId: string;
  driverId: string;
  customerId: string;
  timestamp: string;
  lines: InvoiceLine[];
  totalAmount: number;
  discountNote?: string;
  status: 'accepted';
  syncedFromOffline?: boolean;
}

export type PaymentMethod = 'cash' | 'upi_direct_reported' | 'upi_gateway';

export type PaymentVerificationStatus =
  | 'cash_expected'
  | 'reported_unverified'
  | 'gateway_verified'
  | 'unmatched_bank';

export interface PaymentEvent {
  id: string;
  receiptNumber: string;
  idempotencyKey: string;
  tripId: string;
  vehicleId: string;
  driverId: string;
  customerId: string;
  invoiceId?: string; // Undefined for collection-only Udhaar recovery
  timestamp: string;
  amount: number;
  method: PaymentMethod;
  verificationStatus: PaymentVerificationStatus;
  referenceNote: string;
  isCollectionOnly: boolean;
}

export interface UnmatchedBankEntry {
  id: string;
  timestamp: string;
  utrRef: string;
  amount: number;
  senderHint: string;
  status: 'unmatched' | 'matched';
  matchedPaymentId?: string;
}

export type LedgerEntryType = 'opening' | 'invoice' | 'payment' | 'adjustment';

export interface LedgerEntry {
  id: string;
  customerId: string;
  tripId?: string;
  timestamp: string;
  type: LedgerEntryType;
  reference: string;
  description: string;
  debit: number; // Increases Udhaar
  credit: number; // Decreases Udhaar
  runningBalance: number;
}

export interface GpsRecord {
  id: string;
  tripId: string;
  vehicleId: string;
  customerId: string;
  timestamp: string;
  pinLocation: MapPoint;
  registeredLocation: MapPoint;
  deviationMeters: number;
  status: 'within_threshold' | 'review_required';
}

export type AlertCategory = 'stock' | 'cash' | 'gps' | 'sync' | 'payment';
export type AlertSeverity = 'warning' | 'critical' | 'info';

export interface AlertException {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  description: string;
  timestamp: string;
  tripId?: string;
  vehicleId?: string;
  customerId?: string;
  metricLabel: string;
  status: 'open' | 'reviewed' | 'resolved';
  resolutionNote?: string;
}

export type BusinessEventType =
  | 'TRIP_DISPATCHED'
  | 'TRIP_STARTED'
  | 'DELIVERY_CONFIRMED'
  | 'COLLECTION_RECORDED'
  | 'OFFLINE_QUEUED'
  | 'OFFLINE_SYNCED'
  | 'DUPLICATE_SYNC_IGNORED'
  | 'GPS_DEVIATION_FLAGGED'
  | 'RETURN_RECORDED'
  | 'STOCK_MISMATCH_DETECTED'
  | 'CASH_DISCREPANCY_DETECTED'
  | 'UPI_VERIFIED'
  | 'BANK_ENTRY_UNMATCHED'
  | 'SETTLEMENT_APPROVED'
  | 'SETTLEMENT_HELD';

export interface BusinessEvent {
  id: string;
  type: BusinessEventType;
  timestamp: string;
  title: string;
  summary: string;
  impactTags: string[]; // Rendered as clean separated text, not pill soup
  tripId?: string;
  vehicleId?: string;
  customerId?: string;
  severity: 'normal' | 'positive' | 'warning' | 'critical';
}

export interface QueuedOfflineAction {
  id: string;
  idempotencyKey: string;
  kind: 'delivery' | 'collection';
  tripId: string;
  customerId: string;
  timestamp: string;
  summary: string;
  amount: number;
  payload: {
    crateQty?: number;
    pouchQty?: number;
    freeCrateQty?: number;
    applyScheme?: boolean;
    cashAmount: number;
    upiAmount: number;
    upiMode: 'reported' | 'gateway';
    forceGpsDeviation?: boolean;
  };
}

export interface ActDefinition {
  number: ActNumber;
  timeLabel: string;
  minutesFromMidnight: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  clientTakeaway: string;
  recommendedRole: ViewRole;
}

export type ScenarioId =
  | 'successful_delivery'
  | 'partial_payment'
  | 'credit_only'
  | 'collection_only'
  | 'offline_queue'
  | 'stock_mismatch'
  | 'gps_deviation'
  | 'cash_discrepancy'
  | 'duplicate_sync';

export interface ScenarioDefinition {
  id: ScenarioId;
  title: string;
  description: string;
  demonstrates: string;
  dramatic?: boolean;
  dramaticLabel?: string;
}
