import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, MapPin, Truck, User, X } from 'lucide-react';
import { CUSTOMERS, DRIVERS, VEHICLES } from '../../data/demoData';
import {
  calculateAvailableStock,
  calculateCashReconciliation,
  calculateCustomerLedgerSummary,
  calculateStockReconciliation,
  formatINR,
} from '../../engine/calculations';
import { useSimulationStore } from '../../store/simulationStore';

export function InspectorDrawer() {
  const {
    inspector,
    setInspector,
    trips,
    payments,
    ledgerEntries,
    alerts,
    resolveAlert,
    setActiveRole,
    openDriverAtStop,
  } = useSimulationStore();

  const [resolutionInput, setResolutionInput] = useState('');

  const close = () => {
    setResolutionInput('');
    setInspector(null);
  };

  return (
    <AnimatePresence>
      {inspector && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={close}
            className="fixed inset-0 z-40 bg-[#141A18]/25"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-[460px] bg-white border-l border-[#E2DFD7] shadow-2xl flex flex-col"
          >
            <div className="px-6 py-4 border-b border-[#E2DFD7] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-[#141A18]">
                {inspector.kind === 'vehicle' && <Truck className="w-4 h-4 text-[#059669]" />}
                {inspector.kind === 'customer' && <User className="w-4 h-4 text-[#059669]" />}
                {inspector.kind === 'alert' && <AlertTriangle className="w-4 h-4 text-[#DC2626]" />}
                <span>
                  {inspector.kind === 'vehicle' && 'Vehicle & Trip Inspector'}
                  {inspector.kind === 'customer' && 'Customer Udhaar Ledger'}
                  {inspector.kind === 'alert' && 'Exception Review Detail'}
                </span>
              </div>
              <button
                type="button"
                onClick={close}
                className="p-1.5 rounded-md text-[#6E7A75] hover:text-[#141A18] hover:bg-[#F6F5F0] cursor-pointer"
                aria-label="Close detail panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {inspector.kind === 'vehicle' && (() => {
                const veh = VEHICLES.find((v) => v.id === inspector.id);
                const trip = trips.find((t) => t.vehicleId === inspector.id);
                const drv = DRIVERS.find((d) => d.id === trip?.driverId);
                if (!veh || !trip) return null;

                const available = calculateAvailableStock(trip);
                const stockRec = calculateStockReconciliation(trip);
                const cashRec = calculateCashReconciliation(trip.id, trip, payments);
                const routeCustomers = CUSTOMERS.filter((c) => c.vehicleId === veh.id);

                return (
                  <>
                    <div className="space-y-1">
                      <div className="text-xs text-[#6E7A75] font-mono">
                        {trip.tripCode} · {veh.model}
                      </div>
                      <h3 className="font-display text-2xl font-semibold text-[#141A18]">
                        {veh.registration}
                      </h3>
                      <div className="text-sm text-[#525E59]">
                        {veh.routeName} · Driver: <strong className="font-medium text-[#141A18]">{drv?.name}</strong>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#E2DFD7]">
                      <div>
                        <div className="text-xs text-[#6E7A75]">Trip status</div>
                        <div className="text-sm font-semibold text-[#141A18] capitalize mt-0.5">
                          {trip.status.replace('_', ' ')}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[#6E7A75]">Stops completed</div>
                        <div className="text-sm font-mono font-semibold text-[#141A18] tabular-nums mt-0.5">
                          {trip.completedStops} / {trip.plannedStops}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[#6E7A75]">On-van stock (crates)</div>
                        <div className="text-sm font-mono font-semibold text-[#141A18] tabular-nums mt-0.5">
                          {available.PROD_CRATE} left of {trip.loadedStock.PROD_CRATE}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[#6E7A75]">On-van stock (pouch)</div>
                        <div className="text-sm font-mono font-semibold text-[#141A18] tabular-nums mt-0.5">
                          {available.PROD_POUCH} left of {trip.loadedStock.PROD_POUCH}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h4 className="text-xs font-semibold text-[#525E59]">Reconciliation snapshot</h4>
                      <div className="divide-y divide-[#EFEDE6] text-sm border-y border-[#E2DFD7]">
                        <div className="py-2.5 flex justify-between">
                          <span className="text-[#525E59]">Expected cash</span>
                          <span className="font-mono font-medium tabular-nums">{formatINR(cashRec.expectedCash)}</span>
                        </div>
                        <div className="py-2.5 flex justify-between">
                          <span className="text-[#525E59]">Submitted cash</span>
                          <span className="font-mono font-medium tabular-nums">
                            {cashRec.hasCashDeclared ? formatINR(cashRec.cashSubmitted ?? 0) : 'Pending'}
                          </span>
                        </div>
                        <div className="py-2.5 flex justify-between">
                          <span className="text-[#525E59]">Stock variance</span>
                          <span
                            className={`font-mono font-medium tabular-nums ${
                              stockRec.hasReturnRecorded && !stockRec.isBalanced
                                ? 'text-[#DC2626]'
                                : 'text-[#047857]'
                            }`}
                          >
                            {stockRec.hasReturnRecorded
                              ? `${stockRec.totalVarianceUnits} units (${formatINR(stockRec.varianceValue)})`
                              : 'Return not logged'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <h4 className="text-xs font-semibold text-[#525E59]">Key shops on route</h4>
                      <div className="divide-y divide-[#EFEDE6] border-y border-[#E2DFD7]">
                        {routeCustomers.map((c) => {
                          const ledger = calculateCustomerLedgerSummary(c.id, ledgerEntries);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setInspector({ kind: 'customer', id: c.id })}
                              className="w-full py-3 flex items-center justify-between text-left hover:bg-[#F6F5F0] px-1 transition-colors cursor-pointer"
                            >
                              <div>
                                <div className="text-sm font-medium text-[#141A18]">{c.name}</div>
                                <div className="text-xs text-[#6E7A75]">{c.area} · {c.distanceLabel}</div>
                              </div>
                              <div className="text-right">
                                <div className="text-xs font-mono font-semibold text-[#141A18] tabular-nums">
                                  {formatINR(ledger.closing)}
                                </div>
                                <div className="text-[11px] text-[#6E7A75]">Udhaar</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          openDriverAtStop(trip.id);
                        }}
                        className="flex-1 px-4 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Open in Driver Phone
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRole('supervisor');
                          close();
                        }}
                        className="flex-1 px-4 py-2.5 rounded-lg border border-[#D4D0C5] hover:border-[#141A18] text-[#141A18] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Open in Supervisor
                      </button>
                    </div>
                  </>
                );
              })()}

              {inspector.kind === 'customer' && (() => {
                const customer = CUSTOMERS.find((c) => c.id === inspector.id);
                if (!customer) return null;
                const ledger = calculateCustomerLedgerSummary(customer.id, ledgerEntries);

                return (
                  <>
                    <div className="space-y-1">
                      <div className="text-xs text-[#6E7A75] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{customer.area} · {customer.distanceLabel}</span>
                      </div>
                      <h3 className="font-display text-2xl font-semibold text-[#141A18]">
                        {customer.name}
                      </h3>
                      <div className="text-sm text-[#525E59]">
                        {customer.ownerName} · {customer.phone}
                      </div>
                      {customer.schemeLabel && (
                        <div className="text-xs font-medium text-[#047857] pt-1">
                          Active rule: {customer.schemeLabel}
                        </div>
                      )}
                    </div>

                    {/* Formula breakdown: Closing = Opening + Invoices - Collections */}
                    <div className="p-4 rounded-lg bg-[#F6F5F0] space-y-2.5">
                      <div className="text-[11px] font-medium text-[#525E59]">
                        Closing = Opening + Invoices − Collections
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div>
                          <div className="text-[11px] text-[#6E7A75]">Opening</div>
                          <div className="font-mono text-sm font-semibold tabular-nums mt-0.5">
                            {formatINR(ledger.opening)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[#6E7A75]">Invoices</div>
                          <div className="font-mono text-sm font-semibold text-[#141A18] tabular-nums mt-0.5">
                            +{formatINR(ledger.totalInvoices)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[#6E7A75]">Paid</div>
                          <div className="font-mono text-sm font-semibold text-[#047857] tabular-nums mt-0.5">
                            −{formatINR(ledger.totalCollections)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[#6E7A75]">Closing</div>
                          <div className="font-mono text-sm font-bold text-[#141A18] tabular-nums mt-0.5">
                            {formatINR(ledger.closing)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <h4 className="text-xs font-semibold text-[#525E59]">Append-only ledger entries</h4>
                      <div className="divide-y divide-[#EFEDE6] border-y border-[#E2DFD7]">
                        {ledger.entries.map((entry) => (
                          <div key={entry.id} className="py-3 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs text-[#6E7A75] font-mono">
                                <span>{entry.timestamp}</span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#141A18] font-medium">{entry.reference}</span>
                              </div>
                              <div className="text-sm text-[#141A18] mt-0.5">{entry.description}</div>
                            </div>
                            <div className="text-right shrink-0">
                              {entry.debit > 0 && entry.type !== 'opening' && (
                                <div className="text-xs font-mono font-semibold text-[#141A18] tabular-nums">
                                  +{formatINR(entry.debit)}
                                </div>
                              )}
                              {entry.credit > 0 && (
                                <div className="text-xs font-mono font-semibold text-[#047857] tabular-nums">
                                  −{formatINR(entry.credit)}
                                </div>
                              )}
                              <div className="text-[11px] font-mono text-[#6E7A75] tabular-nums mt-0.5">
                                Bal {formatINR(entry.runningBalance)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                );
              })()}

              {inspector.kind === 'alert' && (() => {
                const alert = alerts.find((a) => a.id === inspector.id);
                if (!alert) return null;
                const veh = VEHICLES.find((v) => v.id === alert.vehicleId);
                const cust = CUSTOMERS.find((c) => c.id === alert.customerId);

                return (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-[#6E7A75]">
                        <span className="capitalize">{alert.category} alert</span>
                        <span aria-hidden="true">·</span>
                        <span>{alert.timestamp}</span>
                        <span aria-hidden="true">·</span>
                        <span className={alert.status === 'resolved' ? 'text-[#047857]' : 'text-[#DC2626]'}>
                          {alert.status === 'resolved' ? 'Resolved' : 'Open'}
                        </span>
                      </div>
                      <h3 className="font-display text-2xl font-semibold text-[#141A18]">
                        {alert.title}
                      </h3>
                      <div className="font-mono text-sm font-semibold text-[#DC2626] tabular-nums">
                        {alert.metricLabel}
                      </div>
                    </div>

                    <p className="text-sm text-[#4A5550] leading-relaxed py-4 border-y border-[#E2DFD7]">
                      {alert.description}
                    </p>

                    <div className="space-y-2 text-sm">
                      {veh && (
                        <div className="flex justify-between py-1">
                          <span className="text-[#6E7A75]">Vehicle</span>
                          <span className="font-medium text-[#141A18]">{veh.registration} ({veh.routeName})</span>
                        </div>
                      )}
                      {cust && (
                        <div className="flex justify-between py-1">
                          <span className="text-[#6E7A75]">Customer</span>
                          <button
                            type="button"
                            onClick={() => setInspector({ kind: 'customer', id: cust.id })}
                            className="font-medium text-[#047857] hover:underline cursor-pointer"
                          >
                            {cust.name}
                          </button>
                        </div>
                      )}
                    </div>

                    {alert.status === 'resolved' ? (
                      <div className="p-4 rounded-lg bg-[#ECFDF5] text-[#04523A] text-sm flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">Marked resolved</div>
                          <div className="text-xs mt-0.5">{alert.resolutionNote}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 pt-2">
                        <label className="block text-xs font-medium text-[#525E59]">
                          Investigation note
                        </label>
                        <textarea
                          rows={3}
                          value={resolutionInput}
                          onChange={(e) => setResolutionInput(e.target.value)}
                          placeholder="e.g., Called driver and confirmed alternate gate drop..."
                          className="w-full rounded-lg border border-[#D4D0C5] px-3 py-2 text-sm text-[#141A18] focus:outline-none focus:border-[#059669]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            resolveAlert(alert.id, resolutionInput || 'Reviewed and cleared by supervisor.');
                            setResolutionInput('');
                          }}
                          className="w-full px-4 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Mark Alert Resolved
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
