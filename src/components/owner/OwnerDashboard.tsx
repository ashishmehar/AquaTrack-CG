import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Search,
} from 'lucide-react';
import { CUSTOMERS, DRIVERS, VEHICLES } from '../../data/demoData';
import {
  calculateAvailableStock,
  calculateBundleValue,
  calculateCashReconciliation,
  calculateCustomerLedgerSummary,
  calculateStockReconciliation,
  formatINR,
} from '../../engine/calculations';
import { useSimulationStore } from '../../store/simulationStore';
import { FleetMap } from './FleetMap';

type OwnerTab = 'dispatch' | 'credit' | 'payments' | 'exceptions' | 'report';

export function OwnerDashboard() {
  const {
    trips,
    invoices,
    payments,
    unmatchedBankEntries,
    ledgerEntries,
    alerts,
    events,
    offlineQueue,
    setInspector,
    verifyUpiPayment,
    matchUnmatchedBankEntry,
    approveSettlement,
    holdSettlement,
    setActiveRole,
    currentAct,
  } = useSimulationStore();

  const [activeTab, setActiveTab] = useState<OwnerTab>(
    currentAct === 6 ? 'report' : currentAct === 4 ? 'payments' : 'dispatch'
  );
  const [customerSearch, setCustomerSearch] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (currentAct === 6) setActiveTab('report');
    else if (currentAct === 4) setActiveTab('payments');
  }, [currentAct]);

  // Derived real-time business KPIs
  const totalDispatchValue = trips.reduce(
    (sum, t) => sum + calculateBundleValue(t.loadedStock),
    0
  );
  const totalSales = invoices.reduce((sum, i) => sum + i.totalAmount, 0);
  const cashCollected = payments
    .filter((p) => p.method === 'cash')
    .reduce((sum, p) => sum + p.amount, 0);
  const verifiedUpi = payments
    .filter((p) => p.verificationStatus === 'gateway_verified')
    .reduce((sum, p) => sum + p.amount, 0);
  const reportedUpi = payments
    .filter((p) => p.verificationStatus === 'reported_unverified')
    .reduce((sum, p) => sum + p.amount, 0);
  const unmatchedBank = unmatchedBankEntries
    .filter((b) => b.status === 'unmatched')
    .reduce((sum, b) => sum + b.amount, 0);
  const collectionOnlyTotal = payments
    .filter((p) => p.isCollectionOnly)
    .reduce((sum, p) => sum + p.amount, 0);

  const customerSummaries = CUSTOMERS.map((c) => ({
    customer: c,
    ...calculateCustomerLedgerSummary(c.id, ledgerEntries),
  }));
  const totalClosingUdhaar = customerSummaries.reduce((sum, s) => sum + s.closing, 0);
  const openAlerts = alerts.filter((a) => a.status === 'open');
  const settledTrips = trips.filter((t) => t.status === 'settled').length;
  const heldTrips = trips.filter((t) => t.status === 'held').length;

  const filteredCustomers = customerSummaries.filter(
    (s) =>
      s.customer.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
      s.customer.area.toLowerCase().includes(customerSearch.toLowerCase())
  );

  // Chart datasets
  const vehiclePerformanceData = VEHICLES.map((v, idx) => {
    const trip = trips.find((t) => t.vehicleId === v.id)!;
    const sales = invoices
      .filter((i) => i.tripId === trip.id)
      .reduce((sum, i) => sum + i.totalAmount, 0);
    const collected = payments
      .filter((p) => p.tripId === trip.id)
      .reduce((sum, p) => sum + p.amount, 0);
    return {
      name: `V${idx + 1}`,
      Dispatch: calculateBundleValue(trip.loadedStock),
      Sales: sales,
      Collected: collected,
    };
  });

  const paymentMixData = [
    { name: 'Cash Expected', value: cashCollected, color: '#059669' },
    { name: 'Gateway UPI', value: verifiedUpi, color: '#0284C7' },
    { name: 'Reported UPI', value: reportedUpi, color: '#D97706' },
    { name: 'Unmatched Bank', value: unmatchedBank, color: '#DC2626' },
  ].filter((d) => d.value > 0);

  const totalStopsCompleted = trips.reduce((s, t) => s + t.completedStops, 0);
  const totalStopsPlanned = trips.reduce((s, t) => s + t.plannedStops, 0);

  return (
    <div className="space-y-6">
      {/* KPI strip — 1 clean hairline row */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 bg-white border border-[#E2DFD7] rounded-xl divide-y md:divide-y-0 md:divide-x divide-[#EFEDE6] overflow-hidden">
        <button
          type="button"
          onClick={() => setActiveTab('dispatch')}
          className="text-left p-4 lg:p-5 hover:bg-[#F9F8F5] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6E7A75]">Dispatch value</div>
          <div className="font-mono text-xl lg:text-[22px] font-semibold text-[#141A18] tabular-nums mt-1">
            {formatINR(totalDispatchValue)}
          </div>
          <div className="text-[11px] text-[#525E59] mt-0.5 tabular-nums">
            {totalStopsCompleted}/{totalStopsPlanned} stops done
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('report')}
          className="text-left p-4 lg:p-5 hover:bg-[#F9F8F5] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6E7A75]">Today's sales</div>
          <div className="font-mono text-xl lg:text-[22px] font-semibold text-[#141A18] tabular-nums mt-1">
            {formatINR(totalSales)}
          </div>
          <div className="text-[11px] text-[#525E59] mt-0.5 tabular-nums">
            {invoices.length} invoice{invoices.length === 1 ? '' : 's'} billed
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className="text-left p-4 lg:p-5 hover:bg-[#F9F8F5] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6E7A75]">Cash + verified UPI</div>
          <div className="font-mono text-xl lg:text-[22px] font-semibold text-[#047857] tabular-nums mt-1">
            {formatINR(cashCollected + verifiedUpi)}
          </div>
          <div className="text-[11px] text-[#525E59] mt-0.5 tabular-nums">
            Cash {formatINR(cashCollected)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className="text-left p-4 lg:p-5 hover:bg-[#F9F8F5] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6E7A75]">Reported UPI</div>
          <div className="font-mono text-xl lg:text-[22px] font-semibold text-[#B45309] tabular-nums mt-1">
            {formatINR(reportedUpi)}
          </div>
          <div className="text-[11px] text-[#525E59] mt-0.5">
            {reportedUpi > 0 ? 'Unverified by bank' : 'All matched'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('credit')}
          className="text-left p-4 lg:p-5 hover:bg-[#F9F8F5] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6E7A75]">Closing Udhaar</div>
          <div className="font-mono text-xl lg:text-[22px] font-semibold text-[#141A18] tabular-nums mt-1">
            {formatINR(totalClosingUdhaar)}
          </div>
          <div className="text-[11px] text-[#047857] mt-0.5 tabular-nums">
            Recovered {formatINR(collectionOnlyTotal)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('exceptions')}
          className="text-left p-4 lg:p-5 hover:bg-[#F9F8F5] transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#6E7A75]">Open alerts</div>
          <div
            className={`font-mono text-xl lg:text-[22px] font-semibold tabular-nums mt-1 ${
              openAlerts.length > 0 ? 'text-[#DC2626]' : 'text-[#047857]'
            }`}
          >
            {openAlerts.length}
          </div>
          <div className="text-[11px] text-[#525E59] mt-0.5 tabular-nums">
            {offlineQueue.length > 0
              ? `${offlineQueue.length} offline queued`
              : `${settledTrips} settled · ${heldTrips} held`}
          </div>
        </button>
      </section>

      {/* Main split stage: Fleet Map + Live Activity Feed */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 flex flex-col">
          <FleetMap />
        </div>

        {/* Live event feed */}
        <div className="xl:col-span-4 bg-white border border-[#E2DFD7] rounded-xl flex flex-col overflow-hidden max-h-[600px] xl:max-h-none">
          <div className="px-5 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#141A18]">
                Delivery & system activity
              </h2>
              <p className="text-xs text-[#6E7A75]">
                Every action updates stock, ledger & dashboard together
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveRole('driver')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Driver App</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#EFEDE6] max-h-[440px]">
            {events.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => {
                  if (ev.customerId) setInspector({ kind: 'customer', id: ev.customerId });
                  else if (ev.vehicleId) setInspector({ kind: 'vehicle', id: ev.vehicleId });
                }}
                className="w-full text-left px-5 py-3.5 hover:bg-[#F9F8F5] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[#6E7A75] tabular-nums">{ev.timestamp}</span>
                  <span
                    className={
                      ev.severity === 'critical'
                        ? 'text-[#DC2626] font-medium'
                        : ev.severity === 'warning'
                          ? 'text-[#B45309] font-medium'
                          : ev.severity === 'positive'
                            ? 'text-[#047857] font-medium'
                            : 'text-[#6E7A75]'
                    }
                  >
                    {ev.severity === 'critical'
                      ? 'Exception'
                      : ev.severity === 'warning'
                        ? 'Review'
                        : ev.severity === 'positive'
                          ? 'Committed'
                          : 'System'}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[#141A18] mt-0.5">
                  {ev.title}
                </div>
                <p className="text-xs text-[#525E59] mt-0.5 leading-relaxed">
                  {ev.summary}
                </p>
                {ev.impactTags.length > 0 && (
                  <div className="mt-1.5 text-[11px] font-mono text-[#6E7A75]">
                    {ev.impactTags.join(' · ')}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Operational monitoring tabs */}
      <section className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F1EFE9] overflow-x-auto max-w-full">
            {(
              [
                { id: 'dispatch', label: 'Dispatch Monitor' },
                { id: 'credit', label: 'Credit (Udhaar)' },
                { id: 'payments', label: 'Payment Monitor' },
                { id: 'exceptions', label: `Exceptions (${openAlerts.length})` },
                { id: 'report', label: 'Daily Report' },
              ] as { id: OwnerTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-[#141A18] shadow-[0_1px_2px_rgba(20,26,24,0.08)]'
                    : 'text-[#525E59] hover:text-[#141A18]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'credit' && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#6E7A75] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search shop or area..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E2DFD7] bg-[#F9F8F5] focus:outline-none focus:border-[#059669]"
              />
            </div>
          )}
        </div>

        {/* Tab 1: Dispatch Monitor */}
        {activeTab === 'dispatch' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2DFD7] bg-[#F9F8F5] text-xs font-medium text-[#525E59]">
                  <th className="py-3 px-5">Vehicle & Route</th>
                  <th className="py-3 px-4">Driver</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Stops</th>
                  <th className="py-3 px-4 text-right">Loaded</th>
                  <th className="py-3 px-4 text-right">Sold</th>
                  <th className="py-3 px-4 text-right">Available</th>
                  <th className="py-3 px-4 text-right">Expected cash</th>
                  <th className="py-3 px-5 text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEDE6]">
                {trips.map((trip) => {
                  const veh = VEHICLES.find((v) => v.id === trip.vehicleId)!;
                  const drv = DRIVERS.find((d) => d.id === trip.driverId)!;
                  const avail = calculateAvailableStock(trip);
                  const stockRec = calculateStockReconciliation(trip);
                  const cashRec = calculateCashReconciliation(trip.id, trip, payments);

                  return (
                    <tr
                      key={trip.id}
                      onClick={() => setInspector({ kind: 'vehicle', id: veh.id })}
                      className="hover:bg-[#F9F8F5] transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-[#141A18]">{veh.registration}</div>
                        <div className="text-xs text-[#6E7A75]">{veh.routeName}</div>
                      </td>
                      <td className="py-3.5 px-4 text-[#141A18]">{drv.name}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            trip.status === 'held'
                              ? 'text-[#DC2626]'
                              : trip.status === 'settled'
                                ? 'text-[#047857]'
                                : trip.isOffline
                                  ? 'text-[#B45309]'
                                  : 'text-[#141A18]'
                          }`}
                        >
                          {trip.isOffline ? 'Offline' : trip.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                        {trip.completedStops}/{trip.plannedStops}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                        {trip.loadedStock.PROD_CRATE}c / {trip.loadedStock.PROD_POUCH}p
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                        {trip.soldStock.PROD_CRATE}c / {trip.soldStock.PROD_POUCH}p
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#525E59]">
                        {avail.PROD_CRATE}c / {avail.PROD_POUCH}p
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                        {formatINR(cashRec.expectedCash)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono text-xs tabular-nums">
                        {stockRec.hasReturnRecorded || cashRec.hasCashDeclared ? (
                          <span
                            className={
                              !stockRec.isBalanced || !cashRec.isBalanced
                                ? 'text-[#DC2626] font-semibold'
                                : 'text-[#047857] font-medium'
                            }
                          >
                            {stockRec.totalVarianceUnits !== 0
                              ? `${stockRec.totalVarianceUnits}u`
                              : '0u'}
                            {' · '}
                            {formatINR(cashRec.variance)}
                          </span>
                        ) : (
                          <span className="text-[#6E7A75]">Pending</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Credit (Udhaar) Monitor */}
        {activeTab === 'credit' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2DFD7] bg-[#F9F8F5] text-xs font-medium text-[#525E59]">
                  <th className="py-3 px-5">Customer / Shop</th>
                  <th className="py-3 px-4">Area</th>
                  <th className="py-3 px-4 text-right">Opening Udhaar</th>
                  <th className="py-3 px-4 text-right">New Invoices</th>
                  <th className="py-3 px-4 text-right">Collections</th>
                  <th className="py-3 px-5 text-right">Closing Udhaar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEDE6]">
                {filteredCustomers.map(({ customer, opening, totalInvoices, totalCollections, closing }) => (
                  <tr
                    key={customer.id}
                    onClick={() => setInspector({ kind: 'customer', id: customer.id })}
                    className="hover:bg-[#F9F8F5] transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-5">
                      <div className="font-semibold text-[#141A18]">{customer.name}</div>
                      {customer.schemeLabel && (
                        <div className="text-[11px] text-[#047857]">{customer.schemeLabel}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#525E59]">{customer.area}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#525E59]">
                      {formatINR(opening)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {totalInvoices > 0 ? `+${formatINR(totalInvoices)}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#047857]">
                      {totalCollections > 0 ? `−${formatINR(totalCollections)}` : '—'}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs font-semibold tabular-nums text-[#141A18]">
                      {formatINR(closing)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Payment Monitor (Cash, Reported UPI, Verified UPI, Unmatched Bank separated) */}
        {activeTab === 'payments' && (
          <div className="p-5 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-5 border-b border-[#E2DFD7]">
              <div>
                <div className="text-xs text-[#6E7A75]">Expected cash</div>
                <div className="font-mono text-2xl font-semibold text-[#047857] tabular-nums mt-0.5">
                  {formatINR(cashCollected)}
                </div>
                <div className="text-xs text-[#525E59] mt-0.5">Physical hand-over expected</div>
              </div>
              <div>
                <div className="text-xs text-[#6E7A75]">Gateway-verified UPI</div>
                <div className="font-mono text-2xl font-semibold text-[#0284C7] tabular-nums mt-0.5">
                  {formatINR(verifiedUpi)}
                </div>
                <div className="text-xs text-[#525E59] mt-0.5">Confirmed by gateway / bank</div>
              </div>
              <div>
                <div className="text-xs text-[#6E7A75]">Driver-reported UPI</div>
                <div className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums mt-0.5">
                  {formatINR(reportedUpi)}
                </div>
                <div className="text-xs text-[#525E59] mt-0.5">Awaiting bank verification</div>
              </div>
              <div>
                <div className="text-xs text-[#6E7A75]">Unmatched bank credits</div>
                <div className="font-mono text-2xl font-semibold text-[#DC2626] tabular-nums mt-0.5">
                  {formatINR(unmatchedBank)}
                </div>
                <div className="text-xs text-[#525E59] mt-0.5">In bank, no linked receipt</div>
              </div>
            </div>

            {unmatchedBankEntries.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#525E59]">Unmatched bank feed entries</h3>
                <div className="divide-y divide-[#EFEDE6] border-y border-[#E2DFD7]">
                  {unmatchedBankEntries.map((entry) => (
                    <div key={entry.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <div>
                        <div className="font-medium text-[#141A18]">
                          UTR {entry.utrRef} · {entry.senderHint}
                        </div>
                        <div className="text-xs text-[#6E7A75] font-mono">{entry.timestamp}</div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-mono font-semibold tabular-nums">{formatINR(entry.amount)}</span>
                        {entry.status === 'matched' ? (
                          <span className="text-xs font-semibold text-[#047857]">Matched</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => matchUnmatchedBankEntry(entry.id)}
                            className="px-3 py-1 rounded-md border border-[#D4D0C5] hover:border-[#047857] text-xs font-semibold text-[#141A18] cursor-pointer"
                          >
                            Mark Matched
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2DFD7] text-xs font-medium text-[#525E59]">
                    <th className="py-2.5 pr-4">Receipt</th>
                    <th className="py-2.5 px-4">Customer</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Channel & Status</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 pl-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEDE6]">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-[#6E7A75]">
                        No payments recorded yet. Complete a delivery in Driver App or jump to Act 03 / Act 04.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => {
                      const cust = CUSTOMERS.find((c) => c.id === p.customerId);
                      return (
                        <tr key={p.id} className="hover:bg-[#F9F8F5]">
                          <td className="py-3 pr-4 font-mono text-xs text-[#141A18]">
                            {p.receiptNumber}
                            <div className="text-[11px] text-[#6E7A75]">{p.timestamp}</div>
                          </td>
                          <td className="py-3 px-4 font-medium text-[#141A18]">{cust?.name}</td>
                          <td className="py-3 px-4 text-xs text-[#525E59]">
                            {p.isCollectionOnly ? 'Udhaar recovery' : 'Against invoice'}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span
                              className={
                                p.verificationStatus === 'gateway_verified'
                                  ? 'text-[#0284C7] font-semibold'
                                  : p.verificationStatus === 'reported_unverified'
                                    ? 'text-[#B45309] font-semibold'
                                    : 'text-[#047857] font-semibold'
                              }
                            >
                              {p.verificationStatus === 'gateway_verified'
                                ? 'Gateway Verified'
                                : p.verificationStatus === 'reported_unverified'
                                  ? 'Reported (Unverified)'
                                  : 'Cash Expected'}
                            </span>
                            <div className="text-[11px] text-[#6E7A75]">{p.referenceNote}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-xs tabular-nums">
                            {formatINR(p.amount)}
                          </td>
                          <td className="py-3 pl-4 text-right">
                            {p.verificationStatus === 'reported_unverified' ? (
                              <button
                                type="button"
                                onClick={() => verifyUpiPayment(p.id)}
                                className="px-3 py-1 rounded-md bg-[#141A18] hover:bg-[#047857] text-white text-xs font-semibold transition-colors cursor-pointer"
                              >
                                Verify UPI
                              </button>
                            ) : (
                              <span className="text-xs text-[#6E7A75]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 4: Exception Centre */}
        {activeTab === 'exceptions' && (
          <div className="p-5">
            {alerts.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-[#059669] mx-auto" />
                <div className="text-sm font-semibold text-[#141A18]">No exceptions raised yet</div>
                <p className="text-xs text-[#6E7A75] max-w-md mx-auto">
                  Use the Trigger Event menu above to simulate a stock mismatch, a &gt;300m GPS review alert, or a cash shortfall.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EFEDE6] border-y border-[#E2DFD7]">
                {alerts.map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => setInspector({ kind: 'alert', id: al.id })}
                    className="w-full text-left py-4 px-2 hover:bg-[#F9F8F5] flex flex-wrap items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-start gap-3 max-w-2xl">
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          al.status === 'resolved'
                            ? 'text-[#059669]'
                            : al.severity === 'critical'
                              ? 'text-[#DC2626]'
                              : 'text-[#D97706]'
                        }`}
                      />
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#6E7A75]">
                          <span className="capitalize font-medium">{al.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{al.timestamp}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              al.status === 'resolved' ? 'text-[#047857]' : 'text-[#DC2626] font-medium'
                            }
                          >
                            {al.status === 'resolved' ? 'Resolved' : 'Needs review'}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-[#141A18] mt-0.5">
                          {al.title}
                        </div>
                        <p className="text-xs text-[#525E59] mt-0.5">{al.description}</p>
                      </div>
                    </div>
                    <div className="font-mono text-sm font-semibold text-[#141A18] tabular-nums shrink-0">
                      {al.metricLabel}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Daily Performance & Act 06 Owner's Final Report */}
        {activeTab === 'report' && (
          <div className="p-5 lg:p-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#141A18]">
                    Dispatch value vs. sales vs. collections by vehicle
                  </h3>
                  <p className="text-xs text-[#6E7A75]">Live comparison across all 5 Raipur routes (₹)</p>
                </div>
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={vehiclePerformanceData} barGap={4}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ECEAE2" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: '#525E59', fontSize: 12 }} axisLine={{ stroke: '#E2DFD7' }} tickLine={false} />
                      <YAxis tick={{ fill: '#525E59', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v}`} />
                      <Tooltip
                        formatter={(val: unknown) => formatINR(Number(val ?? 0))}
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #E2DFD7',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="Dispatch" fill="#D4D0C5" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Sales" fill="#141A18" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Collected" fill="#059669" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-4 space-y-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#141A18]">
                    Collection verification mix
                  </h3>
                  <p className="text-xs text-[#6E7A75]">Strictly separating confirmed vs. reported funds</p>
                </div>
                {paymentMixData.length === 0 ? (
                  <div className="h-[260px] flex items-center justify-center text-xs text-[#6E7A75] bg-[#F9F8F5] rounded-lg">
                    Record payments to view channel mix.
                  </div>
                ) : (
                  <div className="h-[200px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentMixData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={80}
                          paddingAngle={2}
                        >
                          {paymentMixData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val: unknown) => formatINR(Number(val ?? 0))} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div className="space-y-1.5 text-xs">
                  {paymentMixData.map((d) => (
                    <div key={d.name} className="flex items-center justify-between">
                      <span className="text-[#525E59]">{d.name}</span>
                      <span className="font-mono font-semibold tabular-nums text-[#141A18]">
                        {formatINR(d.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Core business equations audit + copy summary */}
            {(() => {
              const openingUdhaarAll = customerSummaries.reduce((s, c) => s + c.opening, 0);
              const invoicesAll = customerSummaries.reduce((s, c) => s + c.totalInvoices, 0);
              const collectionsAll = customerSummaries.reduce((s, c) => s + c.totalCollections, 0);
              const expectedClosingAll = openingUdhaarAll + invoicesAll - collectionsAll;

              const totalLoadedUnits = trips.reduce(
                (s, t) => s + t.loadedStock.PROD_CRATE + t.loadedStock.PROD_POUCH,
                0
              );
              const totalSoldUnits = trips.reduce(
                (s, t) => s + t.soldStock.PROD_CRATE + t.soldStock.PROD_POUCH,
                0
              );
              const totalFreeUnits = trips.reduce(
                (s, t) => s + t.freeStock.PROD_CRATE + t.freeStock.PROD_POUCH,
                0
              );
              const totalDamagedUnits = trips.reduce(
                (s, t) => s + t.damagedStock.PROD_CRATE + t.damagedStock.PROD_POUCH,
                0
              );
              const totalReturnedUnits = trips.reduce(
                (s, t) =>
                  s + (t.returnedStock ? t.returnedStock.PROD_CRATE + t.returnedStock.PROD_POUCH : 0),
                0
              );
              const totalOnVanUnits = trips.reduce((s, t) => {
                if (t.returnedStock !== null) return s;
                const avail = calculateAvailableStock(t);
                return s + avail.PROD_CRATE + avail.PROD_POUCH;
              }, 0);
              const totalStockVariance = trips.reduce(
                (s, t) => s + calculateStockReconciliation(t).totalVarianceUnits,
                0
              );
              const totalCashSubmitted = trips.reduce(
                (s, t) => s + (t.cashSubmitted ?? 0),
                0
              );
              const declaredCashExpected = trips
                .filter((t) => t.cashSubmitted !== null)
                .reduce(
                  (s, t) => s + calculateCashReconciliation(t.id, t, payments).expectedCash,
                  0
                );
              const totalCashVariance = totalCashSubmitted - declaredCashExpected;

              const handleCopySummary = async () => {
                const lines = [
                  'AquaTrack CG — Daily Business Summary',
                  `Dispatch Value: ${formatINR(totalDispatchValue)} (${totalLoadedUnits} units)`,
                  `Total Sales: ${formatINR(totalSales)} (${invoices.length} invoices)`,
                  `Cash Expected: ${formatINR(cashCollected)} | Gateway UPI: ${formatINR(verifiedUpi)} | Reported UPI: ${formatINR(reportedUpi)}`,
                  `Udhaar: Opening ${formatINR(openingUdhaarAll)} + Invoices ${formatINR(invoicesAll)} - Collections ${formatINR(collectionsAll)} = Closing ${formatINR(totalClosingUdhaar)}`,
                  `Stock: Loaded ${totalLoadedUnits} = Sold ${totalSoldUnits} + Free ${totalFreeUnits} + Dmg ${totalDamagedUnits} + Ret ${totalReturnedUnits}${totalOnVanUnits > 0 ? ` + On Van ${totalOnVanUnits}` : ''} + Variance ${totalStockVariance}`,
                  `Cash Variance (declared trips): ${formatINR(totalCashVariance)}`,
                  `Settlements: ${settledTrips} approved, ${heldTrips} held | Open Alerts: ${openAlerts.length}`,
                ];
                try {
                  await navigator.clipboard.writeText(lines.join('\n'));
                  setCopiedSummary(true);
                  window.setTimeout(() => setCopiedSummary(false), 2200);
                } catch {
                  // Clipboard unavailable in restricted context
                }
              };

              return (
                <div className="pt-4 border-t border-[#E2DFD7] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#141A18]">
                        Daily reconciliation ledger check
                      </h3>
                      <p className="text-xs text-[#6E7A75]">
                        Live totals verifying all three core business equations
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4D0C5] hover:border-[#141A18] text-xs font-semibold text-[#141A18] cursor-pointer"
                    >
                      {copiedSummary ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#059669]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Day Summary</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="p-4 rounded-lg bg-[#F6F5F0] space-y-1.5">
                      <div className="font-semibold text-[#141A18]">Stock Reconciliation</div>
                      <div className="text-[#525E59] font-mono tabular-nums">
                        Loaded {totalLoadedUnits} = Sold {totalSoldUnits} + Free {totalFreeUnits} + Dmg {totalDamagedUnits} + Ret {totalReturnedUnits}
                        {totalOnVanUnits > 0 ? ` + On Van ${totalOnVanUnits}` : ''}
                      </div>
                      <div className={totalStockVariance !== 0 ? 'font-mono font-semibold text-[#DC2626]' : 'font-mono font-semibold text-[#047857]'}>
                        Missing / variance: {totalStockVariance} units
                      </div>
                    </div>

                    <div className="p-4 rounded-lg bg-[#F6F5F0] space-y-1.5">
                      <div className="font-semibold text-[#141A18]">Customer Udhaar</div>
                      <div className="text-[#525E59] font-mono tabular-nums">
                        {formatINR(openingUdhaarAll)} + {formatINR(invoicesAll)} − {formatINR(collectionsAll)}
                      </div>
                      <div className="font-mono font-semibold text-[#047857] tabular-nums">
                        Closing: {formatINR(totalClosingUdhaar)} ({expectedClosingAll === totalClosingUdhaar ? 'Balanced' : 'Drift'})
                      </div>
                    </div>

                    <div className="p-4 rounded-lg bg-[#F6F5F0] space-y-1.5">
                      <div className="font-semibold text-[#141A18]">Cash Reconciliation</div>
                      <div className="text-[#525E59] font-mono tabular-nums">
                        Submitted {formatINR(totalCashSubmitted)} vs Expected {formatINR(declaredCashExpected)}
                      </div>
                      <div className={totalCashVariance !== 0 ? 'font-mono font-semibold text-[#DC2626]' : 'font-mono font-semibold text-[#047857]'}>
                        Variance: {formatINR(totalCashVariance)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Owner quick settlement decision row */}
            <div className="pt-4 border-t border-[#E2DFD7] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#141A18]">
                  End-of-day settlement decisions
                </h3>
                <span className="text-xs text-[#6E7A75] tabular-nums">
                  {settledTrips} approved · {heldTrips} on hold
                </span>
              </div>
              <div className="divide-y divide-[#EFEDE6] border-y border-[#E2DFD7]">
                {trips.map((trip) => {
                  const veh = VEHICLES.find((v) => v.id === trip.vehicleId)!;
                  const sRec = calculateStockReconciliation(trip);
                  const cRec = calculateCashReconciliation(trip.id, trip, payments);
                  const hasIssue =
                    (sRec.hasReturnRecorded && !sRec.isBalanced) ||
                    (cRec.hasCashDeclared && !cRec.isBalanced);
                  return (
                    <div key={trip.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <div>
                        <span className="font-semibold text-[#141A18]">{veh.registration}</span>
                        <span className="text-[#6E7A75] mx-2">·</span>
                        <span className="text-xs text-[#525E59]">
                          {sRec.hasReturnRecorded
                            ? hasIssue
                              ? `Variance: ${sRec.totalVarianceUnits}u stock, ${formatINR(cRec.variance)} cash`
                              : 'Balanced stock & cash'
                            : 'Awaiting return check-in'}
                        </span>
                        {trip.holdReason && (
                          <div className="text-xs text-[#DC2626] mt-0.5">{trip.holdReason}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {trip.status === 'settled' ? (
                          <span className="text-xs font-semibold text-[#047857]">Approved</span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => approveSettlement(trip.id)}
                              className="px-3 py-1 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                holdSettlement(
                                  trip.id,
                                  hasIssue
                                    ? 'Held due to unresolved stock/cash variance.'
                                    : 'Held by owner for spot verification.'
                                )
                              }
                              className="px-3 py-1 rounded-md border border-[#D4D0C5] hover:border-[#DC2626] hover:text-[#DC2626] text-xs font-semibold cursor-pointer"
                            >
                              Hold
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
