import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CloudOff,
  Coins,
  MapPin,
  Navigation,
  Package,
  RefreshCw,
  ShieldAlert,
  Store,
  Truck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  CUSTOMERS,
  DELIVERY_SCENE_IMAGE,
  DRIVERS,
  VEHICLES,
} from '../../data/demoData';
import {
  calculateAvailableStock,
  calculateCashReconciliation,
  calculateCustomerLedgerSummary,
  formatClock,
  formatINR,
  getCustomerStopState,
  getUnitPrice,
} from '../../engine/calculations';
import { useSimulationStore } from '../../store/simulationStore';
import { DriverMiniMap } from './DriverMiniMap';

type DriverScreen =
  | 'trip'
  | 'map'
  | 'manifest'
  | 'stock'
  | 'shops'
  | 'billing'
  | 'payment'
  | 'udhaar'
  | 'offline'
  | 'end_trip';

export function DriverPhone() {
  const {
    trips,
    activeDriverTripId,
    setActiveDriverTripId,
    simMinutes,
    ledgerEntries,
    invoices,
    payments,
    gpsRecords,
    offlineQueue,
    events,
    selectedDriverCustomerId,
    setSelectedDriverCustomerId,
    setSelectedMapVehicleId,
    arriveAtCustomer,
    toggleTripOffline,
    toggleTripGpsDeviation,
    confirmDelivery,
    recordCollectionOnly,
    syncOfflineQueue,
    retryDuplicateSync,
    declareDriverEndTrip,
    setActiveRole,
    setInspector,
  } = useSimulationStore();

  const trip = trips.find((t) => t.id === activeDriverTripId) ?? trips[0];
  const vehicle = VEHICLES.find((v) => v.id === trip.vehicleId)!;
  const driver = DRIVERS.find((d) => d.id === trip.driverId)!;
  const routeCustomers = CUSTOMERS.filter((c) => c.vehicleId === vehicle.id);

  const [screen, setScreen] = useState<DriverScreen>('trip');
  const [selectedCustomerId, setSelectedCustomerId] = useState(routeCustomers[0]?.id ?? 'CUST_1');
  const [crateQty, setCrateQty] = useState(2);
  const [pouchQty, setPouchQty] = useState(0);
  const [applyScheme, setApplyScheme] = useState(false);
  const [cashAmount, setCashAmount] = useState('170');
  const [upiAmount, setUpiAmount] = useState('0');
  const [upiMode, setUpiMode] = useState<'reported' | 'gateway'>('reported');

  const [udhaarCash, setUdhaarCash] = useState('500');
  const [udhaarUpi, setUdhaarUpi] = useState('0');
  const [udhaarUpiMode, setUdhaarUpiMode] = useState<'reported' | 'gateway'>('reported');

  const cashRec = calculateCashReconciliation(trip.id, trip, payments);
  const [endTripCash, setEndTripCash] = useState(String(cashRec.expectedCash));

  const availStock = calculateAvailableStock(trip);

  useEffect(() => {
    const first = CUSTOMERS.find((c) => c.vehicleId === vehicle.id);
    if (first && !routeCustomers.some((c) => c.id === selectedCustomerId)) {
      setSelectedCustomerId(first.id);
      setApplyScheme(Boolean(first.schemeLabel?.includes('10+1')));
    }
    setCrateQty((q) => Math.min(q, availStock.PROD_CRATE));
    setPouchQty((q) => Math.min(q, availStock.PROD_POUCH));
  }, [vehicle.id, availStock.PROD_CRATE, availStock.PROD_POUCH]);

  useEffect(() => {
    setEndTripCash(String(cashRec.expectedCash));
  }, [cashRec.expectedCash, trip.id]);

  // Honor deep-link from Owner Fleet Map ("Deliver in Driver App")
  useEffect(() => {
    if (!selectedDriverCustomerId) return;
    const match = routeCustomers.find((c) => c.id === selectedDriverCustomerId);
    if (match) {
      setSelectedCustomerId(match.id);
      setApplyScheme(Boolean(match.schemeLabel?.includes('10+1')));
      setScreen('billing');
      setSelectedDriverCustomerId(null);
    }
  }, [selectedDriverCustomerId, vehicle.id]);

  const customer = CUSTOMERS.find((c) => c.id === selectedCustomerId) ?? routeCustomers[0];
  const cratePrice = getUnitPrice('PROD_CRATE', customer);
  const pouchPrice = getUnitPrice('PROD_POUCH', customer);
  const freeCrates = applyScheme && crateQty >= 10 ? Math.floor(crateQty / 10) : 0;
  const maxPaidCrates = applyScheme
    ? Math.max(0, availStock.PROD_CRATE - Math.floor(availStock.PROD_CRATE / 11))
    : availStock.PROD_CRATE;
  const billTotal = crateQty * cratePrice + pouchQty * pouchPrice;
  const customerLedger = calculateCustomerLedgerSummary(customer.id, ledgerEntries);
  const tripQueue = offlineQueue.filter((q) => q.tripId === trip.id);
  const recentDriverEvents = events
    .filter((e) => e.tripId === trip.id)
    .slice(0, 6);

  const handleGoToPayment = () => {
    setCashAmount(String(billTotal));
    setUpiAmount('0');
    setScreen('payment');
  };

  const handleConfirmDelivery = () => {
    const cAmt = Math.max(0, Number(cashAmount) || 0);
    const uAmt = Math.max(0, Number(upiAmount) || 0);
    const result = confirmDelivery({
      tripId: trip.id,
      customerId: customer.id,
      crateQty,
      pouchQty,
      freeCrateQty: freeCrates,
      applyScheme,
      cashAmount: cAmt,
      upiAmount: uAmt,
      upiMode,
    });
    if (result.ok) {
      setScreen(result.status === 'queued' ? 'offline' : 'trip');
    }
  };

  const handleConfirmUdhaarRecovery = () => {
    const cAmt = Math.max(0, Number(udhaarCash) || 0);
    const uAmt = Math.max(0, Number(udhaarUpi) || 0);
    const result = recordCollectionOnly({
      tripId: trip.id,
      customerId: customer.id,
      cashAmount: cAmt,
      upiAmount: uAmt,
      upiMode: udhaarUpiMode,
    });
    if (result.ok) {
      setScreen(result.status === 'queued' ? 'offline' : 'trip');
    }
  };

  const screenTitle: Record<DriverScreen, string> = {
    trip: "Today's Trip",
    map: 'My Route Map',
    manifest: 'Dispatch Manifest',
    stock: 'Van Stock',
    shops: 'Select Shop',
    billing: 'New Delivery Bill',
    payment: 'Collect Payment',
    udhaar: 'Recover Udhaar',
    offline: 'Offline Sync Queue',
    end_trip: 'End-Trip Handover',
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Interactive Android-style mobile simulator */}
      <div className="lg:col-span-5 flex flex-col items-center">
        {/* Driver/vehicle quick switcher above phone */}
        <div className="w-full max-w-[390px] mb-4 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#525E59]">Operating as:</span>
          <select
            value={trip.id}
            onChange={(e) => setActiveDriverTripId(e.target.value)}
            className="text-xs font-semibold bg-white border border-[#D4D0C5] rounded-lg px-3 py-1.5 text-[#141A18] focus:outline-none focus:border-[#059669] cursor-pointer"
          >
            {trips.map((t, i) => {
              const drv = DRIVERS.find((d) => d.id === t.driverId);
              return (
                <option key={t.id} value={t.id}>
                  V{i + 1} · {drv?.name}
                </option>
              );
            })}
          </select>
        </div>

        {/* Phone bezel */}
        <div className="w-full max-w-[390px] rounded-[36px] bg-[#141A18] p-3 shadow-2xl border border-[#2C3733]">
          <div className="rounded-[26px] bg-[#F7F6F2] overflow-hidden flex flex-col h-[690px]">
            {/* Android status bar */}
            <div className="px-5 py-2.5 bg-[#141A18] text-white flex items-center justify-between text-[11px] font-mono">
              <span className="tabular-nums">{formatClock(simMinutes)}</span>
              <div className="flex items-center gap-2">
                {trip.isOffline ? (
                  <span className="inline-flex items-center gap-1 text-[#FCD34D]">
                    <WifiOff className="w-3 h-3" />
                    <span>Offline</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#6EE7B7]">
                    <Wifi className="w-3 h-3" />
                    <span>4G</span>
                  </span>
                )}
              </div>
            </div>

            {/* App top bar */}
            <div className="px-4 py-3 bg-white border-b border-[#E2DFD7] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {screen !== 'trip' && (
                  <button
                    type="button"
                    onClick={() => setScreen(screen === 'payment' ? 'billing' : 'trip')}
                    className="p-1.5 -ml-1 rounded-md hover:bg-[#F1EFE9] text-[#141A18] cursor-pointer"
                    aria-label="Back"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div>
                  <div className="font-display text-sm font-semibold text-[#141A18]">
                    {screenTitle[screen]}
                  </div>
                  <div className="text-[11px] text-[#6E7A75]">
                    {vehicle.registration} · {driver.name}
                  </div>
                </div>
              </div>
              {tripQueue.length > 0 && screen !== 'offline' && (
                <button
                  type="button"
                  onClick={() => setScreen('offline')}
                  className="text-[11px] font-mono font-semibold text-[#B45309] underline cursor-pointer"
                >
                  {tripQueue.length} queued
                </button>
              )}
            </div>

            {/* Offline banner inside app */}
            {trip.isOffline && (
              <div className="px-4 py-2 bg-[#FFFBEB] border-b border-[#FDE68A] text-[11px] text-[#92400E] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CloudOff className="w-3.5 h-3.5" />
                  No signal — bills save locally
                </span>
                <button
                  type="button"
                  onClick={() => toggleTripOffline(trip.id)}
                  className="font-semibold underline cursor-pointer"
                >
                  Reconnect
                </button>
              </div>
            )}

            {/* Screen Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* 1. Assigned Trip */}
              {screen === 'trip' && (
                <>
                  <div className="rounded-xl bg-[#141A18] text-white p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs text-[#A7F3D0]">
                      <span className="font-mono">{trip.tripCode}</span>
                      <span className="capitalize">{trip.status.replace('_', ' ')}</span>
                    </div>
                    <div className="font-display text-lg font-semibold leading-snug">
                      {vehicle.routeName}
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs">
                      <div>
                        <div className="text-white/60 text-[10px]">Stops</div>
                        <div className="font-mono font-semibold tabular-nums mt-0.5">
                          {trip.completedStops}/{trip.plannedStops}
                        </div>
                      </div>
                      <div>
                        <div className="text-white/60 text-[10px]">Crates left</div>
                        <div className="font-mono font-semibold tabular-nums mt-0.5">
                          {availStock.PROD_CRATE}
                        </div>
                      </div>
                      <div>
                        <div className="text-white/60 text-[10px]">Cash today</div>
                        <div className="font-mono font-semibold tabular-nums mt-0.5 text-[#6EE7B7]">
                          {formatINR(cashRec.expectedCash)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Embedded live route map preview synced with Owner Dashboard */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#525E59]">Live route preview</span>
                      <button
                        type="button"
                        onClick={() => setScreen('map')}
                        className="font-semibold text-[#047857] hover:underline cursor-pointer"
                      >
                        Full map
                      </button>
                    </div>
                    <DriverMiniMap
                      vehicle={vehicle}
                      trip={trip}
                      selectedCustomerId={selectedCustomerId}
                      compact
                      onSelectCustomer={(cid) => {
                        setSelectedCustomerId(cid);
                        setScreen('map');
                      }}
                    />
                  </div>

                  {/* Primary workflow tiles */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setScreen('shops')}
                      className="p-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-left space-y-1.5 transition-colors cursor-pointer"
                    >
                      <Store className="w-4 h-4" />
                      <div className="text-xs font-semibold">New Delivery</div>
                      <div className="text-[11px] text-white/80">Bill & collect</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('udhaar')}
                      className="p-3.5 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#141A18] text-[#141A18] text-left space-y-1.5 transition-colors cursor-pointer"
                    >
                      <Coins className="w-4 h-4 text-[#059669]" />
                      <div className="text-xs font-semibold">Collect Udhaar</div>
                      <div className="text-[11px] text-[#6E7A75]">No new invoice</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('stock')}
                      className="p-3.5 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#141A18] text-[#141A18] text-left space-y-1.5 transition-colors cursor-pointer"
                    >
                      <Package className="w-4 h-4 text-[#525E59]" />
                      <div className="text-xs font-semibold">Van Stock</div>
                      <div className="text-[11px] text-[#6E7A75] tabular-nums">
                        {availStock.PROD_CRATE}c · {availStock.PROD_POUCH}p left
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('manifest')}
                      className="p-3.5 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#141A18] text-[#141A18] text-left space-y-1.5 transition-colors cursor-pointer"
                    >
                      <Truck className="w-4 h-4 text-[#525E59]" />
                      <div className="text-xs font-semibold">Manifest</div>
                      <div className="text-[11px] text-[#6E7A75]">Morning load</div>
                    </button>
                  </div>

                  {/* Next stops quick tap */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#525E59]">Assigned shops</div>
                    <div className="bg-white border border-[#E2DFD7] rounded-xl divide-y divide-[#EFEDE6]">
                      {routeCustomers.map((c) => {
                        const bal = calculateCustomerLedgerSummary(c.id, ledgerEntries).closing;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSelectedCustomerId(c.id);
                              setCrateQty(2);
                              setPouchQty(0);
                              setScreen('billing');
                            }}
                            className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-[#F9F8F5] cursor-pointer"
                          >
                            <div>
                              <div className="text-xs font-semibold text-[#141A18]">{c.name}</div>
                              <div className="text-[11px] text-[#6E7A75]">{c.area} · {c.distanceLabel}</div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-xs font-semibold tabular-nums text-[#141A18]">
                                {formatINR(bal)}
                              </div>
                              <div className="text-[10px] text-[#6E7A75]">Due</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* 1B. Full Interactive Driver Route Map */}
              {screen === 'map' && (
                <div className="space-y-3">
                  <DriverMiniMap
                    vehicle={vehicle}
                    trip={trip}
                    selectedCustomerId={selectedCustomerId}
                    onSelectCustomer={(cid) => setSelectedCustomerId(cid)}
                  />

                  <div className="text-[11px] text-[#525E59]">
                    Tap any stop to navigate your van pin there on both maps, then drop water or recover Udhaar.
                  </div>

                  <div className="space-y-2.5">
                    {routeCustomers.map((c, idx) => {
                      const stop = getCustomerStopState(c.id, invoices, payments, gpsRecords);
                      const bal = calculateCustomerLedgerSummary(c.id, ledgerEntries).closing;
                      const isSel = c.id === selectedCustomerId;
                      return (
                        <div
                          key={c.id}
                          className={`p-3 rounded-xl border bg-white space-y-2 ${
                            isSel ? 'border-[#059669]' : 'border-[#E2DFD7]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-mono text-[#6E7A75]">
                                Stop {idx + 1} · {c.distanceLabel}
                              </div>
                              <div className="text-xs font-semibold text-[#141A18]">{c.name}</div>
                              <div className="text-[11px] text-[#525E59] tabular-nums">
                                {stop.cratesDropped > 0
                                  ? `Dropped ${stop.cratesDropped}c · Collected ${formatINR(stop.totalCollected)}`
                                  : stop.collectionOnlyAmount > 0
                                    ? `Recovered ${formatINR(stop.collectionOnlyAmount)}`
                                    : `Due ${formatINR(bal)}`}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-semibold ${
                                stop.status === 'paid'
                                  ? 'text-[#047857]'
                                  : stop.status === 'gps_review'
                                    ? 'text-[#DC2626]'
                                    : stop.status === 'collection_only'
                                      ? 'text-[#0284C7]'
                                      : stop.status === 'partial' || stop.status === 'credit'
                                        ? 'text-[#B45309]'
                                        : 'text-[#6E7A75]'
                              }`}
                            >
                              {stop.status === 'paid'
                                ? 'Paid ✓'
                                : stop.status === 'gps_review'
                                  ? 'GPS review'
                                  : stop.status === 'collection_only'
                                    ? 'Recovered'
                                    : stop.status === 'partial'
                                      ? 'Partial'
                                      : stop.status === 'credit'
                                        ? 'Credit'
                                        : 'Pending'}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCustomerId(c.id);
                                arriveAtCustomer(trip.id, c.id);
                              }}
                              className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md bg-[#F1EFE9] hover:bg-[#E5E2D9] text-[10px] font-semibold text-[#141A18] cursor-pointer"
                            >
                              <Navigation className="w-3 h-3" />
                              <span>Arrive</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCustomerId(c.id);
                                arriveAtCustomer(trip.id, c.id);
                                setApplyScheme(Boolean(c.schemeLabel?.includes('10+1')));
                                setScreen('billing');
                              }}
                              className="py-1.5 rounded-md bg-[#059669] hover:bg-[#047857] text-[10px] font-semibold text-white cursor-pointer"
                            >
                              Deliver
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCustomerId(c.id);
                                setScreen('udhaar');
                              }}
                              className="py-1.5 rounded-md border border-[#D4D0C5] hover:border-[#141A18] text-[10px] font-semibold text-[#141A18] cursor-pointer"
                            >
                              Collect
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Dispatch Manifest */}
              {screen === 'manifest' && (
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                  <div className="text-xs text-[#6E7A75] font-mono">
                    {trip.tripCode} · Dispatched {trip.dispatchTime}
                  </div>
                  <div className="divide-y divide-[#EFEDE6] text-sm">
                    <div className="py-2.5 flex justify-between">
                      <div>
                        <div className="font-medium text-[#141A18]">1L Bottle Crate</div>
                        <div className="text-[11px] text-[#6E7A75] font-mono">Batch AT-2612-A · ₹85</div>
                      </div>
                      <div className="font-mono font-semibold tabular-nums">
                        {trip.loadedStock.PROD_CRATE} crates
                      </div>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <div>
                        <div className="font-medium text-[#141A18]">Pouch Bag</div>
                        <div className="text-[11px] text-[#6E7A75] font-mono">Batch AT-2612-B · ₹55</div>
                      </div>
                      <div className="font-mono font-semibold tabular-nums">
                        {trip.loadedStock.PROD_POUCH} bags
                      </div>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#E2DFD7] flex justify-between text-sm font-semibold">
                    <span>Manifest Value</span>
                    <span className="font-mono tabular-nums">
                      {formatINR(trip.loadedStock.PROD_CRATE * 85 + trip.loadedStock.PROD_POUCH * 55)}
                    </span>
                  </div>
                </div>
              )}

              {/* 3. Available Van Stock */}
              {screen === 'stock' && (
                <div className="space-y-3">
                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                    <div className="text-xs font-semibold text-[#525E59]">1L Bottle Crates</div>
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div>
                        <div className="text-[10px] text-[#6E7A75]">Load</div>
                        <div className="font-mono text-sm font-semibold tabular-nums">{trip.loadedStock.PROD_CRATE}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#6E7A75]">Sold</div>
                        <div className="font-mono text-sm font-semibold tabular-nums">{trip.soldStock.PROD_CRATE}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#6E7A75]">Free/Dmg</div>
                        <div className="font-mono text-sm font-semibold tabular-nums">
                          {trip.freeStock.PROD_CRATE + trip.damagedStock.PROD_CRATE}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#047857]">Left</div>
                        <div className="font-mono text-sm font-bold text-[#047857] tabular-nums">
                          {availStock.PROD_CRATE}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                    <div className="text-xs font-semibold text-[#525E59]">Pouch Bags</div>
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div>
                        <div className="text-[10px] text-[#6E7A75]">Load</div>
                        <div className="font-mono text-sm font-semibold tabular-nums">{trip.loadedStock.PROD_POUCH}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#6E7A75]">Sold</div>
                        <div className="font-mono text-sm font-semibold tabular-nums">{trip.soldStock.PROD_POUCH}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#6E7A75]">Dmg</div>
                        <div className="font-mono text-sm font-semibold tabular-nums">{trip.damagedStock.PROD_POUCH}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#047857]">Left</div>
                        <div className="font-mono text-sm font-bold text-[#047857] tabular-nums">
                          {availStock.PROD_POUCH}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. Shop Selection */}
              {screen === 'shops' && (
                <div className="bg-white border border-[#E2DFD7] rounded-xl divide-y divide-[#EFEDE6]">
                  {routeCustomers.map((c) => {
                    const bal = calculateCustomerLedgerSummary(c.id, ledgerEntries).closing;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(c.id);
                          setApplyScheme(Boolean(c.schemeLabel?.includes('10+1')));
                          setScreen('billing');
                        }}
                        className="w-full p-4 text-left hover:bg-[#F9F8F5] flex items-center justify-between cursor-pointer"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#141A18]">{c.name}</div>
                          <div className="text-xs text-[#6E7A75]">{c.area} · {c.ownerName}</div>
                          {c.schemeLabel && (
                            <div className="text-[11px] text-[#047857] mt-0.5">{c.schemeLabel}</div>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xs font-semibold tabular-nums">{formatINR(bal)}</div>
                          <div className="text-[10px] text-[#6E7A75]">Udhaar</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 5. Delivery Billing */}
              {screen === 'billing' && (
                <div className="space-y-3">
                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-[#6E7A75]">Customer</div>
                        <div className="text-sm font-semibold text-[#141A18]">{customer.name}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspector({ kind: 'customer', id: customer.id })}
                        className="text-[11px] font-semibold text-[#047857] hover:underline cursor-pointer shrink-0"
                      >
                        Ledger
                      </button>
                    </div>
                    <div className="text-[11px] text-[#525E59] tabular-nums">
                      Current due: {formatINR(customerLedger.closing)}
                      {customer.specialCratePrice && ` · Rate ₹${customer.specialCratePrice}/crate`}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => { setCrateQty(Math.min(2, availStock.PROD_CRATE)); setPouchQty(0); setApplyScheme(false); }}
                        className="px-2.5 py-1 rounded-md bg-[#F1EFE9] hover:bg-[#E5E2D9] text-[11px] font-medium text-[#141A18] cursor-pointer"
                      >
                        2 crates
                      </button>
                      <button
                        type="button"
                        onClick={() => { setCrateQty(Math.min(6, availStock.PROD_CRATE)); setPouchQty(Math.min(2, availStock.PROD_POUCH)); setApplyScheme(false); }}
                        className="px-2.5 py-1 rounded-md bg-[#F1EFE9] hover:bg-[#E5E2D9] text-[11px] font-medium text-[#141A18] cursor-pointer"
                      >
                        6c + 2p
                      </button>
                      <button
                        type="button"
                        disabled={availStock.PROD_CRATE < 11}
                        onClick={() => { setCrateQty(10); setPouchQty(0); setApplyScheme(true); }}
                        className="px-2.5 py-1 rounded-md bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-40 text-[11px] font-medium text-[#04523A] cursor-pointer"
                      >
                        10+1 scheme
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E2DFD7] rounded-xl divide-y divide-[#EFEDE6]">
                    <div className="p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-[#141A18]">1L Bottle Crate</div>
                        <div className="text-[11px] font-mono text-[#6E7A75] tabular-nums">
                          ₹{cratePrice} each · {availStock.PROD_CRATE} left
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCrateQty(Math.max(0, crateQty - 1))}
                          className="w-8 h-8 rounded-lg border border-[#D4D0C5] font-semibold cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-7 text-center font-mono text-sm font-semibold tabular-nums">
                          {crateQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCrateQty(Math.min(maxPaidCrates, crateQty + 1))}
                          className="w-8 h-8 rounded-lg border border-[#D4D0C5] font-semibold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-[#141A18]">Pouch Bag</div>
                        <div className="text-[11px] font-mono text-[#6E7A75] tabular-nums">
                          ₹{pouchPrice} each · {availStock.PROD_POUCH} left
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPouchQty(Math.max(0, pouchQty - 1))}
                          className="w-8 h-8 rounded-lg border border-[#D4D0C5] font-semibold cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-7 text-center font-mono text-sm font-semibold tabular-nums">
                          {pouchQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPouchQty(Math.min(availStock.PROD_POUCH, pouchQty + 1))}
                          className="w-8 h-8 rounded-lg border border-[#D4D0C5] font-semibold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center justify-between bg-white border border-[#E2DFD7] rounded-xl px-3.5 py-2.5 text-xs cursor-pointer">
                    <span className="font-medium text-[#141A18]">
                      Apply 10+1 free crate scheme
                    </span>
                    <input
                      type="checkbox"
                      checked={applyScheme}
                      onChange={(e) => setApplyScheme(e.target.checked)}
                      className="accent-[#059669]"
                    />
                  </label>

                  <div className="bg-[#141A18] text-white rounded-xl p-4 space-y-2">
                    <div className="flex justify-between text-xs text-white/75">
                      <span>Bill total</span>
                      {freeCrates > 0 && <span className="text-[#6EE7B7]">+{freeCrates} free crate</span>}
                    </div>
                    <div className="font-mono text-2xl font-semibold tabular-nums">
                      {formatINR(billTotal)}
                    </div>
                    <button
                      type="button"
                      disabled={billTotal <= 0}
                      onClick={handleGoToPayment}
                      className="w-full mt-2 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] disabled:opacity-40 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Proceed to Payment
                    </button>
                  </div>
                </div>
              )}

              {/* 6. Payment Collection */}
              {screen === 'payment' && (() => {
                const cAmt = Math.max(0, Number(cashAmount) || 0);
                const uAmt = Math.max(0, Number(upiAmount) || 0);
                const paid = cAmt + uAmt;
                const creditAdded = billTotal - paid;
                return (
                  <div className="space-y-3">
                    <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 flex items-center justify-between">
                      <div>
                        <div className="text-xs text-[#6E7A75]">Invoice total</div>
                        <div className="text-sm font-semibold text-[#141A18]">{customer.name}</div>
                      </div>
                      <div className="font-mono text-xl font-bold tabular-nums">{formatINR(billTotal)}</div>
                    </div>

                    <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-[#525E59] mb-1">Cash collected (₹)</label>
                        <input
                          type="number"
                          min={0}
                          value={cashAmount}
                          onChange={(e) => setCashAmount(e.target.value)}
                          className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums focus:outline-none focus:border-[#059669]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#525E59] mb-1">UPI amount (₹)</label>
                        <input
                          type="number"
                          min={0}
                          value={upiAmount}
                          onChange={(e) => setUpiAmount(e.target.value)}
                          className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums focus:outline-none focus:border-[#059669]"
                        />
                      </div>
                      {uAmt > 0 && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setUpiMode('reported')}
                            className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                              upiMode === 'reported'
                                ? 'bg-[#FFFBEB] border-[#D97706] text-[#92400E]'
                                : 'bg-white border-[#E2DFD7] text-[#525E59]'
                            }`}
                          >
                            Direct (Reported)
                          </button>
                          <button
                            type="button"
                            onClick={() => setUpiMode('gateway')}
                            className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                              upiMode === 'gateway'
                                ? 'bg-[#ECFDF5] border-[#059669] text-[#04523A]'
                                : 'bg-white border-[#E2DFD7] text-[#525E59]'
                            }`}
                          >
                            Gateway Verified
                          </button>
                        </div>
                      )}

                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => { setCashAmount('0'); setUpiAmount('0'); }}
                          className="flex-1 py-1.5 rounded-md bg-[#F1EFE9] text-[11px] font-medium text-[#141A18] cursor-pointer"
                        >
                          Credit Only
                        </button>
                        <button
                          type="button"
                          onClick={() => { setCashAmount(String(Math.round(billTotal / 2))); setUpiAmount('0'); }}
                          className="flex-1 py-1.5 rounded-md bg-[#F1EFE9] text-[11px] font-medium text-[#141A18] cursor-pointer"
                        >
                          50% Partial
                        </button>
                        <button
                          type="button"
                          onClick={() => { setCashAmount(String(billTotal)); setUpiAmount('0'); }}
                          className="flex-1 py-1.5 rounded-md bg-[#F1EFE9] text-[11px] font-medium text-[#141A18] cursor-pointer"
                        >
                          Full Cash
                        </button>
                      </div>
                    </div>

                    <div className="bg-[#F1EFE9] rounded-xl p-3.5 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[#525E59]">Added to Udhaar</span>
                        <span className="font-mono font-semibold tabular-nums text-[#141A18]">
                          {creditAdded > 0 ? `+${formatINR(creditAdded)}` : '₹0'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#525E59]">New closing balance</span>
                        <span className="font-mono font-bold tabular-nums text-[#141A18]">
                          {formatINR(customerLedger.closing + creditAdded)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleConfirmDelivery}
                      className="w-full py-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {trip.isOffline ? 'Save Delivery Offline' : 'Confirm Delivery & Update System'}
                    </button>
                  </div>
                );
              })()}

              {/* 7. Collection-Only Udhaar Recovery */}
              {screen === 'udhaar' && (
                <div className="space-y-3">
                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-2">
                    <label className="block text-xs text-[#6E7A75]">Select customer</label>
                    <select
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 text-sm font-medium focus:outline-none focus:border-[#059669]"
                    >
                      {routeCustomers.map((c) => {
                        const bal = calculateCustomerLedgerSummary(c.id, ledgerEntries).closing;
                        return (
                          <option key={c.id} value={c.id}>
                            {c.name} (Due {formatINR(bal)})
                          </option>
                        );
                      })}
                    </select>
                    <div className="text-xs text-[#525E59] pt-1">
                      Current balance: <strong className="font-mono tabular-nums">{formatINR(customerLedger.closing)}</strong> · No new invoice will be created.
                    </div>
                  </div>

                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-[#525E59] mb-1">Cash recovered (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={udhaarCash}
                        onChange={(e) => setUdhaarCash(e.target.value)}
                        className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#525E59] mb-1">UPI recovered (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={udhaarUpi}
                        onChange={(e) => setUdhaarUpi(e.target.value)}
                        className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums"
                      />
                    </div>
                    {Number(udhaarUpi) > 0 && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setUdhaarUpiMode('reported')}
                          className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                            udhaarUpiMode === 'reported'
                              ? 'bg-[#FFFBEB] border-[#D97706] text-[#92400E]'
                              : 'border-[#E2DFD7] text-[#525E59]'
                          }`}
                        >
                          Reported
                        </button>
                        <button
                          type="button"
                          onClick={() => setUdhaarUpiMode('gateway')}
                          className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                            udhaarUpiMode === 'gateway'
                              ? 'bg-[#ECFDF5] border-[#059669] text-[#04523A]'
                              : 'border-[#E2DFD7] text-[#525E59]'
                          }`}
                        >
                          Verified
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleConfirmUdhaarRecovery}
                      className="w-full py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                    >
                      Record Udhaar Recovery
                    </button>
                  </div>
                </div>
              )}

              {/* 8. Offline Queue & Duplicate Sync Tester */}
              {screen === 'offline' && (
                <div className="space-y-3">
                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-[#141A18]">Queued locally</div>
                      <div className="text-[11px] text-[#6E7A75]">
                        {offlineQueue.length} pending sync across fleet
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={offlineQueue.length === 0}
                      onClick={() => syncOfflineQueue()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#059669] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Sync Now</span>
                    </button>
                  </div>

                  {offlineQueue.length === 0 ? (
                    <div className="bg-white border border-[#E2DFD7] rounded-xl p-6 text-center text-xs text-[#6E7A75] space-y-1">
                      <CheckCircle2 className="w-6 h-6 text-[#059669] mx-auto" />
                      <div className="font-semibold text-[#141A18]">Queue empty</div>
                      <div>Toggle Offline mode below to queue a delivery.</div>
                    </div>
                  ) : (
                    <div className="bg-white border border-[#E2DFD7] rounded-xl divide-y divide-[#EFEDE6]">
                      {offlineQueue.map((q) => (
                        <div key={q.id} className="p-3.5 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-semibold text-[#141A18]">{q.summary}</div>
                            <div className="text-[11px] text-[#6E7A75] font-mono">{q.timestamp} · {q.kind}</div>
                          </div>
                          <div className="font-mono font-semibold tabular-nums">{formatINR(q.amount)}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => retryDuplicateSync()}
                    className="w-full py-2.5 rounded-xl border border-[#D4D0C5] bg-white hover:border-[#141A18] text-xs font-semibold text-[#141A18] cursor-pointer"
                  >
                    Simulate Duplicate Invoice Retry ({invoices.length > 0 ? invoices[0].invoiceNumber : 'Create & retry'})
                  </button>
                </div>
              )}

              {/* 9. End-Trip Declaration */}
              {screen === 'end_trip' && (
                <div className="space-y-3">
                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                    <div className="text-xs font-semibold text-[#141A18]">End-of-day hand-over</div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#525E59]">System-expected cash</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatINR(cashRec.expectedCash)}
                      </span>
                    </div>
                    <div>
                      <label className="block text-xs text-[#525E59] mb-1">Cash declared by driver (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={endTripCash}
                        onChange={(e) => setEndTripCash(e.target.value)}
                        className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        declareDriverEndTrip(trip.id, Math.max(0, Number(endTripCash) || 0));
                        setScreen('trip');
                      }}
                      className="w-full py-2.5 rounded-lg bg-[#141A18] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                    >
                      Submit End-Trip Declaration
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom mobile tab bar */}
            <div className="px-2 py-2 bg-white border-t border-[#E2DFD7] grid grid-cols-5 gap-1 text-[10px]">
              {(
                [
                  { id: 'trip', label: 'Trip' },
                  { id: 'map', label: 'Map' },
                  { id: 'shops', label: 'Deliver' },
                  { id: 'offline', label: `Sync${offlineQueue.length ? ` (${offlineQueue.length})` : ''}` },
                  { id: 'end_trip', label: 'End' },
                ] as { id: DriverScreen; label: string }[]
              ).map((nav) => (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setScreen(nav.id)}
                  className={`py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                    screen === nav.id
                      ? 'bg-[#ECFDF5] text-[#047857]'
                      : 'text-[#6E7A75] hover:text-[#141A18]'
                  }`}
                >
                  {nav.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Connected system panel & field test toggles */}
      <div className="lg:col-span-7 space-y-6">
        <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-5 relative min-h-[200px] bg-[#141A18]">
            <img
              src={DELIVERY_SCENE_IMAGE}
              alt="Driver unloading clear drinking-water crates at a neighborhood kirana shop in Chhattisgarh"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover md:absolute md:inset-0"
            />
          </div>
          <div className="md:col-span-7 p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-[#047857]">Connected Driver Workflow</div>
              <h2 className="font-display text-xl font-semibold text-[#141A18] mt-1">
                Every tap updates Owner &amp; Map live
              </h2>
              <p className="text-sm text-[#525E59] mt-2 leading-relaxed">
                Navigate to any shop on the phone&apos;s route map, bill crates with customer rates, record cash or UPI, and switch to Owner View to watch this exact route pin, stock count, and ledger update together.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedMapVehicleId(vehicle.id);
                  setActiveRole('owner');
                }}
                className="px-4 py-2 rounded-lg bg-[#141A18] hover:bg-[#047857] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                View {driver.name.split(' ')[0]}&apos;s Route on Owner Map
              </button>
              <button
                type="button"
                onClick={() => setInspector({ kind: 'customer', id: customer.id })}
                className="px-4 py-2 rounded-lg border border-[#D4D0C5] hover:border-[#141A18] text-xs font-semibold text-[#141A18] transition-colors cursor-pointer"
              >
                View {customer.name} Ledger
              </button>
            </div>
          </div>
        </div>

        {/* Field condition toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => toggleTripOffline(trip.id)}
            className={`text-left p-5 rounded-xl border transition-colors cursor-pointer ${
              trip.isOffline
                ? 'bg-[#FFFBEB] border-[#D97706]'
                : 'bg-white border-[#E2DFD7] hover:border-[#141A18]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#141A18]">
                {trip.isOffline ? (
                  <WifiOff className="w-4 h-4 text-[#D97706]" />
                ) : (
                  <Wifi className="w-4 h-4 text-[#059669]" />
                )}
                Connectivity simulation
              </span>
              <span className={`text-xs font-mono font-semibold ${trip.isOffline ? 'text-[#B45309]' : 'text-[#047857]'}`}>
                {trip.isOffline ? 'OFFLINE' : 'ONLINE'}
              </span>
            </div>
            <p className="text-xs text-[#525E59] mt-1.5 leading-relaxed">
              Toggle off to simulate weak mobile signal. Deliveries save safely to the local phone queue until reconnected.
            </p>
          </button>

          <button
            type="button"
            onClick={() => toggleTripGpsDeviation(trip.id)}
            className={`text-left p-5 rounded-xl border transition-colors cursor-pointer ${
              trip.forceNextGpsDeviation
                ? 'bg-[#FFFBEB] border-[#D97706]'
                : 'bg-white border-[#E2DFD7] hover:border-[#141A18]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#141A18]">
                <MapPin className="w-4 h-4 text-[#D97706]" />
                Next delivery GPS pin
              </span>
              <span
                className={`text-xs font-mono font-semibold ${
                  trip.forceNextGpsDeviation ? 'text-[#B45309]' : 'text-[#047857]'
                }`}
              >
                {trip.forceNextGpsDeviation ? '460m OFF' : 'NORMAL'}
              </span>
            </div>
            <p className="text-xs text-[#525E59] mt-1.5 leading-relaxed">
              Force the next drop pin beyond the 300m threshold to trigger a neutral location review alert in Owner View.
            </p>
          </button>
        </div>

        {/* Live event readout for this vehicle */}
        <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#141A18]">
              Recent synced events · {vehicle.registration}
            </h3>
            <span className="text-xs text-[#6E7A75] font-mono tabular-nums">
              {invoices.filter((i) => i.tripId === trip.id).length} invoices
            </span>
          </div>
          {recentDriverEvents.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-[#6E7A75] space-y-1">
              <ShieldAlert className="w-5 h-5 mx-auto text-[#6E7A75]" />
              <div>No actions committed on this vehicle yet. Confirm a delivery from the phone to watch it appear here.</div>
            </div>
          ) : (
            <div className="divide-y divide-[#EFEDE6]">
              {recentDriverEvents.map((ev) => (
                <div key={ev.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#141A18]">{ev.title}</span>
                    <span className="font-mono text-[#6E7A75] tabular-nums">{ev.timestamp}</span>
                  </div>
                  <p className="text-xs text-[#525E59] mt-0.5">{ev.summary}</p>
                  <div className="text-[11px] font-mono text-[#047857] mt-1">
                    {ev.impactTags.join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
