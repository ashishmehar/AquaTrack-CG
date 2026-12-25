import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { ACTS, BUSINESS_INFO, SCENARIOS } from '../../data/demoData';
import { formatClock } from '../../engine/calculations';
import { useSimulationStore } from '../../store/simulationStore';
import type { ActNumber, ViewRole } from '../../types/simulation';

interface SimulationShellProps {
  children: ReactNode;
}

const ROLE_OPTIONS: { id: ViewRole; label: string }[] = [
  { id: 'owner', label: 'Owner' },
  { id: 'driver', label: 'Driver App' },
  { id: 'supervisor', label: 'Supervisor' },
];

export function SimulationShell({ children }: SimulationShellProps) {
  const {
    activeRole,
    currentAct,
    simMinutes,
    isPlaying,
    simSpeed,
    offlineQueue,
    alerts,
    trips,
    toastMessage,
    setActiveRole,
    returnToLanding,
    setPlaying,
    setSimSpeed,
    jumpToAct,
    resetSimulation,
    triggerScenario,
    tickSimulation,
    dispatchAllDraftTrips,
    startAllTrips,
    clearToast,
  } = useSimulationStore();

  const [scenarioOpen, setScenarioOpen] = useState(false);

  const openAlertsCount = alerts.filter((a) => a.status === 'open').length;
  const draftCount = trips.filter((t) => t.status === 'draft').length;
  const notStartedCount = trips.filter(
    (t) => t.status === 'draft' || t.status === 'dispatched'
  ).length;
  const activeActDef = ACTS.find((a) => a.number === currentAct) ?? ACTS[0];

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      tickSimulation();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, tickSimulation]);

  // Convenient keyboard navigation for presentations (Alt+Left / Alt+Right)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.altKey && e.key === 'ArrowRight' && currentAct < 6) {
        e.preventDefault();
        jumpToAct((currentAct + 1) as ActNumber);
      } else if (e.altKey && e.key === 'ArrowLeft' && currentAct > 1) {
        e.preventDefault();
        jumpToAct((currentAct - 1) as ActNumber);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentAct, jumpToAct]);

  const handleContextualActAction = () => {
    if (currentAct === 1) {
      if (draftCount > 0) {
        dispatchAllDraftTrips();
      } else {
        jumpToAct(2);
      }
    } else if (currentAct === 2) {
      if (notStartedCount > 0) {
        startAllTrips();
        setActiveRole('owner');
      } else {
        jumpToAct(3);
      }
    } else if (currentAct === 3) {
      if (activeRole !== 'driver') setActiveRole('driver');
      else jumpToAct(4);
    } else if (currentAct === 4) {
      if (activeRole !== 'owner') setActiveRole('owner');
      else jumpToAct(5);
    } else if (currentAct === 5) {
      if (activeRole !== 'supervisor') setActiveRole('supervisor');
      else jumpToAct(6);
    } else {
      setActiveRole('owner');
    }
  };

  const contextualActionLabel =
    currentAct === 1
      ? draftCount > 0
        ? `Confirm ${draftCount} manifests`
        : 'Go to Act 02'
      : currentAct === 2
        ? notStartedCount > 0
          ? 'Start all trips'
          : 'Go to Act 03'
        : currentAct === 3
          ? activeRole !== 'driver'
            ? 'Open Driver App'
            : 'Go to Act 04'
          : currentAct === 4
            ? activeRole !== 'owner'
              ? 'Open Payment Monitor'
              : 'Go to Act 05'
            : currentAct === 5
              ? activeRole !== 'supervisor'
                ? 'Inspect Variances'
                : 'Go to Act 06'
              : 'View Final Report';

  return (
    <div className="min-h-screen bg-[#F6F5F0] text-[#141A18] flex flex-col">
      {/* Top navigation bar: clean 3-zone contract */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#E2DFD7]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: single brand wordmark */}
          <button
            type="button"
            onClick={returnToLanding}
            className="font-display text-lg font-bold tracking-tight text-[#141A18] hover:text-[#047857] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {BUSINESS_INFO.brand}
          </button>

          {/* Zone 2: clean role switcher */}
          <nav
            aria-label="Simulation interface"
            className="flex items-center gap-1 p-1 rounded-lg bg-[#F1EFE9]"
          >
            {ROLE_OPTIONS.map((role) => {
              const isActive = activeRole === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setActiveRole(role.id)}
                  className={`px-3 sm:px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#FFFFFF] text-[#141A18] shadow-[0_1px_2px_rgba(20,26,24,0.08)]'
                      : 'text-[#525E59] hover:text-[#141A18]'
                  }`}
                >
                  {role.label}
                  {role.id === 'driver' && offlineQueue.length > 0 && (
                    <span className="ml-1.5 font-mono text-[11px] text-[#B45309] tabular-nums">
                      ({offlineQueue.length})
                    </span>
                  )}
                  {role.id === 'supervisor' && openAlertsCount > 0 && (
                    <span className="ml-1.5 font-mono text-[11px] text-[#DC2626] tabular-nums">
                      ({openAlertsCount})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: single primary utility action */}
          <button
            type="button"
            onClick={resetSimulation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2DFD7] bg-white hover:border-[#141A18] text-xs font-medium text-[#141A18] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset Day</span>
          </button>
        </div>
      </header>

      {/* Six-act storyline timeline toolbar */}
      <div className="bg-[#141A18] text-white border-b border-[#25302C]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Clock + Playback */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPlaying(!isPlaying)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSimSpeed(simSpeed === 1 ? 4 : 1)}
              className="px-2 py-1.5 rounded-md border border-white/15 hover:border-white/35 text-[11px] font-mono font-medium text-white/90 tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
              title="Toggle simulation speed"
            >
              {simSpeed}×
            </button>

            <div className="flex items-center gap-1.5 text-sm font-mono font-medium text-[#A7F3D0] tabular-nums whitespace-nowrap shrink-0 ml-1">
              <Clock className="w-3.5 h-3.5 text-[#34D399]" />
              <span>{formatClock(simMinutes)}</span>
            </div>
          </div>

          {/* 6-Act step strip with Prev / Next buttons */}
          <div className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
            <button
              type="button"
              disabled={currentAct <= 1}
              onClick={() => jumpToAct((currentAct - 1) as ActNumber)}
              className="p-1.5 rounded-md text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-30 cursor-pointer shrink-0"
              title="Previous Act (Alt+Left)"
              aria-label="Previous Act"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {ACTS.map((act, idx) => {
              const isCurrent = currentAct === act.number;
              const isPast = currentAct > act.number;
              return (
                <div key={act.number} className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => jumpToAct(act.number as ActNumber)}
                    className={`px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isCurrent
                        ? 'bg-white text-[#141A18] font-semibold'
                        : isPast
                          ? 'text-[#A7F3D0] hover:bg-white/10'
                          : 'text-white/65 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <span className="font-mono text-[11px] mr-1 opacity-75">0{act.number}</span>
                    {act.shortTitle}
                  </button>
                  {idx < ACTS.length - 1 && (
                    <ChevronRight className="w-3 h-3 text-white/25 mx-0.5 shrink-0" />
                  )}
                </div>
              );
            })}

            <button
              type="button"
              disabled={currentAct >= 6}
              onClick={() => jumpToAct((currentAct + 1) as ActNumber)}
              className="p-1.5 rounded-md text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-30 cursor-pointer shrink-0"
              title="Next Act (Alt+Right)"
              aria-label="Next Act"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Scenarios drawer trigger */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setScenarioOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/20 hover:bg-white/10 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FBBF24]" />
              <span>Trigger Event</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${scenarioOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {scenarioOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setScenarioOpen(false)}
                  />
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2 w-[360px] max-w-[92vw] z-50 rounded-xl bg-white text-[#141A18] border border-[#E2DFD7] shadow-xl overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-[#E2DFD7] flex items-center justify-between bg-[#F9F8F5]">
                      <div>
                        <div className="text-xs font-semibold text-[#141A18]">Scenario & Event Engine</div>
                        <div className="text-[11px] text-[#6E7A75]">Fire real business events across all 3 views</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setScenarioOpen(false)}
                        className="p-1 text-[#6E7A75] hover:text-[#141A18] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="max-h-[420px] overflow-y-auto divide-y divide-[#EFEDE6]">
                      {SCENARIOS.map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => {
                            triggerScenario(sc.id);
                            setScenarioOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-[#F6F5F0] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#141A18]">{sc.title}</span>
                            {sc.dramatic && (
                              <span className="text-[11px] font-medium text-[#B45309]">
                                {sc.dramaticLabel}
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[#525E59] mt-0.5 leading-snug">
                            {sc.description}
                          </p>
                          <div className="text-[11px] text-[#047857] mt-1 font-medium">
                            Shows: {sc.demonstrates}
                          </div>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Active act takeaway line with one-click contextual step button */}
        <div className="bg-[#1B2421] border-t border-white/5">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-white/90 min-w-0">
              <span className="font-semibold text-[#6EE7B7] whitespace-nowrap">
                Act 0{activeActDef.number} · {activeActDef.title}
              </span>
              <span className="text-white/35 hidden sm:inline" aria-hidden="true">—</span>
              <span className="text-white/75">{activeActDef.clientTakeaway}</span>
            </div>
            <button
              type="button"
              onClick={handleContextualActAction}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/10 hover:bg-[#059669] text-white font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{contextualActionLabel}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Main viewport */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      {/* Subtle footer note */}
      <footer className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 border-t border-[#E2DFD7] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6E7A75]">
        <span>{BUSINESS_INFO.companyName} · Local interactive simulation</span>
        <span>All calculations run in browser state · Demo data resets anytime</span>
      </footer>

      {/* Toast feedback for live atomic transitions */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            key={toastMessage.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border bg-[#141A18] text-white border-[#2E3C37] shadow-lg px-4 py-3 flex items-start gap-3"
          >
            <div className="flex-1 min-w-0">
              <div
                className={`text-xs font-semibold ${
                  toastMessage.tone === 'positive'
                    ? 'text-[#6EE7B7]'
                    : toastMessage.tone === 'warning'
                      ? 'text-[#FCD34D]'
                      : toastMessage.tone === 'critical'
                        ? 'text-[#FCA5A5]'
                        : 'text-white'
                }`}
              >
                {toastMessage.title}
              </div>
              <div className="text-xs text-white/80 mt-0.5 leading-snug">
                {toastMessage.detail}
              </div>
            </div>
            <button
              type="button"
              onClick={clearToast}
              className="text-white/50 hover:text-white cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
