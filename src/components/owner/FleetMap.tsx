import { ArrowUpRight, Check, MapPin, Navigation } from 'lucide-react';
import { CUSTOMERS, DEPOT_LOCATION, DRIVERS, VEHICLES } from '../../data/demoData';
import {
  calculateAvailableStock,
  calculateCashReconciliation,
  calculateCustomerLedgerSummary,
  formatINR,
  getCustomerStopState,
  interpolateWaypoints,
  polylinePointsString,
} from '../../engine/calculations';
import { useSimulationStore } from '../../store/simulationStore';
import type { MapPoint, Vehicle } from '../../types/simulation';

function splitRouteAtProgress(vehicle: Vehicle, progress: number): {
  completed: MapPoint[];
  remaining: MapPoint[];
} {
  const wps = vehicle.waypoints;
  if (wps.length <= 1) return { completed: wps, remaining: wps };
  if (progress <= 0) return { completed: [wps[0]], remaining: wps };
  if (progress >= 1) return { completed: wps, remaining: [wps[wps.length - 1]] };

  const totalSegs = wps.length - 1;
  const scaled = progress * totalSegs;
  const segIdx = Math.min(totalSegs - 1, Math.floor(scaled));
  const currentPt = interpolateWaypoints(wps, progress);

  return {
    completed: [...wps.slice(0, segIdx + 1), currentPt],
    remaining: [currentPt, ...wps.slice(segIdx + 1)],
  };
}

export function FleetMap() {
  const {
    trips,
    invoices,
    payments,
    gpsRecords,
    ledgerEntries,
    selectedMapVehicleId,
    setSelectedMapVehicleId,
    setInspector,
    inspector,
    startAllTrips,
    openDriverAtStop,
  } = useSimulationStore();

  const hasDraftOrDispatched = trips.some(
    (t) => t.status === 'draft' || t.status === 'dispatched'
  );
  const focusedVehicle =
    selectedMapVehicleId === 'all'
      ? null
      : VEHICLES.find((v) => v.id === selectedMapVehicleId) ?? null;

  const flaggedGps = gpsRecords.filter(
    (g) =>
      g.status === 'review_required' &&
      (!focusedVehicle || g.vehicleId === focusedVehicle.id)
  );

  return (
    <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden flex flex-col">
      {/* Header + driver focus filter */}
      <div className="px-5 py-3.5 border-b border-[#E2DFD7] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#141A18]">
              {focusedVehicle
                ? `${focusedVehicle.registration} · ${focusedVehicle.routeName}`
                : 'Fleet route map · 5 independent driver corridors'}
            </h2>
            <p className="text-xs text-[#6E7A75]">
              {focusedVehicle
                ? 'Showing individual stops, drops, collections, and live GPS position'
                : 'Solid path = covered · Dashed = ahead · Click any driver to isolate their route'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {focusedVehicle && (() => {
              const trip = trips.find((t) => t.vehicleId === focusedVehicle.id);
              return trip ? (
                <button
                  type="button"
                  onClick={() => openDriverAtStop(trip.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#141A18] hover:bg-[#047857] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Open Driver App</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              ) : null;
            })()}
            {hasDraftOrDispatched && (
              <button
                type="button"
                onClick={startAllTrips}
                className="px-3 py-1.5 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start All Trips
              </button>
            )}
          </div>
        </div>

        {/* Driver isolate segmented selector */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedMapVehicleId('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedMapVehicleId === 'all'
                ? 'bg-[#141A18] text-white'
                : 'bg-[#F1EFE9] text-[#525E59] hover:text-[#141A18]'
            }`}
          >
            All 5 Drivers
          </button>
          {VEHICLES.map((v, idx) => {
            const trip = trips.find((t) => t.vehicleId === v.id);
            const drv = DRIVERS.find((d) => d.id === trip?.driverId);
            const isSelected = selectedMapVehicleId === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedMapVehicleId(isSelected ? 'all' : v.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                  isSelected
                    ? 'bg-white text-[#141A18] border-[#141A18]'
                    : 'bg-[#F9F8F5] text-[#525E59] border-[#E2DFD7] hover:border-[#141A18] hover:text-[#141A18]'
                }`}
              >
                <span
                  className="inline-block w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: v.color }}
                />
                <span>V{idx + 1} {drv?.name.split(' ')[0]}</span>
                <span className="font-mono text-[11px] text-[#6E7A75] tabular-nums">
                  {trip?.completedStops ?? 0}/{trip?.plannedStops ?? 28}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive SVG schematic map */}
      <div className="relative bg-[#F9F8F4] w-full aspect-[1000/540] overflow-hidden">
        <svg
          viewBox="0 0 1000 540"
          className="w-full h-full block select-none"
          role="img"
          aria-label="Schematic fleet route map showing 5 individual driver corridors, stops, drops, and collections"
        >
          <defs>
            <pattern id="mapGrid" width="50" height="50" patternUnits="userSpaceOnUse">
              <path
                d="M 50 0 L 0 0 0 50"
                fill="none"
                stroke="#E8E5DC"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="1000" height="540" fill="url(#mapGrid)" />

          {/* Subtle arterial schematic roads */}
          <path
            d="M 0 280 Q 320 270 500 280 T 1000 250"
            fill="none"
            stroke="#E1DDD3"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M 500 0 Q 485 170 500 280 T 520 540"
            fill="none"
            stroke="#E1DDD3"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <circle
            cx={DEPOT_LOCATION.x}
            cy={DEPOT_LOCATION.y}
            r="155"
            fill="none"
            stroke="#E5E2D9"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
          <circle
            cx={DEPOT_LOCATION.x}
            cy={DEPOT_LOCATION.y}
            r="260"
            fill="none"
            stroke="#EBE8E0"
            strokeWidth="1"
            strokeDasharray="4 6"
          />

          {/* Corridor area labels */}
          <text x="905" y="196" fill="#8C9691" fontSize="11" fontWeight="500" textAnchor="end">
            East · Telibandha – Civil Lines
          </text>
          <text x="710" y="54" fill="#8C9691" fontSize="11" fontWeight="500" textAnchor="middle">
            North-East · Shankar Nagar – Pandri
          </text>
          <text x="78" y="176" fill="#8C9691" fontSize="11" fontWeight="500" textAnchor="start">
            West · Tatibandh – Kota
          </text>
          <text x="270" y="76" fill="#8C9691" fontSize="11" fontWeight="500" textAnchor="middle">
            North-West · Devendra Nagar – Fafadih
          </text>
          <text x="530" y="518" fill="#8C9691" fontSize="11" fontWeight="500" textAnchor="middle">
            South · Pachpedi Naka – Santoshi Nagar
          </text>

          {/* Individual driver routes: covered (solid) vs remaining (dashed) */}
          {VEHICLES.map((v) => {
            const trip = trips.find((t) => t.vehicleId === v.id);
            const isDimmed = focusedVehicle !== null && focusedVehicle.id !== v.id;
            const isFocused = focusedVehicle?.id === v.id;
            const prog = trip?.routeProgress ?? 0;
            const isReturned =
              trip?.status === 'returned' ||
              trip?.status === 'settled' ||
              trip?.status === 'held';
            const { completed, remaining } = splitRouteAtProgress(
              v,
              isReturned ? 1 : prog
            );

            return (
              <g
                key={`route_${v.id}`}
                onClick={() => setSelectedMapVehicleId(isFocused ? 'all' : v.id)}
                className="cursor-pointer"
                style={{ opacity: isDimmed ? 0.14 : 1, transition: 'opacity 220ms ease' }}
              >
                {/* Remaining ahead path (dashed) */}
                {remaining.length >= 2 && (
                  <polyline
                    points={polylinePointsString(remaining)}
                    fill="none"
                    stroke={v.color}
                    strokeWidth={isFocused ? 3.5 : 2}
                    strokeOpacity={isFocused ? 0.5 : 0.35}
                    strokeDasharray="7 6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {/* Covered path (solid) */}
                {completed.length >= 2 && (
                  <polyline
                    points={polylinePointsString(completed)}
                    fill="none"
                    stroke={v.color}
                    strokeWidth={isFocused ? 5 : 3}
                    strokeOpacity={0.95}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </g>
            );
          })}

          {/* Flagged GPS deviation rings (>300m review) */}
          {flaggedGps.map((g) => (
            <g key={g.id}>
              <circle
                cx={g.registeredLocation.x}
                cy={g.registeredLocation.y}
                r="26"
                fill="#FEF3C7"
                fillOpacity="0.45"
                stroke="#D97706"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <line
                x1={g.registeredLocation.x}
                y1={g.registeredLocation.y}
                x2={g.pinLocation.x}
                y2={g.pinLocation.y}
                stroke="#D97706"
                strokeWidth="2"
                strokeDasharray="3 3"
              />
              <circle
                cx={g.pinLocation.x}
                cy={g.pinLocation.y}
                r="6"
                fill="#D97706"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <rect
                x={g.pinLocation.x + 10}
                y={g.pinLocation.y - 11}
                width="82"
                height="20"
                rx="4"
                fill="#FFFBEB"
                stroke="#D97706"
                strokeWidth="1"
              />
              <text
                x={g.pinLocation.x + 16}
                y={g.pinLocation.y + 3}
                fill="#92400E"
                fontSize="10"
                fontWeight="600"
                fontFamily="IBM Plex Mono, monospace"
              >
                {g.deviationMeters}m review
              </text>
            </g>
          ))}

          {/* Per-driver shop stop nodes showing live drop & collection status */}
          {VEHICLES.map((v) => {
            const routeCusts = CUSTOMERS.filter((c) => c.vehicleId === v.id);
            const isDimmed = focusedVehicle !== null && focusedVehicle.id !== v.id;
            const isFocused = focusedVehicle?.id === v.id;

            return routeCusts.map((cust, stopIdx) => {
              const stop = getCustomerStopState(
                cust.id,
                invoices,
                payments,
                gpsRecords
              );
              const isSelected = inspector?.kind === 'customer' && inspector.id === cust.id;

              const nodeFill =
                stop.status === 'paid'
                  ? '#059669'
                  : stop.status === 'partial' || stop.status === 'credit'
                    ? '#D97706'
                    : stop.status === 'collection_only'
                      ? '#0284C7'
                      : stop.status === 'gps_review'
                        ? '#DC2626'
                        : '#FFFFFF';

              const strokeColor =
                stop.status === 'pending' ? v.color : '#FFFFFF';

              const shortName =
                cust.name.length > 16 ? `${cust.name.slice(0, 15)}…` : cust.name;

              const calloutText =
                stop.cratesDropped > 0
                  ? `${stop.cratesDropped}c · ${
                      stop.totalCollected > 0 ? formatINR(stop.totalCollected) : 'Credit'
                    }`
                  : stop.collectionOnlyAmount > 0
                    ? `Collected ${formatINR(stop.collectionOnlyAmount)}`
                    : null;

              return (
                <g
                  key={cust.id}
                  onClick={() => {
                    setSelectedMapVehicleId(v.id);
                    setInspector({ kind: 'customer', id: cust.id });
                  }}
                  className="cursor-pointer"
                  style={{ opacity: isDimmed ? 0.14 : 1, transition: 'opacity 220ms ease' }}
                >
                  <circle
                    cx={cust.registeredLocation.x}
                    cy={cust.registeredLocation.y}
                    r={isFocused || isSelected ? 11 : 8.5}
                    fill={nodeFill}
                    stroke={isSelected ? '#141A18' : strokeColor}
                    strokeWidth={isSelected ? 3 : 2}
                  />
                  {stop.status === 'paid' ? (
                    <path
                      d={`M ${cust.registeredLocation.x - 4} ${cust.registeredLocation.y + 0.5} l 2.5 2.5 l 5 -5`}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : (
                    <text
                      x={cust.registeredLocation.x}
                      y={cust.registeredLocation.y + 3.5}
                      textAnchor="middle"
                      fill={stop.status === 'pending' ? '#141A18' : '#FFFFFF'}
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {stop.status === 'collection_only' ? '₹' : stopIdx + 1}
                    </text>
                  )}

                  {/* Shop name label */}
                  <text
                    x={cust.registeredLocation.x}
                    y={cust.registeredLocation.y + (isFocused ? 23 : 19)}
                    textAnchor="middle"
                    fill={isFocused ? '#141A18' : '#525E59'}
                    fontSize={isFocused ? '10.5' : '9.5'}
                    fontWeight={isFocused || isSelected ? '700' : '500'}
                  >
                    {isFocused ? `${stopIdx + 1}. ${cust.name}` : shortName}
                  </text>

                  {/* Drop / Collection callout chip when driver route is focused */}
                  {isFocused && calloutText && (
                    <g
                      transform={`translate(${cust.registeredLocation.x - 44}, ${
                        cust.registeredLocation.y - 34
                      })`}
                    >
                      <rect
                        width="88"
                        height="18"
                        rx="4"
                        fill={
                          stop.status === 'paid'
                            ? '#ECFDF5'
                            : stop.status === 'collection_only'
                              ? '#E0F2FE'
                              : '#FFFBEB'
                        }
                        stroke={
                          stop.status === 'paid'
                            ? '#059669'
                            : stop.status === 'collection_only'
                              ? '#0284C7'
                              : '#D97706'
                        }
                        strokeWidth="1"
                      />
                      <text
                        x="44"
                        y="12"
                        textAnchor="middle"
                        fill="#141A18"
                        fontSize="9"
                        fontWeight="600"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {calloutText}
                      </text>
                    </g>
                  )}
                </g>
              );
            });
          })}

          {/* Central Plant / Depot Marker */}
          <g onClick={() => setSelectedMapVehicleId('all')} className="cursor-pointer">
            <rect
              x={DEPOT_LOCATION.x - 16}
              y={DEPOT_LOCATION.y - 16}
              width="32"
              height="32"
              rx="8"
              fill="#141A18"
              stroke="#FFFFFF"
              strokeWidth="2.5"
            />
            <text
              x={DEPOT_LOCATION.x}
              y={DEPOT_LOCATION.y + 4}
              fill="#FFFFFF"
              fontSize="10"
              fontWeight="700"
              textAnchor="middle"
              fontFamily="IBM Plex Mono, monospace"
            >
              AT
            </text>
            <text
              x={DEPOT_LOCATION.x}
              y={DEPOT_LOCATION.y + 30}
              fill="#141A18"
              fontSize="11"
              fontWeight="700"
              textAnchor="middle"
            >
              Raipur Plant
            </text>
          </g>

          {/* Moving vehicle markers */}
          {VEHICLES.map((v, idx) => {
            const trip = trips.find((t) => t.vehicleId === v.id);
            const drv = DRIVERS.find((d) => d.id === trip?.driverId);
            if (!trip) return null;

            const isDimmed = focusedVehicle !== null && focusedVehicle.id !== v.id;
            const isAtDepot =
              trip.routeProgress === 0 ||
              trip.status === 'returned' ||
              trip.status === 'settled' ||
              trip.status === 'held';
            const basePos = isAtDepot
              ? DEPOT_LOCATION
              : interpolateWaypoints(v.waypoints, trip.routeProgress);
            const parkedOffset = isAtDepot
              ? {
                  x: Math.cos((idx / 5) * Math.PI * 2 - Math.PI / 2) * 48,
                  y: Math.sin((idx / 5) * Math.PI * 2 - Math.PI / 2) * 48,
                }
              : { x: 0, y: 0 };

            const cx = basePos.x + parkedOffset.x;
            const cy = basePos.y + parkedOffset.y;
            const isSelected = selectedMapVehicleId === v.id;

            return (
              <g
                key={v.id}
                onClick={() => {
                  setSelectedMapVehicleId(isSelected ? 'all' : v.id);
                  setInspector({ kind: 'vehicle', id: v.id });
                }}
                className="cursor-pointer transition-transform duration-500 ease-out"
                style={{
                  transform: `translate(${cx}px, ${cy}px)`,
                  opacity: isDimmed ? 0.16 : 1,
                }}
              >
                {trip.isOffline && (
                  <circle
                    r="21"
                    fill="#FEF3C7"
                    fillOpacity="0.65"
                    stroke="#D97706"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                )}
                <circle
                  r={isSelected ? 16.5 : 14}
                  fill={trip.status === 'held' ? '#DC2626' : v.color}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <text
                  y="3.5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  V{idx + 1}
                </text>
                <g transform="translate(18, -10)">
                  <rect width="84" height="20" rx="4" fill="#141A18" fillOpacity="0.92" />
                  <text
                    x="7"
                    y="13.5"
                    fill="#FFFFFF"
                    fontSize="9.5"
                    fontWeight="600"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {trip.status === 'settled'
                      ? `${drv?.initials} · Done`
                      : trip.status === 'held'
                        ? `${drv?.initials} · Held`
                        : `${drv?.initials ?? `V${idx + 1}`} · ${trip.completedStops}/${trip.plannedStops}`}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Compact legend row */}
      <div className="px-5 py-2.5 border-t border-[#E2DFD7] bg-[#F9F8F5] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#525E59]">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            <strong className="text-[#047857]">✓ Paid drop</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#B45309]">● Partial / Credit</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#0284C7]">₹ Recovery only</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#DC2626]">! &gt;300m review</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>○ Pending shop</span>
        </div>
        <span className="text-[#6E7A75]">Schematic coordinates · Raipur sector</span>
      </div>

      {/* Focused driver stop-by-stop manifest strip */}
      {focusedVehicle && (() => {
        const trip = trips.find((t) => t.vehicleId === focusedVehicle.id)!;
        const drv = DRIVERS.find((d) => d.id === trip.driverId)!;
        const avail = calculateAvailableStock(trip);
        const cashRec = calculateCashReconciliation(trip.id, trip, payments);
        const routeCusts = CUSTOMERS.filter((c) => c.vehicleId === focusedVehicle.id);

        return (
          <div className="p-4 border-t border-[#E2DFD7] bg-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-semibold text-[#141A18]">
                {drv.name}&apos;s route stops · {avail.PROD_CRATE} crates &amp; {avail.PROD_POUCH} bags left on van
              </div>
              <div className="font-mono text-[#047857] font-semibold tabular-nums">
                Cash collected: {formatINR(cashRec.expectedCash)}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {routeCusts.map((cust, i) => {
                const stop = getCustomerStopState(cust.id, invoices, payments, gpsRecords);
                const ledger = calculateCustomerLedgerSummary(cust.id, ledgerEntries);

                return (
                  <div
                    key={cust.id}
                    className="p-3.5 rounded-lg border border-[#E2DFD7] bg-[#F9F8F5] flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono text-[#6E7A75]">Stop {i + 1} · {cust.distanceLabel}</span>
                        <span
                          className={`font-semibold ${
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
                          {stop.status === 'paid' && 'Dropped & paid'}
                          {stop.status === 'partial' && 'Partial payment'}
                          {stop.status === 'credit' && 'Credit drop'}
                          {stop.status === 'collection_only' && 'Udhaar recovered'}
                          {stop.status === 'gps_review' && `${stop.maxDeviationMeters}m GPS review`}
                          {stop.status === 'pending' && 'Pending'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspector({ kind: 'customer', id: cust.id })}
                        className="text-left text-sm font-semibold text-[#141A18] hover:text-[#047857] cursor-pointer"
                      >
                        {cust.name}
                      </button>
                      <div className="text-[11px] text-[#525E59] tabular-nums">
                        {stop.cratesDropped > 0 || stop.pouchesDropped > 0
                          ? `Dropped ${stop.cratesDropped}c${stop.pouchesDropped > 0 ? ` + ${stop.pouchesDropped}p` : ''} · Collected ${formatINR(stop.totalCollected)}`
                          : stop.collectionOnlyAmount > 0
                            ? `Recovered ${formatINR(stop.collectionOnlyAmount)} old dues`
                            : `No drop yet · Due ${formatINR(ledger.closing)}`}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openDriverAtStop(trip.id, cust.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#D4D0C5] hover:border-[#059669] hover:text-[#047857] text-[11px] font-semibold text-[#141A18] transition-colors cursor-pointer"
                    >
                      {stop.status === 'pending' ? (
                        <>
                          <Navigation className="w-3 h-3" />
                          <span>Deliver in Driver App</span>
                        </>
                      ) : stop.status === 'paid' ? (
                        <>
                          <Check className="w-3 h-3 text-[#059669]" />
                          <span>Add / Collect in App</span>
                        </>
                      ) : (
                        <>
                          <MapPin className="w-3 h-3" />
                          <span>Open Stop in App</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
