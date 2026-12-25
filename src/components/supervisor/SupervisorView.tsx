import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Truck } from 'lucide-react';
import { CUSTOMERS, DRIVERS, VEHICLES } from '../../data/demoData';
import {
  calculateBundleValue,
  calculateCashReconciliation,
  calculateStockReconciliation,
  formatINR,
} from '../../engine/calculations';
import { useSimulationStore } from '../../store/simulationStore';

export function SupervisorView() {
  const {
    trips,
    payments,
    unmatchedBankEntries,
    alerts,
    activeSupervisorTripId,
    setActiveSupervisorTripId,
    updateTripAssignment,
    dispatchTrip,
    dispatchAllDraftTrips,
    recordVehicleReturn,
    verifyUpiPayment,
    matchUnmatchedBankEntry,
    approveSettlement,
    holdSettlement,
    triggerScenario,
    setInspector,
  } = useSimulationStore();

  const activeTrip = trips.find((t) => t.id === activeSupervisorTripId) ?? trips[0];
  const activeStockRec = calculateStockReconciliation(activeTrip);
  const activeCashRec = calculateCashReconciliation(activeTrip.id, activeTrip, payments);

  const [retCrates, setRetCrates] = useState<string>('');
  const [retPouches, setRetPouches] = useState<string>('');
  const [dmgCrates, setDmgCrates] = useState<string>('');
  const [dmgPouches, setDmgPouches] = useState<string>('');
  const [cashSub, setCashSub] = useState<string>('');

  // Clear local draft edits whenever selected vehicle changes or return values are updated by a scenario/act jump
  useEffect(() => {
    setRetCrates('');
    setRetPouches('');
    setDmgCrates('');
    setDmgPouches('');
    setCashSub('');
  }, [
    activeTrip.id,
    activeTrip.returnedStock?.PROD_CRATE,
    activeTrip.returnedStock?.PROD_POUCH,
    activeTrip.cashSubmitted,
  ]);

  const loadTripDefaults = (tripId: string) => {
    setActiveSupervisorTripId(tripId);
  };

  const resetInputsToExpected = () => {
    setRetCrates(String(activeStockRec.crates.expectedReturn));
    setRetPouches(String(activeStockRec.pouches.expectedReturn));
    setDmgCrates(String(activeTrip.damagedStock.PROD_CRATE));
    setDmgPouches(String(activeTrip.damagedStock.PROD_POUCH));
    setCashSub(String(activeCashRec.expectedCash));
  };

  const effRetCrates = retCrates === '' ? (activeTrip.returnedStock?.PROD_CRATE ?? activeStockRec.crates.expectedReturn) : Math.max(0, Number(retCrates) || 0);
  const effRetPouches = retPouches === '' ? (activeTrip.returnedStock?.PROD_POUCH ?? activeStockRec.pouches.expectedReturn) : Math.max(0, Number(retPouches) || 0);
  const effDmgCrates = dmgCrates === '' ? activeTrip.damagedStock.PROD_CRATE : Math.max(0, Number(dmgCrates) || 0);
  const effDmgPouches = dmgPouches === '' ? activeTrip.damagedStock.PROD_POUCH : Math.max(0, Number(dmgPouches) || 0);
  const effCashSub = cashSub === '' ? (activeTrip.cashSubmitted ?? activeCashRec.expectedCash) : Math.max(0, Number(cashSub) || 0);

  const previewCrateVariance =
    activeTrip.loadedStock.PROD_CRATE -
    (activeTrip.soldStock.PROD_CRATE + activeTrip.freeStock.PROD_CRATE + effDmgCrates + effRetCrates);
  const previewPouchVariance =
    activeTrip.loadedStock.PROD_POUCH -
    (activeTrip.soldStock.PROD_POUCH + activeTrip.freeStock.PROD_POUCH + effDmgPouches + effRetPouches);
  const previewCashVariance = effCashSub - activeCashRec.expectedCash;

  const draftCount = trips.filter((t) => t.status === 'draft').length;
  const reportedPayments = payments.filter((p) => p.verificationStatus === 'reported_unverified');
  const openAlerts = alerts.filter((a) => a.status === 'open');

  return (
    <div className="space-y-6">
      {/* Section 1: Morning Dispatch Confirmation */}
      <section className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Truck className="w-4 h-4 text-[#059669]" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#141A18]">
                Morning dispatch & load manifest
              </h2>
              <p className="text-xs text-[#6E7A75]">
                Assign driver, confirm crate/pouch batch quantities, and clear vans out of the plant
              </p>
            </div>
          </div>
          {draftCount > 0 && (
            <button
              type="button"
              onClick={dispatchAllDraftTrips}
              className="px-4 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Confirm All {draftCount} Draft Manifests
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#F9F8F5] text-xs font-medium text-[#525E59]">
                <th className="py-3 px-5">Vehicle & Route</th>
                <th className="py-3 px-4">Assigned Driver</th>
                <th className="py-3 px-4 text-right">1L Crates (₹85)</th>
                <th className="py-3 px-4 text-right">Pouch Bags (₹55)</th>
                <th className="py-3 px-4 text-right">Manifest Value</th>
                <th className="py-3 px-5 text-right">Dispatch Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEDE6]">
              {trips.map((trip) => {
                const veh = VEHICLES.find((v) => v.id === trip.vehicleId)!;
                const isDraft = trip.status === 'draft';
                return (
                  <tr key={trip.id} className="hover:bg-[#F9F8F5]">
                    <td className="py-3 px-5">
                      <div className="font-semibold text-[#141A18]">{veh.registration}</div>
                      <div className="text-xs text-[#6E7A75]">{veh.routeName}</div>
                    </td>
                    <td className="py-3 px-4">
                      {isDraft ? (
                        <select
                          value={trip.driverId}
                          onChange={(e) =>
                            updateTripAssignment(
                              trip.id,
                              e.target.value,
                              trip.loadedStock.PROD_CRATE,
                              trip.loadedStock.PROD_POUCH
                            )
                          }
                          className="rounded-md border border-[#D4D0C5] px-2 py-1 text-xs bg-white"
                        >
                          {DRIVERS.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-sm text-[#141A18]">
                          {DRIVERS.find((d) => d.id === trip.driverId)?.name}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isDraft ? (
                        <input
                          type="number"
                          min={0}
                          value={trip.loadedStock.PROD_CRATE}
                          onChange={(e) =>
                            updateTripAssignment(
                              trip.id,
                              trip.driverId,
                              Number(e.target.value) || 0,
                              trip.loadedStock.PROD_POUCH
                            )
                          }
                          className="w-20 text-right rounded-md border border-[#D4D0C5] px-2 py-1 font-mono text-xs tabular-nums"
                        />
                      ) : (
                        <span className="font-mono text-xs tabular-nums">{trip.loadedStock.PROD_CRATE}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isDraft ? (
                        <input
                          type="number"
                          min={0}
                          value={trip.loadedStock.PROD_POUCH}
                          onChange={(e) =>
                            updateTripAssignment(
                              trip.id,
                              trip.driverId,
                              trip.loadedStock.PROD_CRATE,
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-20 text-right rounded-md border border-[#D4D0C5] px-2 py-1 font-mono text-xs tabular-nums"
                        />
                      ) : (
                        <span className="font-mono text-xs tabular-nums">{trip.loadedStock.PROD_POUCH}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatINR(calculateBundleValue(trip.loadedStock))}
                    </td>
                    <td className="py-3 px-5 text-right">
                      {isDraft ? (
                        <button
                          type="button"
                          onClick={() => dispatchTrip(trip.id)}
                          className="px-3 py-1 rounded-md bg-[#141A18] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Dispatch
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-[#047857] capitalize">
                          {trip.status.replace('_', ' ')}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Return Stock & Cash Reconciliation Desk */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-xl p-5 lg:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ClipboardCheck className="w-4 h-4 text-[#059669]" />
              <div>
                <h2 className="font-display text-base font-semibold text-[#141A18]">
                  Return check-in & reconciliation
                </h2>
                <p className="text-xs text-[#6E7A75]">
                  Formula: Loaded = Sold + Free + Damaged + Returned + Variance
                </p>
              </div>
            </div>

            <select
              value={activeTrip.id}
              onChange={(e) => loadTripDefaults(e.target.value)}
              className="rounded-lg border border-[#D4D0C5] px-3 py-1.5 text-xs font-semibold bg-white cursor-pointer"
            >
              {trips.map((t, i) => {
                const v = VEHICLES.find((veh) => veh.id === t.vehicleId)!;
                return (
                  <option key={t.id} value={t.id}>
                    V{i + 1} · {v.registration}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-[#E2DFD7] text-xs">
            <div>
              <div className="text-[#6E7A75]">Loaded crates</div>
              <div className="font-mono text-base font-semibold tabular-nums mt-0.5">{activeTrip.loadedStock.PROD_CRATE}</div>
            </div>
            <div>
              <div className="text-[#6E7A75]">Sold + free crates</div>
              <div className="font-mono text-base font-semibold tabular-nums mt-0.5">
                {activeTrip.soldStock.PROD_CRATE + activeTrip.freeStock.PROD_CRATE}
              </div>
            </div>
            <div>
              <div className="text-[#6E7A75]">Expected return</div>
              <div className="font-mono text-base font-semibold text-[#047857] tabular-nums mt-0.5">
                {activeStockRec.crates.expectedReturn}c / {activeStockRec.pouches.expectedReturn}p
              </div>
            </div>
            <div>
              <div className="text-[#6E7A75]">Expected cash</div>
              <div className="font-mono text-base font-semibold text-[#047857] tabular-nums mt-0.5">
                {formatINR(activeCashRec.expectedCash)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#525E59] mb-1">
                Returned 1L crates
              </label>
              <input
                type="number"
                min={0}
                value={effRetCrates}
                onChange={(e) => setRetCrates(e.target.value)}
                className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums focus:outline-none focus:border-[#059669]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#525E59] mb-1">
                Damaged 1L crates
              </label>
              <input
                type="number"
                min={0}
                value={effDmgCrates}
                onChange={(e) => setDmgCrates(e.target.value)}
                className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums focus:outline-none focus:border-[#059669]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#525E59] mb-1">
                Returned pouch bags
              </label>
              <input
                type="number"
                min={0}
                value={effRetPouches}
                onChange={(e) => setRetPouches(e.target.value)}
                className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums focus:outline-none focus:border-[#059669]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#525E59] mb-1">
                Damaged pouch bags
              </label>
              <input
                type="number"
                min={0}
                value={effDmgPouches}
                onChange={(e) => setDmgPouches(e.target.value)}
                className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums focus:outline-none focus:border-[#059669]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#525E59] mb-1">
              Cash submitted by driver (₹)
            </label>
            <input
              type="number"
              min={0}
              value={effCashSub}
              onChange={(e) => setCashSub(e.target.value)}
              className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 font-mono text-sm tabular-nums focus:outline-none focus:border-[#059669]"
            />
          </div>

          {/* Live equation preview */}
          <div className="p-4 rounded-lg bg-[#F6F5F0] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-[#6E7A75]">Stock variance preview</div>
              <div
                className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${
                  previewCrateVariance !== 0 || previewPouchVariance !== 0
                    ? 'text-[#DC2626]'
                    : 'text-[#047857]'
                }`}
              >
                {previewCrateVariance} crates · {previewPouchVariance} bags
                {previewCrateVariance !== 0 || previewPouchVariance !== 0
                  ? ` (${formatINR(previewCrateVariance * 85 + previewPouchVariance * 55)})`
                  : ' (Balanced)'}
              </div>
            </div>
            <div>
              <div className="text-[#6E7A75]">Cash variance (Submitted − Expected)</div>
              <div
                className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${
                  previewCashVariance !== 0 ? 'text-[#DC2626]' : 'text-[#047857]'
                }`}
              >
                {formatINR(previewCashVariance)} {previewCashVariance === 0 ? '(Matched)' : previewCashVariance < 0 ? '(Shortfall)' : '(Excess)'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() =>
                recordVehicleReturn({
                  tripId: activeTrip.id,
                  returnedCrates: effRetCrates,
                  returnedPouches: effRetPouches,
                  damagedCrates: effDmgCrates,
                  damagedPouches: effDmgPouches,
                  cashSubmitted: effCashSub,
                })
              }
              className="px-5 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Record Return & Calculate
            </button>
            <button
              type="button"
              onClick={resetInputsToExpected}
              className="px-3.5 py-2.5 rounded-lg border border-[#D4D0C5] hover:border-[#047857] hover:text-[#047857] text-xs font-semibold transition-colors cursor-pointer"
            >
              Reset to Expected
            </button>
            <button
              type="button"
              onClick={() => triggerScenario('stock_mismatch')}
              className="px-3.5 py-2.5 rounded-lg border border-[#D4D0C5] hover:border-[#DC2626] hover:text-[#DC2626] text-xs font-semibold transition-colors cursor-pointer"
            >
              Demo Stock Mismatch
            </button>
            <button
              type="button"
              onClick={() => triggerScenario('cash_discrepancy')}
              className="px-3.5 py-2.5 rounded-lg border border-[#D4D0C5] hover:border-[#DC2626] hover:text-[#DC2626] text-xs font-semibold transition-colors cursor-pointer"
            >
              Demo Cash Shortfall
            </button>
          </div>
        </div>

        {/* Right: Digital reconciliation + Settlement review */}
        <div className="lg:col-span-5 space-y-6">
          {/* Reported UPI awaiting verification */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2DFD7]">
              <h3 className="font-display text-sm font-semibold text-[#141A18]">
                Digital payment reconciliation
              </h3>
              <p className="text-xs text-[#6E7A75]">
                Verify driver-reported UPI against bank credits
              </p>
            </div>
            <div className="divide-y divide-[#EFEDE6]">
              {reportedPayments.length === 0 &&
              unmatchedBankEntries.filter((b) => b.status === 'unmatched').length === 0 ? (
                <div className="p-5 text-xs text-[#6E7A75] text-center">
                  All digital payments verified.
                </div>
              ) : (
                <>
                  {reportedPayments.map((p) => {
                    const cust = CUSTOMERS.find((c) => c.id === p.customerId);
                    return (
                      <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-[#141A18]">{cust?.name}</div>
                          <div className="text-[#B45309] font-medium">
                            Reported UPI · {p.receiptNumber}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold tabular-nums">{formatINR(p.amount)}</span>
                          <button
                            type="button"
                            onClick={() => verifyUpiPayment(p.id)}
                            className="px-2.5 py-1 rounded-md bg-[#141A18] hover:bg-[#047857] text-white font-semibold cursor-pointer"
                          >
                            Verify
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {unmatchedBankEntries
                    .filter((b) => b.status === 'unmatched')
                    .map((b) => (
                      <div key={b.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-[#DC2626]">Unmatched bank credit</div>
                          <div className="text-[#6E7A75] font-mono">UTR {b.utrRef}</div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold tabular-nums">{formatINR(b.amount)}</span>
                          <button
                            type="button"
                            onClick={() => matchUnmatchedBankEntry(b.id)}
                            className="px-2.5 py-1 rounded-md border border-[#D4D0C5] hover:border-[#047857] font-semibold cursor-pointer"
                          >
                            Match
                          </button>
                        </div>
                      </div>
                    ))}
                </>
              )}
            </div>
          </div>

          {/* Open exceptions queue */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2DFD7]">
              <h3 className="font-display text-sm font-semibold text-[#141A18]">
                Exceptions requiring review ({openAlerts.length})
              </h3>
            </div>
            {openAlerts.length === 0 ? (
              <div className="p-5 text-xs text-[#6E7A75] text-center flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                <span>No open exceptions</span>
              </div>
            ) : (
              <div className="divide-y divide-[#EFEDE6]">
                {openAlerts.map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => setInspector({ kind: 'alert', id: al.id })}
                    className="w-full text-left px-5 py-3.5 hover:bg-[#F9F8F5] flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          al.severity === 'critical' ? 'text-[#DC2626]' : 'text-[#D97706]'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-semibold text-[#141A18]">{al.title}</div>
                        <div className="text-[11px] text-[#525E59] mt-0.5 line-clamp-2">{al.description}</div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#DC2626] tabular-nums shrink-0">
                      {al.metricLabel}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 3: Settlement approval desk */}
      <section className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2DFD7]">
          <h2 className="font-display text-base font-semibold text-[#141A18]">
            Settlement approval queue
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#F9F8F5] text-xs font-medium text-[#525E59]">
                <th className="py-3 px-5">Vehicle</th>
                <th className="py-3 px-4">Driver</th>
                <th className="py-3 px-4 text-right">Stock variance</th>
                <th className="py-3 px-4 text-right">Cash variance</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEDE6]">
              {trips.map((t) => {
                const veh = VEHICLES.find((v) => v.id === t.vehicleId)!;
                const drv = DRIVERS.find((d) => d.id === t.driverId)!;
                const sr = calculateStockReconciliation(t);
                const cr = calculateCashReconciliation(t.id, t, payments);
                return (
                  <tr
                    key={t.id}
                    onClick={() => setActiveSupervisorTripId(t.id)}
                    className={`hover:bg-[#F9F8F5] cursor-pointer ${activeTrip.id === t.id ? 'bg-[#F6F5F0]' : ''}`}
                  >
                    <td className="py-3 px-5 font-semibold text-[#141A18]">{veh.registration}</td>
                    <td className="py-3 px-4 text-xs text-[#525E59]">{drv.name}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {sr.hasReturnRecorded ? (
                        <span className={sr.isBalanced ? 'text-[#047857]' : 'text-[#DC2626] font-semibold'}>
                          {sr.totalVarianceUnits} units
                        </span>
                      ) : (
                        <span className="text-[#6E7A75]">Pending</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {cr.hasCashDeclared ? (
                        <span className={cr.isBalanced ? 'text-[#047857]' : 'text-[#DC2626] font-semibold'}>
                          {formatINR(cr.variance)}
                        </span>
                      ) : (
                        <span className="text-[#6E7A75]">Pending</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold capitalize">
                      <span
                        className={
                          t.status === 'settled'
                            ? 'text-[#047857]'
                            : t.status === 'held'
                              ? 'text-[#DC2626]'
                              : 'text-[#525E59]'
                        }
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right space-x-2">
                      {t.status === 'settled' ? (
                        <span className="text-xs text-[#047857] font-semibold">Closed</span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => approveSettlement(t.id)}
                            className="px-3 py-1 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              holdSettlement(
                                t.id,
                                !sr.isBalanced || !cr.isBalanced
                                  ? 'Held pending variance investigation.'
                                  : 'Held for manual review.'
                              )
                            }
                            className="px-3 py-1 rounded-md border border-[#D4D0C5] hover:border-[#DC2626] hover:text-[#DC2626] text-xs font-semibold cursor-pointer"
                          >
                            Hold
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
