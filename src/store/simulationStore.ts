import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  ACTS,
  BUSINESS_INFO,
  CUSTOMERS,
  DRIVERS,
  VEHICLES,
} from '../data/demoData';
import {
  calculateCashReconciliation,
  calculateCustomerLedgerSummary,
  calculateStockReconciliation,
  formatClock,
  formatINR,
  getCustomerProgressOnRoute,
  getUnitPrice,
} from '../engine/calculations';
import type {
  ActNumber,
  AlertException,
  BusinessEvent,
  GpsRecord,
  Invoice,
  InvoiceLine,
  LedgerEntry,
  PaymentEvent,
  QueuedOfflineAction,
  ScenarioId,
  Trip,
  UnmatchedBankEntry,
  ViewRole,
} from '../types/simulation';

export type InspectorTarget =
  | { kind: 'vehicle'; id: string }
  | { kind: 'customer'; id: string }
  | { kind: 'alert'; id: string }
  | null;

export interface ConfirmDeliveryInput {
  tripId: string;
  customerId: string;
  crateQty: number;
  pouchQty: number;
  freeCrateQty?: number;
  applyScheme?: boolean;
  cashAmount: number;
  upiAmount: number;
  upiMode: 'reported' | 'gateway';
  forceOffline?: boolean;
  forceGpsDeviation?: boolean;
  idempotencyKey?: string;
  fromOfflineSync?: boolean;
}

export interface CollectionOnlyInput {
  tripId: string;
  customerId: string;
  cashAmount: number;
  upiAmount: number;
  upiMode: 'reported' | 'gateway';
  forceOffline?: boolean;
  idempotencyKey?: string;
  fromOfflineSync?: boolean;
}

export interface VehicleReturnInput {
  tripId: string;
  returnedCrates: number;
  returnedPouches: number;
  damagedCrates: number;
  damagedPouches: number;
  cashSubmitted: number;
}

interface SimulationState {
  hasStarted: boolean;
  activeRole: ViewRole;
  currentAct: ActNumber;
  simMinutes: number; // minutes from midnight (480 = 08:00 AM, 1080 = 06:00 PM)
  isPlaying: boolean;
  simSpeed: 1 | 4;
  activeDriverTripId: string;
  activeSupervisorTripId: string;
  selectedMapVehicleId: string | 'all';
  selectedDriverCustomerId: string | null;
  inspector: InspectorTarget;
  toastMessage: { id: number; title: string; detail: string; tone: 'neutral' | 'positive' | 'warning' | 'critical' } | null;

  // Core shared business store
  trips: Trip[];
  invoices: Invoice[];
  payments: PaymentEvent[];
  unmatchedBankEntries: UnmatchedBankEntry[];
  ledgerEntries: LedgerEntry[];
  gpsRecords: GpsRecord[];
  alerts: AlertException[];
  events: BusinessEvent[];
  offlineQueue: QueuedOfflineAction[];
  processedKeys: string[];
  invoiceSeq: number;
  receiptSeq: number;

  // Actions
  launchSimulation: (startRole?: ViewRole) => void;
  returnToLanding: () => void;
  setActiveRole: (role: ViewRole) => void;
  setActiveDriverTripId: (tripId: string) => void;
  setActiveSupervisorTripId: (tripId: string) => void;
  setSelectedMapVehicleId: (vehicleId: string | 'all') => void;
  setSelectedDriverCustomerId: (customerId: string | null) => void;
  openDriverAtStop: (tripId: string, customerId?: string) => void;
  arriveAtCustomer: (tripId: string, customerId: string) => void;
  setPlaying: (playing: boolean) => void;
  setSimSpeed: (speed: 1 | 4) => void;
  setInspector: (target: InspectorTarget) => void;
  clearToast: () => void;

  // Simulation actions
  tickSimulation: () => void;
  jumpToAct: (act: ActNumber) => void;
  resetSimulation: () => void;
  triggerScenario: (scenarioId: ScenarioId) => void;

  // Operational mutations (atomic across views)
  updateTripAssignment: (tripId: string, driverId: string, crateQty: number, pouchQty: number) => void;
  dispatchTrip: (tripId: string) => void;
  dispatchAllDraftTrips: () => void;
  startAllTrips: () => void;
  toggleTripOffline: (tripId: string) => void;
  toggleTripGpsDeviation: (tripId: string) => void;
  confirmDelivery: (input: ConfirmDeliveryInput) => { ok: boolean; status: 'committed' | 'queued' | 'duplicate' | 'error'; message: string };
  recordCollectionOnly: (input: CollectionOnlyInput) => { ok: boolean; status: 'committed' | 'queued' | 'duplicate' | 'error'; message: string };
  syncOfflineQueue: (tripId?: string) => void;
  retryDuplicateSync: (invoiceId?: string) => void;
  declareDriverEndTrip: (tripId: string, cashCount: number) => void;
  recordVehicleReturn: (input: VehicleReturnInput) => void;
  verifyUpiPayment: (paymentId: string) => void;
  matchUnmatchedBankEntry: (bankId: string) => void;
  resolveAlert: (alertId: string, note: string) => void;
  approveSettlement: (tripId: string) => void;
  holdSettlement: (tripId: string, reason: string) => void;
}

function buildInitialTrips(): Trip[] {
  return VEHICLES.map((v, i) => ({
    id: `TRIP_${i + 1}`,
    tripCode: `TR-2612-0${i + 1}`,
    vehicleId: v.id,
    driverId: DRIVERS[i].id,
    status: i === 0 ? 'dispatched' : 'draft',
    dispatchTime: '08:00 AM',
    routeProgress: 0,
    completedStops: 0,
    plannedStops: v.plannedStops,
    isOffline: false,
    forceNextGpsDeviation: false,
    loadedStock: { PROD_CRATE: 80, PROD_POUCH: 40 },
    soldStock: { PROD_CRATE: 0, PROD_POUCH: 0 },
    freeStock: { PROD_CRATE: 0, PROD_POUCH: 0 },
    damagedStock: { PROD_CRATE: 0, PROD_POUCH: 0 },
    returnedStock: null,
    cashSubmitted: null,
    driverDeclaredEndTrip: false,
  }));
}

function buildInitialLedger(): LedgerEntry[] {
  return CUSTOMERS.map((c) => ({
    id: `LED_OPEN_${c.id}`,
    customerId: c.id,
    timestamp: '08:00 AM',
    type: 'opening',
    reference: 'OPENING',
    description: `Opening Udhaar balance (${BUSINESS_INFO.businessDate})`,
    debit: c.openingBalance,
    credit: 0,
    runningBalance: c.openingBalance,
  }));
}

function buildInitialEvents(): BusinessEvent[] {
  return [
    {
      id: 'EVT_INIT_1',
      type: 'TRIP_DISPATCHED',
      timestamp: '08:00 AM',
      title: 'Morning plant ledger opened',
      summary: '5 routes loaded with 80 crates & 40 pouch bags each (₹45,000 total dispatch value).',
      impactTags: ['5 Vehicles', '600 Units', '₹45,000 Value'],
      severity: 'normal',
    },
  ];
}

function createFreshData() {
  return {
    currentAct: 1 as ActNumber,
    simMinutes: 8 * 60,
    isPlaying: false,
    simSpeed: 1 as 1 | 4,
    activeDriverTripId: 'TRIP_1',
    activeSupervisorTripId: 'TRIP_1',
    selectedMapVehicleId: 'all' as string | 'all',
    selectedDriverCustomerId: null as string | null,
    inspector: null as InspectorTarget,
    toastMessage: null,
    trips: buildInitialTrips(),
    invoices: [] as Invoice[],
    payments: [] as PaymentEvent[],
    unmatchedBankEntries: [] as UnmatchedBankEntry[],
    ledgerEntries: buildInitialLedger(),
    gpsRecords: [] as GpsRecord[],
    alerts: [] as AlertException[],
    events: buildInitialEvents(),
    offlineQueue: [] as QueuedOfflineAction[],
    processedKeys: [] as string[],
    invoiceSeq: 1001,
    receiptSeq: 5001,
  };
}

let toastCounter = 1;
let eventCounter = 100;

function makeId(prefix: string) {
  eventCounter += 1;
  return `${prefix}_${Date.now()}_${eventCounter}`;
}

function makeEvent(event: Omit<BusinessEvent, 'id'>): BusinessEvent {
  return {
    id: makeId('EVT'),
    ...event,
  };
}

export const useSimulationStore = create<SimulationState>()(
  persist(
    (set, get) => {
      const pushToast = (
        title: string,
        detail: string,
        tone: 'neutral' | 'positive' | 'warning' | 'critical' = 'neutral'
      ) => {
        toastCounter += 1;
        const id = toastCounter;
        set({ toastMessage: { id, title, detail, tone } });
        window.setTimeout(() => {
          if (get().toastMessage?.id === id) {
            set({ toastMessage: null });
          }
        }, 4200);
      };

      const actFromMinutes = (mins: number): ActNumber => {
        if (mins >= 18 * 60) return 6;
        if (mins >= 17 * 60) return 5;
        if (mins >= 12 * 60) return 4;
        if (mins >= 10 * 60 + 30) return 3;
        if (mins >= 9 * 60) return 2;
        return 1;
      };

      const applyCommittedDelivery = (
        state: SimulationState,
        input: ConfirmDeliveryInput,
        key: string
      ): Partial<SimulationState> & { _toast?: { title: string; detail: string; tone: 'positive' | 'warning' | 'critical' } } => {
        const trip = state.trips.find((t) => t.id === input.tripId);
        const customer = CUSTOMERS.find((c) => c.id === input.customerId);
        if (!trip || !customer) return {};

        const cratePrice = getUnitPrice('PROD_CRATE', customer);
        const pouchPrice = getUnitPrice('PROD_POUCH', customer);
        const freeCrates =
          input.freeCrateQty !== undefined
            ? input.freeCrateQty
            : input.applyScheme && input.crateQty >= 10
              ? Math.floor(input.crateQty / 10)
              : 0;

        const lines: InvoiceLine[] = [];
        if (input.crateQty > 0) {
          lines.push({
            productId: 'PROD_CRATE',
            qty: input.crateQty,
            freeQty: freeCrates,
            unitPrice: cratePrice,
            lineTotal: input.crateQty * cratePrice,
          });
        }
        if (input.pouchQty > 0) {
          lines.push({
            productId: 'PROD_POUCH',
            qty: input.pouchQty,
            freeQty: 0,
            unitPrice: pouchPrice,
            lineTotal: input.pouchQty * pouchPrice,
          });
        }

        const totalAmount = lines.reduce((sum, l) => sum + l.lineTotal, 0);
        const timestamp = formatClock(state.simMinutes);
        const invNum = `INV-${state.invoiceSeq}`;
        const invId = makeId('INV');

        const newInvoice: Invoice = {
          id: invId,
          invoiceNumber: invNum,
          idempotencyKey: key,
          tripId: trip.id,
          vehicleId: trip.vehicleId,
          driverId: trip.driverId,
          customerId: customer.id,
          timestamp,
          lines,
          totalAmount,
          discountNote:
            customer.specialCratePrice
              ? `Customer rate ₹${customer.specialCratePrice}/crate`
              : freeCrates > 0
                ? `Scheme applied: ${freeCrates} free crate${freeCrates > 1 ? 's' : ''}`
                : undefined,
          status: 'accepted',
          syncedFromOffline: input.fromOfflineSync,
        };

        // Append-only ledger updates
        const currentSummary = calculateCustomerLedgerSummary(customer.id, state.ledgerEntries);
        let running = currentSummary.closing + totalAmount;
        const addedLedger: LedgerEntry[] = [
          {
            id: makeId('LED'),
            customerId: customer.id,
            tripId: trip.id,
            timestamp,
            type: 'invoice',
            reference: invNum,
            description: `${input.crateQty} crate${input.crateQty === 1 ? '' : 's'}${
              input.pouchQty > 0 ? `, ${input.pouchQty} pouch bag${input.pouchQty === 1 ? '' : 's'}` : ''
            }${freeCrates > 0 ? ` (+${freeCrates} free)` : ''}`,
            debit: totalAmount,
            credit: 0,
            runningBalance: running,
          },
        ];

        const addedPayments: PaymentEvent[] = [];
        let nextReceiptSeq = state.receiptSeq;

        if (input.cashAmount > 0) {
          const rNo = `RCP-${nextReceiptSeq++}`;
          running -= input.cashAmount;
          addedPayments.push({
            id: makeId('PAY'),
            receiptNumber: rNo,
            idempotencyKey: `${key}_CASH`,
            tripId: trip.id,
            vehicleId: trip.vehicleId,
            driverId: trip.driverId,
            customerId: customer.id,
            invoiceId: invId,
            timestamp,
            amount: input.cashAmount,
            method: 'cash',
            verificationStatus: 'cash_expected',
            referenceNote: 'Cash collected at shop',
            isCollectionOnly: false,
          });
          addedLedger.push({
            id: makeId('LED'),
            customerId: customer.id,
            tripId: trip.id,
            timestamp,
            type: 'payment',
            reference: rNo,
            description: `Cash payment (${invNum})`,
            debit: 0,
            credit: input.cashAmount,
            runningBalance: running,
          });
        }

        if (input.upiAmount > 0) {
          const rNo = `RCP-${nextReceiptSeq++}`;
          running -= input.upiAmount;
          const isGateway = input.upiMode === 'gateway';
          addedPayments.push({
            id: makeId('PAY'),
            receiptNumber: rNo,
            idempotencyKey: `${key}_UPI`,
            tripId: trip.id,
            vehicleId: trip.vehicleId,
            driverId: trip.driverId,
            customerId: customer.id,
            invoiceId: invId,
            timestamp,
            amount: input.upiAmount,
            method: isGateway ? 'upi_gateway' : 'upi_direct_reported',
            verificationStatus: isGateway ? 'gateway_verified' : 'reported_unverified',
            referenceNote: isGateway
              ? `Gateway UTR AT${nextReceiptSeq}92`
              : 'Direct UPI marked by driver (unverified)',
            isCollectionOnly: false,
          });
          addedLedger.push({
            id: makeId('LED'),
            customerId: customer.id,
            tripId: trip.id,
            timestamp,
            type: 'payment',
            reference: rNo,
            description: isGateway
              ? `Gateway-verified UPI (${invNum})`
              : `Driver-reported UPI (${invNum})`,
            debit: 0,
            credit: input.upiAmount,
            runningBalance: running,
          });
        }

        // Update van stock & stop count
        const updatedTrips = state.trips.map((t) => {
          if (t.id !== trip.id) return t;
          const nextSoldCrates = t.soldStock.PROD_CRATE + input.crateQty;
          const nextSoldPouches = t.soldStock.PROD_POUCH + input.pouchQty;
          const nextFreeCrates = t.freeStock.PROD_CRATE + freeCrates;
          const nextStops = Math.min(t.plannedStops, t.completedStops + 1);
          const vehForRoute = VEHICLES.find((v) => v.id === t.vehicleId);
          const shopProgress = vehForRoute
            ? getCustomerProgressOnRoute(vehForRoute, customer)
            : nextStops / t.plannedStops;
          const nextProgress = Math.max(shopProgress, 0.08);
          return {
            ...t,
            status: t.status === 'draft' || t.status === 'dispatched' ? 'on_route' : t.status,
            soldStock: { PROD_CRATE: nextSoldCrates, PROD_POUCH: nextSoldPouches },
            freeStock: { PROD_CRATE: nextFreeCrates, PROD_POUCH: t.freeStock.PROD_POUCH },
            completedStops: nextStops,
            routeProgress: nextProgress,
            forceNextGpsDeviation: false,
          };
        });

        // GPS verification
        const shouldDeviate = Boolean(input.forceGpsDeviation || trip.forceNextGpsDeviation);
        const deviationMeters = shouldDeviate ? 460 : 42 + ((state.invoiceSeq * 17) % 85);
        const pinLocation = shouldDeviate
          ? {
              x: Math.min(940, customer.registeredLocation.x + 58),
              y: Math.max(60, customer.registeredLocation.y - 44),
            }
          : {
              x: customer.registeredLocation.x + 6,
              y: customer.registeredLocation.y - 4,
            };

        const gpsRec: GpsRecord = {
          id: makeId('GPS'),
          tripId: trip.id,
          vehicleId: trip.vehicleId,
          customerId: customer.id,
          timestamp,
          pinLocation,
          registeredLocation: customer.registeredLocation,
          deviationMeters,
          status: shouldDeviate ? 'review_required' : 'within_threshold',
        };

        const addedAlerts: AlertException[] = [];
        const addedEvents: BusinessEvent[] = [];
        const collected = input.cashAmount + input.upiAmount;
        const creditDelta = totalAmount - collected;

        addedEvents.push({
          id: makeId('EVT'),
          type: 'DELIVERY_CONFIRMED',
          timestamp,
          title: `${customer.name} delivery confirmed`,
          summary: `${invNum} · ${input.crateQty} crates${
            input.pouchQty > 0 ? ` + ${input.pouchQty} pouch` : ''
          } · ${formatINR(totalAmount)}${
            collected > 0 ? ` (${formatINR(collected)} collected)` : ' (credit-only)'
          }${input.fromOfflineSync ? ' · Synced from offline queue' : ''}`,
          impactTags: [
            `Stock -${input.crateQty + freeCrates} crates`,
            invNum,
            creditDelta > 0 ? `Udhaar +${formatINR(creditDelta)}` : 'Paid in full',
          ],
          tripId: trip.id,
          vehicleId: trip.vehicleId,
          customerId: customer.id,
          severity: shouldDeviate ? 'warning' : 'positive',
        });

        if (shouldDeviate) {
          const alertId = makeId('ALT');
          addedAlerts.push({
            id: alertId,
            category: 'gps',
            severity: 'warning',
            title: 'Delivery location review',
            description: `Pin for ${customer.name} (${invNum}) was recorded ${deviationMeters}m from the registered shop location (threshold ${BUSINESS_INFO.gpsThresholdMeters}m). Flagged for supervisor review — not a fraud finding.`,
            timestamp,
            tripId: trip.id,
            vehicleId: trip.vehicleId,
            customerId: customer.id,
            metricLabel: `${deviationMeters}m off pin`,
            status: 'open',
          });
          addedEvents.push({
            id: makeId('EVT'),
            type: 'GPS_DEVIATION_FLAGGED',
            timestamp,
            title: 'Location review alert raised',
            summary: `${customer.name} delivery pin is ${deviationMeters}m away from registered storefront.`,
            impactTags: [`${deviationMeters}m deviation`, 'Review required'],
            tripId: trip.id,
            vehicleId: trip.vehicleId,
            customerId: customer.id,
            severity: 'warning',
          });
        }

        return {
          trips: updatedTrips,
          invoices: [newInvoice, ...state.invoices],
          payments: [...addedPayments, ...state.payments],
          ledgerEntries: [...state.ledgerEntries, ...addedLedger],
          gpsRecords: [gpsRec, ...state.gpsRecords],
          alerts: [...addedAlerts, ...state.alerts],
          events: [...addedEvents, ...state.events].slice(0, 60),
          processedKeys: [...state.processedKeys, key],
          invoiceSeq: state.invoiceSeq + 1,
          receiptSeq: nextReceiptSeq,
          _toast: {
            title: shouldDeviate ? `${invNum} saved · Location review` : `${invNum} confirmed`,
            detail: `${customer.name} · ${formatINR(totalAmount)} billed, van stock & ledger updated.`,
            tone: shouldDeviate ? 'warning' : 'positive',
          },
        };
      };

      const applyCommittedCollection = (
        state: SimulationState,
        input: CollectionOnlyInput,
        key: string
      ): Partial<SimulationState> => {
        const trip = state.trips.find((t) => t.id === input.tripId);
        const customer = CUSTOMERS.find((c) => c.id === input.customerId);
        if (!trip || !customer) return {};

        const timestamp = formatClock(state.simMinutes);
        const currentSummary = calculateCustomerLedgerSummary(customer.id, state.ledgerEntries);
        let running = currentSummary.closing;
        const addedLedger: LedgerEntry[] = [];
        const addedPayments: PaymentEvent[] = [];
        let nextReceiptSeq = state.receiptSeq;

        if (input.cashAmount > 0) {
          const rNo = `RCP-${nextReceiptSeq++}`;
          running -= input.cashAmount;
          addedPayments.push({
            id: makeId('PAY'),
            receiptNumber: rNo,
            idempotencyKey: `${key}_CCASH`,
            tripId: trip.id,
            vehicleId: trip.vehicleId,
            driverId: trip.driverId,
            customerId: customer.id,
            timestamp,
            amount: input.cashAmount,
            method: 'cash',
            verificationStatus: 'cash_expected',
            referenceNote: 'Old Udhaar recovery (cash)',
            isCollectionOnly: true,
          });
          addedLedger.push({
            id: makeId('LED'),
            customerId: customer.id,
            tripId: trip.id,
            timestamp,
            type: 'payment',
            reference: rNo,
            description: 'Collection-only Udhaar recovery (cash)',
            debit: 0,
            credit: input.cashAmount,
            runningBalance: running,
          });
        }

        if (input.upiAmount > 0) {
          const rNo = `RCP-${nextReceiptSeq++}`;
          running -= input.upiAmount;
          const isGateway = input.upiMode === 'gateway';
          addedPayments.push({
            id: makeId('PAY'),
            receiptNumber: rNo,
            idempotencyKey: `${key}_CUPI`,
            tripId: trip.id,
            vehicleId: trip.vehicleId,
            driverId: trip.driverId,
            customerId: customer.id,
            timestamp,
            amount: input.upiAmount,
            method: isGateway ? 'upi_gateway' : 'upi_direct_reported',
            verificationStatus: isGateway ? 'gateway_verified' : 'reported_unverified',
            referenceNote: isGateway
              ? `Gateway UTR AT${nextReceiptSeq}44`
              : 'Direct UPI Udhaar recovery (unverified)',
            isCollectionOnly: true,
          });
          addedLedger.push({
            id: makeId('LED'),
            customerId: customer.id,
            tripId: trip.id,
            timestamp,
            type: 'payment',
            reference: rNo,
            description: isGateway
              ? 'Collection-only Udhaar recovery (gateway UPI)'
              : 'Collection-only Udhaar recovery (reported UPI)',
            debit: 0,
            credit: input.upiAmount,
            runningBalance: running,
          });
        }

        const totalCollected = input.cashAmount + input.upiAmount;
        const newEvent: BusinessEvent = {
          id: makeId('EVT'),
          type: 'COLLECTION_RECORDED',
          timestamp,
          title: `Udhaar recovery · ${customer.name}`,
          summary: `${formatINR(totalCollected)} recovered without creating a new invoice. Closing balance now ${formatINR(running)}.`,
          impactTags: [`Udhaar -${formatINR(totalCollected)}`, 'No new invoice'],
          tripId: trip.id,
          vehicleId: trip.vehicleId,
          customerId: customer.id,
          severity: 'positive',
        };

        return {
          payments: [...addedPayments, ...state.payments],
          ledgerEntries: [...state.ledgerEntries, ...addedLedger],
          events: [newEvent, ...state.events].slice(0, 60),
          processedKeys: [...state.processedKeys, key],
          receiptSeq: nextReceiptSeq,
        };
      };

      return {
        hasStarted: false,
        activeRole: 'owner',
        ...createFreshData(),

        launchSimulation: (startRole = 'owner') => {
          set({ hasStarted: true, activeRole: startRole });
        },

        returnToLanding: () => {
          set({ hasStarted: false, isPlaying: false });
        },

        setActiveRole: (role) => set({ activeRole: role }),
        setActiveDriverTripId: (tripId) => set({ activeDriverTripId: tripId }),
        setActiveSupervisorTripId: (tripId) => set({ activeSupervisorTripId: tripId }),
        setSelectedMapVehicleId: (vehicleId) => set({ selectedMapVehicleId: vehicleId }),
        setSelectedDriverCustomerId: (customerId) => set({ selectedDriverCustomerId: customerId }),
        openDriverAtStop: (tripId, customerId) => {
          const trip = get().trips.find((t) => t.id === tripId);
          set({
            activeRole: 'driver',
            activeDriverTripId: tripId,
            selectedMapVehicleId: trip ? trip.vehicleId : 'all',
            selectedDriverCustomerId: customerId ?? null,
            inspector: null,
          });
        },
        arriveAtCustomer: (tripId, customerId) => {
          const state = get();
          const trip = state.trips.find((t) => t.id === tripId);
          const cust = CUSTOMERS.find((c) => c.id === customerId);
          if (!trip || !cust) return;
          const veh = VEHICLES.find((v) => v.id === trip.vehicleId);
          if (!veh) return;
          const targetProgress = getCustomerProgressOnRoute(veh, cust);
          set({
            trips: state.trips.map((t) =>
              t.id === tripId
                ? {
                    ...t,
                    status:
                      t.status === 'draft' || t.status === 'dispatched'
                        ? 'on_route'
                        : t.status,
                    routeProgress: targetProgress,
                  }
                : t
            ),
            selectedDriverCustomerId: customerId,
            selectedMapVehicleId: veh.id,
          });
          pushToast(
            `Arrived at ${cust.name}`,
            `${veh.registration} GPS pin updated on Driver & Owner maps.`,
            'positive'
          );
        },
        setPlaying: (playing) => set({ isPlaying: playing }),
        setSimSpeed: (speed) => set({ simSpeed: speed }),
        setInspector: (target) => set({ inspector: target }),
        clearToast: () => set({ toastMessage: null }),

        updateTripAssignment: (tripId, driverId, crateQty, pouchQty) => {
          set((state) => ({
            trips: state.trips.map((t) =>
              t.id === tripId && t.status === 'draft'
                ? {
                    ...t,
                    driverId,
                    loadedStock: {
                      PROD_CRATE: Math.max(0, crateQty),
                      PROD_POUCH: Math.max(0, pouchQty),
                    },
                  }
                : t
            ),
          }));
        },

        dispatchTrip: (tripId) => {
          const state = get();
          const trip = state.trips.find((t) => t.id === tripId);
          if (!trip || trip.status !== 'draft') return;
          const veh = VEHICLES.find((v) => v.id === trip.vehicleId);
          const drv = DRIVERS.find((d) => d.id === trip.driverId);
          const value = trip.loadedStock.PROD_CRATE * 85 + trip.loadedStock.PROD_POUCH * 55;
          const timestamp = formatClock(state.simMinutes);

          set({
            trips: state.trips.map((t) =>
              t.id === tripId ? { ...t, status: 'dispatched', dispatchTime: timestamp } : t
            ),
            events: [
              makeEvent({
                type: 'TRIP_DISPATCHED',
                timestamp,
                title: `Dispatched ${veh?.registration}`,
                summary: `${drv?.name} cleared plant gate with ${trip.loadedStock.PROD_CRATE} crates & ${trip.loadedStock.PROD_POUCH} bags (${formatINR(value)}).`,
                impactTags: [trip.tripCode, formatINR(value)],
                tripId: trip.id,
                vehicleId: trip.vehicleId,
                severity: 'positive',
              }),
              ...state.events,
            ].slice(0, 60),
          });
          pushToast('Dispatch confirmed', `${veh?.registration} · ${formatINR(value)} loaded`, 'positive');
        },

        dispatchAllDraftTrips: () => {
          const state = get();
          const draftTrips = state.trips.filter((t) => t.status === 'draft');
          if (draftTrips.length === 0) return;
          const timestamp = formatClock(state.simMinutes);
          const totalVal = draftTrips.reduce(
            (s, t) => s + t.loadedStock.PROD_CRATE * 85 + t.loadedStock.PROD_POUCH * 55,
            0
          );
          set({
            trips: state.trips.map((t) =>
              t.status === 'draft' ? { ...t, status: 'dispatched', dispatchTime: timestamp } : t
            ),
            events: [
              makeEvent({
                type: 'TRIP_DISPATCHED',
                timestamp,
                title: `${draftTrips.length} morning manifests confirmed`,
                summary: `Remaining fleet cleared for departure · ${formatINR(totalVal)} added to active dispatch.`,
                impactTags: [`${draftTrips.length} vehicles`, formatINR(totalVal)],
                severity: 'positive',
              }),
              ...state.events,
            ].slice(0, 60),
          });
          pushToast('All trips dispatched', `5 vehicles ready · ₹45,000 manifest confirmed`, 'positive');
        },

        startAllTrips: () => {
          const state = get();
          const timestamp = formatClock(Math.max(state.simMinutes, 9 * 60));
          set({
            simMinutes: Math.max(state.simMinutes, 9 * 60),
            currentAct: Math.max(state.currentAct, 2) as ActNumber,
            isPlaying: true,
            trips: state.trips.map((t) =>
              t.status === 'draft' || t.status === 'dispatched'
                ? { ...t, status: 'on_route', routeProgress: Math.max(t.routeProgress, 0.14), dispatchTime: t.dispatchTime || timestamp }
                : t
            ),
            events: [
              makeEvent({
                type: 'TRIP_STARTED',
                timestamp,
                title: 'All 5 vehicles on the road',
                summary: 'East, North-East, West, North-West & South Raipur corridors are now active.',
                impactTags: ['5 routes live', '140 planned stops'],
                severity: 'normal',
              }),
              ...state.events,
            ].slice(0, 60),
          });
          pushToast('Fleet on the road', 'All 5 delivery vans departed the Raipur plant.', 'positive');
        },

        toggleTripOffline: (tripId) => {
          const state = get();
          const trip = state.trips.find((t) => t.id === tripId);
          if (!trip) return;
          const nextOffline = !trip.isOffline;
          set({
            trips: state.trips.map((t) =>
              t.id === tripId ? { ...t, isOffline: nextOffline } : t
            ),
          });
          pushToast(
            nextOffline ? 'Driver connectivity lost' : 'Driver back online',
            nextOffline
              ? 'New deliveries will be saved locally to the offline queue.'
              : 'Ready to sync any queued transactions.',
            nextOffline ? 'warning' : 'positive'
          );
        },

        toggleTripGpsDeviation: (tripId) => {
          set((state) => ({
            trips: state.trips.map((t) =>
              t.id === tripId ? { ...t, forceNextGpsDeviation: !t.forceNextGpsDeviation } : t
            ),
          }));
        },

        confirmDelivery: (input) => {
          const state = get();
          const key = input.idempotencyKey ?? makeId('KEY');

          if (state.processedKeys.includes(key)) {
            const timestamp = formatClock(state.simMinutes);
            set({
              events: [
                makeEvent({
                  type: 'DUPLICATE_SYNC_IGNORED',
                  timestamp,
                  title: 'Duplicate invoice retry blocked',
                  summary: `Idempotency key ${key.slice(-8)} was already accepted. No duplicate invoice or stock deduction occurred.`,
                  impactTags: ['Idempotent', '0 duplicate debit'],
                  tripId: input.tripId,
                  customerId: input.customerId,
                  severity: 'warning',
                }),
                ...state.events,
              ].slice(0, 60),
            });
            pushToast('Duplicate sync blocked', 'Existing invoice preserved — no double billing.', 'warning');
            return { ok: true, status: 'duplicate', message: 'Duplicate sync safely ignored.' };
          }

          const trip = state.trips.find((t) => t.id === input.tripId);
          const customer = CUSTOMERS.find((c) => c.id === input.customerId);
          if (!trip || !customer) {
            return { ok: false, status: 'error', message: 'Invalid trip or customer.' };
          }

          if (input.crateQty <= 0 && input.pouchQty <= 0) {
            return { ok: false, status: 'error', message: 'Add at least 1 crate or pouch bag.' };
          }

          const availCrates =
            trip.loadedStock.PROD_CRATE -
            trip.soldStock.PROD_CRATE -
            trip.freeStock.PROD_CRATE -
            trip.damagedStock.PROD_CRATE;
          const availPouches =
            trip.loadedStock.PROD_POUCH -
            trip.soldStock.PROD_POUCH -
            trip.freeStock.PROD_POUCH -
            trip.damagedStock.PROD_POUCH;
          const neededFree =
            input.freeCrateQty !== undefined
              ? input.freeCrateQty
              : input.applyScheme && input.crateQty >= 10
                ? Math.floor(input.crateQty / 10)
                : 0;

          if (!input.fromOfflineSync && input.crateQty + neededFree > availCrates) {
            pushToast('Insufficient crate stock', `Only ${availCrates} crates left on this van.`, 'warning');
            return { ok: false, status: 'error', message: `Only ${availCrates} crates left on van.` };
          }
          if (!input.fromOfflineSync && input.pouchQty > availPouches) {
            pushToast('Insufficient pouch stock', `Only ${availPouches} pouch bags left on this van.`, 'warning');
            return { ok: false, status: 'error', message: `Only ${availPouches} pouch bags left on van.` };
          }

          const cratePrice = getUnitPrice('PROD_CRATE', customer);
          const pouchPrice = getUnitPrice('PROD_POUCH', customer);
          const totalAmount = input.crateQty * cratePrice + input.pouchQty * pouchPrice;

          if (input.forceOffline || trip.isOffline) {
            const timestamp = formatClock(state.simMinutes);
            const queued: QueuedOfflineAction = {
              id: makeId('Q'),
              idempotencyKey: key,
              kind: 'delivery',
              tripId: input.tripId,
              customerId: input.customerId,
              timestamp,
              summary: `${customer.name} · ${input.crateQty} crates${input.pouchQty > 0 ? `, ${input.pouchQty} pouch` : ''}`,
              amount: totalAmount,
              payload: {
                crateQty: input.crateQty,
                pouchQty: input.pouchQty,
                freeCrateQty: input.freeCrateQty,
                applyScheme: input.applyScheme,
                cashAmount: input.cashAmount,
                upiAmount: input.upiAmount,
                upiMode: input.upiMode,
                forceGpsDeviation: input.forceGpsDeviation,
              },
            };
            set({
              offlineQueue: [queued, ...state.offlineQueue],
              events: [
                makeEvent({
                  type: 'OFFLINE_QUEUED',
                  timestamp,
                  title: 'Saved locally (offline queue)',
                  summary: `${customer.name} delivery (${formatINR(totalAmount)}) queued on driver device pending signal.`,
                  impactTags: ['Offline saved', `Queue: ${state.offlineQueue.length + 1}`],
                  tripId: trip.id,
                  vehicleId: trip.vehicleId,
                  customerId: customer.id,
                  severity: 'warning',
                }),
                ...state.events,
              ].slice(0, 60),
            });
            pushToast('Saved offline', `${customer.name} queued locally on driver phone.`, 'warning');
            return { ok: true, status: 'queued', message: 'Saved to offline sync queue.' };
          }

          const { _toast, ...patch } = applyCommittedDelivery(state, input, key);
          set(patch);
          if (_toast) {
            pushToast(_toast.title, _toast.detail, _toast.tone);
          }
          return { ok: true, status: 'committed', message: 'Delivery committed across all views.' };
        },

        recordCollectionOnly: (input) => {
          const state = get();
          const key = input.idempotencyKey ?? makeId('CKEY');
          if (state.processedKeys.includes(key)) {
            return { ok: true, status: 'duplicate', message: 'Already processed.' };
          }
          const trip = state.trips.find((t) => t.id === input.tripId);
          const customer = CUSTOMERS.find((c) => c.id === input.customerId);
          if (!trip || !customer) return { ok: false, status: 'error', message: 'Invalid selection.' };

          const total = input.cashAmount + input.upiAmount;
          if (total <= 0) return { ok: false, status: 'error', message: 'Enter a collection amount.' };

          if (input.forceOffline || trip.isOffline) {
            const timestamp = formatClock(state.simMinutes);
            const queued: QueuedOfflineAction = {
              id: makeId('Q'),
              idempotencyKey: key,
              kind: 'collection',
              tripId: input.tripId,
              customerId: input.customerId,
              timestamp,
              summary: `Udhaar recovery · ${customer.name}`,
              amount: total,
              payload: {
                cashAmount: input.cashAmount,
                upiAmount: input.upiAmount,
                upiMode: input.upiMode,
              },
            };
            set({ offlineQueue: [queued, ...state.offlineQueue] });
            pushToast('Collection queued offline', `${customer.name} · ${formatINR(total)} saved locally`, 'warning');
            return { ok: true, status: 'queued', message: 'Queued offline.' };
          }

          const patch = applyCommittedCollection(state, input, key);
          set(patch);
          pushToast('Udhaar recovered', `${customer.name} paid ${formatINR(total)} — no new invoice created.`, 'positive');
          return { ok: true, status: 'committed', message: 'Collection recorded.' };
        },

        syncOfflineQueue: (tripId) => {
          const state = get();
          const toSync = state.offlineQueue.filter((q) => !tripId || q.tripId === tripId);
          if (toSync.length === 0) return;

          // Bring affected trips back online first
          set((s) => ({
            trips: s.trips.map((t) =>
              toSync.some((q) => q.tripId === t.id) ? { ...t, isOffline: false } : t
            ),
            offlineQueue: s.offlineQueue.filter((q) => !toSync.some((item) => item.id === q.id)),
          }));

          for (const item of [...toSync].reverse()) {
            const current = get();
            if (item.kind === 'delivery') {
              const { _toast, ...patch } = applyCommittedDelivery(
                current,
                {
                  tripId: item.tripId,
                  customerId: item.customerId,
                  crateQty: item.payload.crateQty ?? 0,
                  pouchQty: item.payload.pouchQty ?? 0,
                  freeCrateQty: item.payload.freeCrateQty,
                  applyScheme: item.payload.applyScheme,
                  cashAmount: item.payload.cashAmount,
                  upiAmount: item.payload.upiAmount,
                  upiMode: item.payload.upiMode,
                  forceGpsDeviation: item.payload.forceGpsDeviation,
                  fromOfflineSync: true,
                },
                item.idempotencyKey
              );
              set(patch);
            } else {
              const patch = applyCommittedCollection(
                current,
                {
                  tripId: item.tripId,
                  customerId: item.customerId,
                  cashAmount: item.payload.cashAmount,
                  upiAmount: item.payload.upiAmount,
                  upiMode: item.payload.upiMode,
                  fromOfflineSync: true,
                },
                item.idempotencyKey
              );
              set(patch);
            }
          }

          const ts = formatClock(get().simMinutes);
          set((s) => ({
            events: [
              makeEvent({
                type: 'OFFLINE_SYNCED',
                timestamp: ts,
                title: `Synced ${toSync.length} offline record${toSync.length === 1 ? '' : 's'}`,
                summary: 'All locally queued deliveries and payments posted atomically to Owner & Ledger.',
                impactTags: [`${toSync.length} synced`, 'Queue empty'],
                severity: 'positive',
              }),
              ...s.events,
            ].slice(0, 60),
          }));
          pushToast('Offline queue synced', `${toSync.length} item${toSync.length === 1 ? '' : 's'} posted to shared ledger.`, 'positive');
        },

        retryDuplicateSync: (invoiceId) => {
          const state = get();
          const target = invoiceId
            ? state.invoices.find((i) => i.id === invoiceId)
            : state.invoices[0];
          if (!target) {
            // Create one first so duplicate retry can always be demonstrated
            get().confirmDelivery({
              tripId: 'TRIP_1',
              customerId: 'CUST_1',
              crateQty: 2,
              pouchQty: 0,
              cashAmount: 170,
              upiAmount: 0,
              upiMode: 'reported',
            });
            const created = get().invoices[0];
            if (!created) return;
            get().confirmDelivery({
              tripId: created.tripId,
              customerId: created.customerId,
              crateQty: 2,
              pouchQty: 0,
              cashAmount: 170,
              upiAmount: 0,
              upiMode: 'reported',
              idempotencyKey: created.idempotencyKey,
            });
            return;
          }

          get().confirmDelivery({
            tripId: target.tripId,
            customerId: target.customerId,
            crateQty: target.lines[0]?.qty ?? 1,
            pouchQty: target.lines[1]?.qty ?? 0,
            cashAmount: target.totalAmount,
            upiAmount: 0,
            upiMode: 'reported',
            idempotencyKey: target.idempotencyKey,
          });
        },

        declareDriverEndTrip: (tripId, cashCount) => {
          const state = get();
          const timestamp = formatClock(Math.max(state.simMinutes, 16 * 60 + 45));
          const trip = state.trips.find((t) => t.id === tripId);
          if (!trip) return;
          const veh = VEHICLES.find((v) => v.id === trip.vehicleId);
          set({
            trips: state.trips.map((t) =>
              t.id === tripId
                ? {
                    ...t,
                    status: t.status === 'settled' ? 'settled' : 'returning',
                    driverDeclaredEndTrip: true,
                    cashSubmitted: cashCount,
                    routeProgress: 1,
                  }
                : t
            ),
            events: [
              makeEvent({
                type: 'RETURN_RECORDED',
                timestamp,
                title: `End-trip declared · ${veh?.registration}`,
                summary: `Driver reported ${formatINR(cashCount)} cash ready for supervisor hand-over.`,
                impactTags: ['Ready for check-in', formatINR(cashCount)],
                tripId,
                vehicleId: trip.vehicleId,
                severity: 'normal',
              }),
              ...state.events,
            ].slice(0, 60),
          });
          pushToast('End-trip declared', `${veh?.registration} awaiting supervisor reconciliation.`, 'neutral');
        },

        recordVehicleReturn: (input) => {
          const state = get();
          const trip = state.trips.find((t) => t.id === input.tripId);
          if (!trip) return;
          const veh = VEHICLES.find((v) => v.id === trip.vehicleId);
          const timestamp = formatClock(state.simMinutes);

          const updatedTrip: Trip = {
            ...trip,
            status: 'returned',
            routeProgress: 1,
            damagedStock: {
              PROD_CRATE: Math.max(0, input.damagedCrates),
              PROD_POUCH: Math.max(0, input.damagedPouches),
            },
            returnedStock: {
              PROD_CRATE: Math.max(0, input.returnedCrates),
              PROD_POUCH: Math.max(0, input.returnedPouches),
            },
            cashSubmitted: Math.max(0, input.cashSubmitted),
          };

          const stockRec = calculateStockReconciliation(updatedTrip);
          const cashRec = calculateCashReconciliation(updatedTrip.id, updatedTrip, state.payments);

          // Remove old unresolved stock/cash alerts for this trip to recalculate cleanly
          const preservedAlerts = state.alerts.filter(
            (a) =>
              !(
                a.tripId === trip.id &&
                (a.category === 'stock' || a.category === 'cash') &&
                a.status === 'open'
              )
          );

          const newAlerts: AlertException[] = [];
          const newEvents: BusinessEvent[] = [
            {
              id: makeId('EVT'),
              type: 'RETURN_RECORDED',
              timestamp,
              title: `Return check-in · ${veh?.registration}`,
              summary: `Returned ${input.returnedCrates} crates & ${input.returnedPouches} bags · Cash submitted ${formatINR(input.cashSubmitted)}.`,
              impactTags: [
                stockRec.isBalanced ? 'Stock balanced' : `Variance ${stockRec.totalVarianceUnits} units`,
                cashRec.isBalanced ? 'Cash matched' : `Cash ${formatINR(cashRec.variance)}`,
              ],
              tripId: trip.id,
              vehicleId: trip.vehicleId,
              severity:
                !stockRec.isBalanced || !cashRec.isBalanced ? 'critical' : 'positive',
            },
          ];

          if (!stockRec.isBalanced) {
            newAlerts.push({
              id: makeId('ALT'),
              category: 'stock',
              severity: 'critical',
              title: 'Stock mismatch detected',
              description: `${veh?.registration} returned ${input.returnedCrates} crates (expected ${stockRec.crates.expectedReturn}) and ${input.returnedPouches} bags (expected ${stockRec.pouches.expectedReturn}). Unexplained variance: ${stockRec.totalVarianceUnits} units (${formatINR(stockRec.varianceValue)}).`,
              timestamp,
              tripId: trip.id,
              vehicleId: trip.vehicleId,
              metricLabel: `${stockRec.totalVarianceUnits > 0 ? '-' : '+'}${Math.abs(stockRec.totalVarianceUnits)} units`,
              status: 'open',
            });
            newEvents.push({
              id: makeId('EVT'),
              type: 'STOCK_MISMATCH_DETECTED',
              timestamp,
              title: `Stock mismatch · ${veh?.registration}`,
              summary: `Unexplained difference of ${stockRec.totalVarianceUnits} units (${formatINR(stockRec.varianceValue)}) flagged before settlement.`,
              impactTags: ['Hold settlement', `${formatINR(stockRec.varianceValue)} gap`],
              tripId: trip.id,
              vehicleId: trip.vehicleId,
              severity: 'critical',
            });
          }

          if (!cashRec.isBalanced) {
            newAlerts.push({
              id: makeId('ALT'),
              category: 'cash',
              severity: 'critical',
              title: 'Cash discrepancy detected',
              description: `Expected cash from accepted receipts is ${formatINR(cashRec.expectedCash)}, but driver submitted ${formatINR(input.cashSubmitted)}. Variance: ${formatINR(cashRec.variance)}.`,
              timestamp,
              tripId: trip.id,
              vehicleId: trip.vehicleId,
              metricLabel: formatINR(cashRec.variance),
              status: 'open',
            });
            newEvents.push({
              id: makeId('EVT'),
              type: 'CASH_DISCREPANCY_DETECTED',
              timestamp,
              title: `Cash discrepancy · ${veh?.registration}`,
              summary: `Submitted ${formatINR(input.cashSubmitted)} vs expected ${formatINR(cashRec.expectedCash)} (${formatINR(cashRec.variance)}).`,
              impactTags: ['Settlement blocked', formatINR(cashRec.variance)],
              tripId: trip.id,
              vehicleId: trip.vehicleId,
              severity: 'critical',
            });
          }

          set({
            trips: state.trips.map((t) => (t.id === trip.id ? updatedTrip : t)),
            alerts: [...newAlerts, ...preservedAlerts],
            events: [...newEvents, ...state.events].slice(0, 60),
          });

          if (!stockRec.isBalanced || !cashRec.isBalanced) {
            pushToast(
              'Discrepancy detected',
              `${veh?.registration}: inspect variance before settlement approval.`,
              'critical'
            );
          } else {
            pushToast(
              'Return balanced',
              `${veh?.registration} stock & cash reconcile cleanly.`,
              'positive'
            );
          }
        },

        verifyUpiPayment: (paymentId) => {
          const state = get();
          const payment = state.payments.find((p) => p.id === paymentId);
          if (!payment || payment.verificationStatus !== 'reported_unverified') return;
          const timestamp = formatClock(state.simMinutes);

          set({
            payments: state.payments.map((p) =>
              p.id === paymentId
                ? {
                    ...p,
                    method: 'upi_gateway',
                    verificationStatus: 'gateway_verified',
                    referenceNote: `Matched bank statement · UTR AT${Math.floor(100000 + payment.amount * 17)}`,
                  }
                : p
            ),
            events: [
              makeEvent({
                type: 'UPI_VERIFIED',
                timestamp,
                title: `UPI verified · ${payment.receiptNumber}`,
                summary: `${formatINR(payment.amount)} moved from driver-reported to gateway-verified.`,
                impactTags: ['Bank matched', formatINR(payment.amount)],
                tripId: payment.tripId,
                customerId: payment.customerId,
                severity: 'positive',
              }),
              ...state.events,
            ].slice(0, 60),
          });
          pushToast('UPI verified', `${payment.receiptNumber} (${formatINR(payment.amount)}) confirmed.`, 'positive');
        },

        matchUnmatchedBankEntry: (bankId) => {
          const state = get();
          const entry = state.unmatchedBankEntries.find((b) => b.id === bankId);
          if (!entry || entry.status === 'matched') return;
          set({
            unmatchedBankEntries: state.unmatchedBankEntries.map((b) =>
              b.id === bankId ? { ...b, status: 'matched' } : b
            ),
          });
          pushToast('Bank credit reconciled', `UTR ${entry.utrRef} (${formatINR(entry.amount)}) cleared.`, 'positive');
        },

        resolveAlert: (alertId, note) => {
          set((state) => ({
            alerts: state.alerts.map((a) =>
              a.id === alertId ? { ...a, status: 'resolved', resolutionNote: note || 'Reviewed by supervisor' } : a
            ),
          }));
          pushToast('Alert resolved', note || 'Marked reviewed and resolved.', 'positive');
        },

        approveSettlement: (tripId) => {
          const state = get();
          const trip = state.trips.find((t) => t.id === tripId);
          if (!trip) return;
          const veh = VEHICLES.find((v) => v.id === trip.vehicleId);
          const timestamp = formatClock(state.simMinutes);
          set({
            trips: state.trips.map((t) =>
              t.id === tripId ? { ...t, status: 'settled', settledAt: timestamp, holdReason: undefined } : t
            ),
            events: [
              makeEvent({
                type: 'SETTLEMENT_APPROVED',
                timestamp,
                title: `Settlement approved · ${veh?.registration}`,
                summary: `Trip ${trip.tripCode} closed cleanly and locked into the day ledger.`,
                impactTags: ['Settled', trip.tripCode],
                tripId,
                vehicleId: trip.vehicleId,
                severity: 'positive',
              }),
              ...state.events,
            ].slice(0, 60),
          });
          pushToast('Settlement approved', `${veh?.registration} closed cleanly.`, 'positive');
        },

        holdSettlement: (tripId, reason) => {
          const state = get();
          const trip = state.trips.find((t) => t.id === tripId);
          if (!trip) return;
          const veh = VEHICLES.find((v) => v.id === trip.vehicleId);
          const timestamp = formatClock(state.simMinutes);
          set({
            trips: state.trips.map((t) =>
              t.id === tripId ? { ...t, status: 'held', holdReason: reason } : t
            ),
            events: [
              makeEvent({
                type: 'SETTLEMENT_HELD',
                timestamp,
                title: `Settlement held · ${veh?.registration}`,
                summary: reason,
                impactTags: ['On hold', 'Pending review'],
                tripId,
                vehicleId: trip.vehicleId,
                severity: 'critical',
              }),
              ...state.events,
            ].slice(0, 60),
          });
          pushToast('Settlement held', `${veh?.registration} flagged for investigation.`, 'warning');
        },

        tickSimulation: () => {
          const state = get();
          if (!state.isPlaying) return;
          const stepMins = state.simSpeed === 4 ? 12 : 4;
          const nextMins = Math.min(18 * 60, state.simMinutes + stepMins);
          const nextAct = actFromMinutes(nextMins);

          const driverSpeedFactors = [1.0, 0.78, 1.18, 0.88, 0.96];
          const updatedTrips = state.trips.map((t, idx) => {
            if (t.status === 'on_route' && t.routeProgress < 0.96) {
              const baseDelta = state.simSpeed === 4 ? 0.032 : 0.012;
              const delta = baseDelta * (driverSpeedFactors[idx] ?? 1);
              const progress = Math.min(0.96, t.routeProgress + delta);
              const stops = Math.max(t.completedStops, Math.floor(progress * t.plannedStops));
              return { ...t, routeProgress: progress, completedStops: Math.min(t.plannedStops, stops) };
            }
            return t;
          });

          set({
            simMinutes: nextMins,
            currentAct: nextAct,
            trips: updatedTrips,
            isPlaying: nextMins < 18 * 60 ? state.isPlaying : false,
          });
        },

        jumpToAct: (act) => {
          const actDef = ACTS.find((a) => a.number === act)!;
          const fresh = createFreshData();
          set({
            ...fresh,
            hasStarted: true,
            currentAct: act,
            simMinutes: actDef.minutesFromMidnight,
            activeRole: actDef.recommendedRole,
          });

          if (act === 1) {
            pushToast('Act 01 — Morning Dispatch', 'Confirm remaining vehicle manifests and depart the plant.', 'neutral');
            return;
          }

          // Act >= 2: Dispatch all & depart
          get().dispatchAllDraftTrips();
          set((s) => ({
            simMinutes: actDef.minutesFromMidnight,
            currentAct: act,
            isPlaying: false,
            trips: s.trips.map((t) => ({
              ...t,
              status: 'on_route',
              routeProgress: act === 2 ? 0.36 : act === 3 ? 0.56 : act === 4 ? 0.72 : 1,
              completedStops: act === 2 ? 9 : act === 3 ? 14 : act === 4 ? 19 : 28,
            })),
          }));

          if (act === 2) {
            set({ activeRole: 'owner' });
            pushToast('Act 02 — Fleet on the Road', 'All 5 vehicles are active across Raipur corridors.', 'neutral');
            return;
          }

          // Act >= 3: Realistic deliveries across routes
          const seedDeliveries: ConfirmDeliveryInput[] = [
            { tripId: 'TRIP_1', customerId: 'CUST_1', crateQty: 8, pouchQty: 4, cashAmount: 900, upiAmount: 0, upiMode: 'reported' },
            { tripId: 'TRIP_1', customerId: 'CUST_2', crateQty: 12, pouchQty: 6, cashAmount: 700, upiAmount: 614, upiMode: 'gateway' },
            { tripId: 'TRIP_2', customerId: 'CUST_4', crateQty: 10, pouchQty: 5, cashAmount: 650, upiAmount: 475, upiMode: 'reported' },
            { tripId: 'TRIP_2', customerId: 'CUST_5', crateQty: 15, pouchQty: 8, cashAmount: 800, upiAmount: 500, upiMode: 'gateway' },
            { tripId: 'TRIP_3', customerId: 'CUST_7', crateQty: 9, pouchQty: 4, cashAmount: 550, upiAmount: 435, upiMode: 'reported' },
            { tripId: 'TRIP_4', customerId: 'CUST_10', crateQty: 14, pouchQty: 6, cashAmount: 0, upiAmount: 0, upiMode: 'reported' }, // credit-only
            { tripId: 'TRIP_5', customerId: 'CUST_14', crateQty: 11, pouchQty: 6, cashAmount: 900, upiAmount: 365, upiMode: 'gateway' },
          ];
          for (const d of seedDeliveries) {
            get().confirmDelivery(d);
          }

          if (act === 3) {
            set({ activeRole: 'driver', currentAct: 3, simMinutes: actDef.minutesFromMidnight });
            pushToast('Act 03 — Shop Delivery & Billing', 'Operate the Driver phone to add another delivery live.', 'positive');
            return;
          }

          // Act >= 4: Udhaar recovery, GPS review alert, unmatched bank entry & offline item
          get().recordCollectionOnly({
            tripId: 'TRIP_2',
            customerId: 'CUST_5',
            cashAmount: 1200,
            upiAmount: 0,
            upiMode: 'reported',
          });
          get().recordCollectionOnly({
            tripId: 'TRIP_1',
            customerId: 'CUST_1',
            cashAmount: 0,
            upiAmount: 850,
            upiMode: 'reported',
          });
          get().confirmDelivery({
            tripId: 'TRIP_3',
            customerId: 'CUST_8',
            crateQty: 6,
            pouchQty: 3,
            cashAmount: 675,
            upiAmount: 0,
            upiMode: 'reported',
            forceGpsDeviation: true,
          });
          get().confirmDelivery({
            tripId: 'TRIP_4',
            customerId: 'CUST_11',
            crateQty: 5,
            pouchQty: 2,
            cashAmount: 535,
            upiAmount: 0,
            upiMode: 'reported',
            forceOffline: true,
          });

          set((s) => ({
            unmatchedBankEntries: [
              {
                id: 'BANK_1',
                timestamp: '11:48 AM',
                utrRef: '635819204412',
                amount: 610,
                senderHint: 'UPI · Unknown Payer (K. Thakur?)',
                status: 'unmatched' as const,
              },
            ],
            events: [
              makeEvent({
                type: 'BANK_ENTRY_UNMATCHED',
                timestamp: '11:48 AM',
                title: 'Unmatched bank UPI credit',
                summary: '₹610 received in bank (UTR 635819204412) with no linked driver receipt yet.',
                impactTags: ['Unmatched', '₹610 credit'],
                severity: 'warning',
              }),
              ...s.events,
            ].slice(0, 60),
          }));

          if (act === 4) {
            set({ activeRole: 'owner', currentAct: 4, simMinutes: actDef.minutesFromMidnight });
            pushToast('Act 04 — Money & Udhaar', 'Cash, reported UPI, verified UPI & credit recovery are separated.', 'neutral');
            return;
          }

          // Act >= 5: Returns with Moment 1 (stock mismatch on V2) and Moment 3 (cash shortfall on V1)
          get().syncOfflineQueue('TRIP_4');
          const afterSync = get();

          // Clean return for V5
          const t5 = afterSync.trips.find((t) => t.id === 'TRIP_5')!;
          const c5 = calculateCashReconciliation('TRIP_5', t5, afterSync.payments);
          const s5 = calculateStockReconciliation(t5);
          get().recordVehicleReturn({
            tripId: 'TRIP_5',
            returnedCrates: s5.crates.expectedReturn,
            returnedPouches: s5.pouches.expectedReturn,
            damagedCrates: 0,
            damagedPouches: 0,
            cashSubmitted: c5.expectedCash,
          });

          // Moment 1: Stock mismatch on V2 (1 damaged crate + 3 unexplained missing crates = ₹255 gap)
          const t2 = get().trips.find((t) => t.id === 'TRIP_2')!;
          const c2 = calculateCashReconciliation('TRIP_2', t2, get().payments);
          const s2 = calculateStockReconciliation(t2);
          const damagedOnV2 = 1;
          get().recordVehicleReturn({
            tripId: 'TRIP_2',
            returnedCrates: Math.max(0, s2.crates.expectedReturn - damagedOnV2 - 3),
            returnedPouches: s2.pouches.expectedReturn,
            damagedCrates: damagedOnV2,
            damagedPouches: 0,
            cashSubmitted: c2.expectedCash,
          });

          // Moment 3: Cash discrepancy on V1 (₹350 short)
          const t1 = get().trips.find((t) => t.id === 'TRIP_1')!;
          const c1 = calculateCashReconciliation('TRIP_1', t1, get().payments);
          const s1 = calculateStockReconciliation(t1);
          get().recordVehicleReturn({
            tripId: 'TRIP_1',
            returnedCrates: s1.crates.expectedReturn,
            returnedPouches: s1.pouches.expectedReturn,
            damagedCrates: 0,
            damagedPouches: 0,
            cashSubmitted: Math.max(0, c1.expectedCash - 350),
          });

          if (act === 5) {
            set({
              activeRole: 'supervisor',
              activeSupervisorTripId: 'TRIP_2',
              currentAct: 5,
              simMinutes: actDef.minutesFromMidnight,
            });
            pushToast('Act 05 — Return & Reconciliation', 'Inspect 3 missing crates on V2 and ₹350 cash shortfall on V1.', 'warning');
            return;
          }

          // Act 6: Owner's final report (approve V5, hold V1 & V2)
          get().approveSettlement('TRIP_5');
          get().holdSettlement('TRIP_2', 'Pending review of 3 missing 1L crates.');
          get().holdSettlement('TRIP_1', 'Cash submitted ₹350 below expected collections.');
          set({ activeRole: 'owner', currentAct: 6, simMinutes: actDef.minutesFromMidnight });
          pushToast("Act 06 — Owner's Final Report", 'Full business-day summary ready for review.', 'neutral');
        },

        triggerScenario: (scenarioId) => {
          const state = get();
          if (state.trips.every((t) => t.status === 'draft')) {
            state.dispatchAllDraftTrips();
          }

          switch (scenarioId) {
            case 'successful_delivery': {
              get().confirmDelivery({
                tripId: 'TRIP_1',
                customerId: 'CUST_1',
                crateQty: 2,
                pouchQty: 0,
                cashAmount: 170,
                upiAmount: 0,
                upiMode: 'reported',
              });
              break;
            }
            case 'partial_payment': {
              get().confirmDelivery({
                tripId: 'TRIP_2',
                customerId: 'CUST_4',
                crateQty: 6,
                pouchQty: 0,
                cashAmount: 300,
                upiAmount: 0,
                upiMode: 'reported',
              });
              break;
            }
            case 'credit_only': {
              get().confirmDelivery({
                tripId: 'TRIP_4',
                customerId: 'CUST_10',
                crateQty: 10,
                pouchQty: 0,
                cashAmount: 0,
                upiAmount: 0,
                upiMode: 'reported',
              });
              break;
            }
            case 'collection_only': {
              get().recordCollectionOnly({
                tripId: 'TRIP_2',
                customerId: 'CUST_5',
                cashAmount: 1200,
                upiAmount: 0,
                upiMode: 'reported',
              });
              break;
            }
            case 'offline_queue': {
              get().confirmDelivery({
                tripId: 'TRIP_3',
                customerId: 'CUST_9',
                crateQty: 4,
                pouchQty: 2,
                cashAmount: 450,
                upiAmount: 0,
                upiMode: 'reported',
                forceOffline: true,
              });
              set({ activeRole: 'driver', activeDriverTripId: 'TRIP_3' });
              break;
            }
            case 'duplicate_sync': {
              get().retryDuplicateSync();
              break;
            }
            case 'gps_deviation': {
              get().confirmDelivery({
                tripId: 'TRIP_3',
                customerId: 'CUST_8',
                crateQty: 3,
                pouchQty: 1,
                cashAmount: 310,
                upiAmount: 0,
                upiMode: 'reported',
                forceGpsDeviation: true,
              });
              set({ activeRole: 'owner' });
              break;
            }
            case 'stock_mismatch': {
              const t = get().trips.find((tr) => tr.id === 'TRIP_2')!;
              const sRec = calculateStockReconciliation(t);
              const cRec = calculateCashReconciliation('TRIP_2', t, get().payments);
              get().recordVehicleReturn({
                tripId: 'TRIP_2',
                returnedCrates: Math.max(0, sRec.crates.expectedReturn - 3),
                returnedPouches: sRec.pouches.expectedReturn,
                damagedCrates: t.damagedStock.PROD_CRATE,
                damagedPouches: t.damagedStock.PROD_POUCH,
                cashSubmitted: cRec.expectedCash,
              });
              set({ activeRole: 'supervisor', activeSupervisorTripId: 'TRIP_2' });
              break;
            }
            case 'cash_discrepancy': {
              const t = get().trips.find((tr) => tr.id === 'TRIP_1')!;
              if (get().payments.filter((p) => p.tripId === 'TRIP_1' && p.method === 'cash').length === 0) {
                get().confirmDelivery({
                  tripId: 'TRIP_1',
                  customerId: 'CUST_2',
                  crateQty: 10,
                  pouchQty: 0,
                  cashAmount: 820,
                  upiAmount: 0,
                  upiMode: 'reported',
                });
              }
              const latestT = get().trips.find((tr) => tr.id === 'TRIP_1')!;
              const sRec = calculateStockReconciliation(latestT);
              const cRec = calculateCashReconciliation('TRIP_1', latestT, get().payments);
              get().recordVehicleReturn({
                tripId: 'TRIP_1',
                returnedCrates: sRec.crates.expectedReturn,
                returnedPouches: sRec.pouches.expectedReturn,
                damagedCrates: latestT.damagedStock.PROD_CRATE,
                damagedPouches: latestT.damagedStock.PROD_POUCH,
                cashSubmitted: Math.max(0, cRec.expectedCash - 350),
              });
              set({ activeRole: 'supervisor', activeSupervisorTripId: 'TRIP_1' });
              break;
            }
          }
        },

        resetSimulation: () => {
          set({
            ...createFreshData(),
            hasStarted: true,
          });
          pushToast('Simulation reset', 'Fresh morning state loaded at 08:00 AM.', 'neutral');
        },
      };
    },
    {
      name: 'aquatrack_cg_sim_v1',
      partialize: (state) => ({
        hasStarted: state.hasStarted,
        activeRole: state.activeRole,
        currentAct: state.currentAct,
        simMinutes: state.simMinutes,
        simSpeed: state.simSpeed,
        activeDriverTripId: state.activeDriverTripId,
        activeSupervisorTripId: state.activeSupervisorTripId,
        selectedMapVehicleId: state.selectedMapVehicleId,
        trips: state.trips,
        invoices: state.invoices,
        payments: state.payments,
        unmatchedBankEntries: state.unmatchedBankEntries,
        ledgerEntries: state.ledgerEntries,
        gpsRecords: state.gpsRecords,
        alerts: state.alerts,
        events: state.events,
        offlineQueue: state.offlineQueue,
        processedKeys: state.processedKeys,
        invoiceSeq: state.invoiceSeq,
        receiptSeq: state.receiptSeq,
      }),
    }
  )
);
