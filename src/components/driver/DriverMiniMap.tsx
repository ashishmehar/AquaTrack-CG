import { CUSTOMERS, DEPOT_LOCATION } from '../../data/demoData';
import {
  formatINR,
  getCustomerStopState,
  interpolateWaypoints,
  polylinePointsString,
} from '../../engine/calculations';
import { useSimulationStore } from '../../store/simulationStore';
import type { MapPoint, Trip, Vehicle } from '../../types/simulation';

interface DriverMiniMapProps {
  vehicle: Vehicle;
  trip: Trip;
  selectedCustomerId: string;
  compact?: boolean;
  onSelectCustomer: (customerId: string) => void;
}

function splitRoute(vehicle: Vehicle, progress: number): {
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

export function DriverMiniMap({
  vehicle,
  trip,
  selectedCustomerId,
  compact = false,
  onSelectCustomer,
}: DriverMiniMapProps) {
  const { invoices, payments, gpsRecords } = useSimulationStore();
  const routeCusts = CUSTOMERS.filter((c) => c.vehicleId === vehicle.id);

  // Tight zoomed viewBox covering ONLY this driver's route corridor
  const allPts = [
    DEPOT_LOCATION,
    ...vehicle.waypoints,
    ...routeCusts.map((c) => c.registeredLocation),
  ];
  const minX = Math.min(...allPts.map((p) => p.x)) - 58;
  const maxX = Math.max(...allPts.map((p) => p.x)) + 58;
  const minY = Math.min(...allPts.map((p) => p.y)) - 58;
  const maxY = Math.max(...allPts.map((p) => p.y)) + 58;
  const width = Math.max(240, maxX - minX);
  const height = Math.max(180, maxY - minY);

  const isReturned =
    trip.status === 'returned' || trip.status === 'settled' || trip.status === 'held';
  const prog = isReturned ? 1 : trip.routeProgress;
  const { completed, remaining } = splitRoute(vehicle, prog);
  const vanPos =
    isReturned || trip.routeProgress === 0
      ? DEPOT_LOCATION
      : interpolateWaypoints(vehicle.waypoints, trip.routeProgress);

  const routeGpsFlags = gpsRecords.filter(
    (g) => g.vehicleId === vehicle.id && g.status === 'review_required'
  );

  return (
    <div
      className={`rounded-xl border border-[#E2DFD7] bg-[#F4F2EC] overflow-hidden relative ${
        compact ? 'h-[168px]' : 'h-[280px]'
      }`}
    >
      <svg
        viewBox={`${minX} ${minY} ${width} ${height}`}
        className="w-full h-full block select-none"
        role="img"
        aria-label={`Live route map for ${vehicle.routeName}`}
      >
        <defs>
          <pattern id={`drvGrid_${vehicle.id}`} width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#E5E2D9" strokeWidth="1" />
          </pattern>
        </defs>
        <rect x={minX} y={minY} width={width} height={height} fill={`url(#drvGrid_${vehicle.id})`} />

        {/* Remaining path (dashed) */}
        {remaining.length >= 2 && (
          <polyline
            points={polylinePointsString(remaining)}
            fill="none"
            stroke={vehicle.color}
            strokeWidth="4"
            strokeOpacity="0.4"
            strokeDasharray="8 6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Covered path (solid) */}
        {completed.length >= 2 && (
          <polyline
            points={polylinePointsString(completed)}
            fill="none"
            stroke={vehicle.color}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Any GPS deviation line (>300m review) */}
        {routeGpsFlags.map((g) => (
          <g key={g.id}>
            <line
              x1={g.registeredLocation.x}
              y1={g.registeredLocation.y}
              x2={g.pinLocation.x}
              y2={g.pinLocation.y}
              stroke="#D97706"
              strokeWidth="2.5"
              strokeDasharray="4 3"
            />
            <circle
              cx={g.pinLocation.x}
              cy={g.pinLocation.y}
              r="7"
              fill="#D97706"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </g>
        ))}

        {/* Plant Depot marker */}
        <g>
          <rect
            x={DEPOT_LOCATION.x - 13}
            y={DEPOT_LOCATION.y - 13}
            width="26"
            height="26"
            rx="6"
            fill="#141A18"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <text
            x={DEPOT_LOCATION.x}
            y={DEPOT_LOCATION.y + 3.5}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="IBM Plex Mono, monospace"
          >
            AT
          </text>
        </g>

        {/* Shop stop pins (clickable) */}
        {routeCusts.map((cust, i) => {
          const stop = getCustomerStopState(cust.id, invoices, payments, gpsRecords);
          const isSelected = cust.id === selectedCustomerId;
          const fill =
            stop.status === 'paid'
              ? '#059669'
              : stop.status === 'partial' || stop.status === 'credit'
                ? '#D97706'
                : stop.status === 'collection_only'
                  ? '#0284C7'
                  : stop.status === 'gps_review'
                    ? '#DC2626'
                    : '#FFFFFF';

          return (
            <g
              key={cust.id}
              onClick={() => onSelectCustomer(cust.id)}
              className="cursor-pointer"
            >
              <circle
                cx={cust.registeredLocation.x}
                cy={cust.registeredLocation.y}
                r={isSelected ? 15 : 12}
                fill={fill}
                stroke={isSelected ? '#141A18' : stop.status === 'pending' ? vehicle.color : '#FFFFFF'}
                strokeWidth={isSelected ? 3 : 2}
              />
              {stop.status === 'paid' ? (
                <path
                  d={`M ${cust.registeredLocation.x - 4.5} ${cust.registeredLocation.y + 0.5} l 3 3 l 6 -6`}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <text
                  x={cust.registeredLocation.x}
                  y={cust.registeredLocation.y + 4}
                  textAnchor="middle"
                  fill={stop.status === 'pending' ? '#141A18' : '#FFFFFF'}
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {stop.status === 'collection_only' ? '₹' : i + 1}
                </text>
              )}

              <text
                x={cust.registeredLocation.x}
                y={cust.registeredLocation.y + 26}
                textAnchor="middle"
                fill="#141A18"
                fontSize="11"
                fontWeight="700"
              >
                {compact
                  ? cust.name.split(' ')[0]
                  : `${i + 1}. ${cust.name.length > 15 ? `${cust.name.slice(0, 14)}…` : cust.name}`}
              </text>

              {!compact && (stop.cratesDropped > 0 || stop.collectionOnlyAmount > 0) && (
                <text
                  x={cust.registeredLocation.x}
                  y={cust.registeredLocation.y - 20}
                  textAnchor="middle"
                  fill="#04523A"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {stop.cratesDropped > 0
                    ? `${stop.cratesDropped}c · ${formatINR(stop.totalCollected)}`
                    : `₹${stop.collectionOnlyAmount}`}
                </text>
              )}
            </g>
          );
        })}

        {/* Driver live van GPS pin */}
        <g
          className="transition-transform duration-500 ease-out"
          style={{ transform: `translate(${vanPos.x}px, ${vanPos.y}px)` }}
        >
          <circle
            r="15"
            fill={vehicle.color}
            fillOpacity="0.22"
          />
          <circle
            r="9.5"
            fill="#141A18"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <circle r="3" fill="#6EE7B7" />
        </g>
      </svg>

      {/* Subtle corner overlay showing live sync label */}
      <div className="absolute top-2.5 left-2.5 px-2 py-1 rounded-md bg-white/92 border border-[#E2DFD7] text-[10px] font-medium text-[#141A18]">
        Synced with Owner map
      </div>
    </div>
  );
}
