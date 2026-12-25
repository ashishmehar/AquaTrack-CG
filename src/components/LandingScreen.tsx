import { ArrowRight, Play } from 'lucide-react';
import { motion } from 'framer-motion';
import { ACTS, BUSINESS_INFO, HERO_DISPATCH_IMAGE } from '../data/demoData';
import type { ViewRole } from '../types/simulation';

interface LandingScreenProps {
  onStart: (role?: ViewRole) => void;
  hasSavedProgress: boolean;
}

export function LandingScreen({ onStart, hasSavedProgress }: LandingScreenProps) {
  return (
    <div className="min-h-screen bg-[#F6F5F0] text-[#141A18] flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full max-w-[1380px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8 border-b border-[#E2DFD7]">
        <a
          href="#top"
          className="font-display text-lg font-bold tracking-tight text-[#141A18] whitespace-nowrap shrink-0"
        >
          {BUSINESS_INFO.brand}
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525E59]">
          <button
            type="button"
            onClick={() => onStart('owner')}
            className="hover:text-[#141A18] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Owner View
          </button>
          <button
            type="button"
            onClick={() => onStart('driver')}
            className="hover:text-[#141A18] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Driver App
          </button>
          <button
            type="button"
            onClick={() => onStart('supervisor')}
            className="hover:text-[#141A18] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Supervisor Desk
          </button>
          <a
            href="#storyline"
            className="hover:text-[#141A18] transition-colors whitespace-nowrap shrink-0"
          >
            Six Acts
          </a>
        </nav>

        <button
          type="button"
          onClick={() => onStart('owner')}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#141A18] hover:bg-[#047857] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {hasSavedProgress ? 'Resume Simulation' : 'Launch Simulation'}
        </button>
      </header>

      {/* Hero split section */}
      <main id="top" className="flex-1 w-full max-w-[1380px] mx-auto px-6 lg:px-10 py-10 lg:py-14 flex flex-col gap-12">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-between py-2 gap-8"
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#525E59]">
                <span>Simulated business</span>
                <span aria-hidden="true">·</span>
                <span>{BUSINESS_INFO.region}</span>
                <span aria-hidden="true">·</span>
                <span>Interactive walkthrough</span>
              </div>

              <h1 className="font-display text-[clamp(2.5rem,4.4vw,3.9rem)] font-bold leading-[1.06] tracking-[-0.03em] text-[#141A18] max-w-xl">
                One business day. Complete visibility.
              </h1>

              <p className="text-base lg:text-[17px] leading-[1.65] text-[#4A5550] max-w-[54ch]">
                Step inside <strong className="font-semibold text-[#141A18]">{BUSINESS_INFO.companyName}</strong> and watch how morning dispatch, shop deliveries, customer credit, collections, and end-of-day reconciliation connect inside one shared system.
              </p>

              <p className="text-sm text-[#525E59] italic max-w-[52ch] border-t border-[#E2DFD7] pt-5">
                What happens when every delivery, every stock movement, every customer balance, and every rupee is linked from the same event?
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onStart('owner')}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Start Business-Day Simulation</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onStart('driver')}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg border border-[#D4D0C5] bg-white hover:border-[#141A18] text-[#141A18] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#059669]" />
                <span>Try Driver Phone</span>
              </button>
            </div>
          </motion.div>

          {/* Editorial dispatch bay photograph */}
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 relative rounded-xl overflow-hidden bg-[#141A18] min-h-[340px] lg:min-h-[440px]"
          >
            <img
              src={HERO_DISPATCH_IMAGE}
              alt="AquaTrack Distribution Co. morning dispatch bay with delivery vans and stacked 1L drinking-water crates"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#141A18]/85 via-[#141A18]/20 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 lg:p-7 flex flex-col gap-1.5 text-white">
              <div className="text-xs font-medium text-[#A7F3D0]">
                {BUSINESS_INFO.plantName} · {BUSINESS_INFO.businessDate}
              </div>
              <div className="font-display text-xl lg:text-2xl font-semibold tracking-tight">
                {BUSINESS_INFO.companyName}
              </div>
              <div className="text-sm text-white/85 tabular-nums">
                5 vehicles · 5 drivers · 140 planned stops · ₹45,000 dispatch load
              </div>
            </div>
          </motion.div>
        </section>

        {/* Full-width 4-column setup summary strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E2DFD7] divide-y lg:divide-y-0 lg:divide-x divide-[#E2DFD7]">
          {[
            { label: 'Active fleet', value: '5 vans', sub: 'Tata Ace & Supro routes' },
            { label: 'Daily dispatch load', value: '600 units', sub: '80 crates & 40 bags each' },
            { label: 'Total manifest value', value: '₹45,000', sub: '₹9,000 per vehicle' },
            { label: 'Connected interfaces', value: '3 views', sub: 'Owner, Driver & Supervisor' },
          ].map((item) => (
            <div key={item.label} className="py-6 px-2 lg:px-7 first:lg:pl-0 last:lg:pr-0">
              <div className="text-xs text-[#6E7A75] mb-1">{item.label}</div>
              <div className="font-display text-2xl lg:text-[28px] font-semibold text-[#141A18] tabular-nums tracking-tight">
                {item.value}
              </div>
              <div className="text-xs text-[#525E59] mt-0.5">{item.sub}</div>
            </div>
          ))}
        </section>

        {/* Six-act storyline preview */}
        <section id="storyline" className="space-y-6 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-[#047857] mb-1">A day in the life</div>
              <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight text-[#141A18]">
                Six acts from morning load to final settlement
              </h2>
            </div>
            <p className="text-sm text-[#525E59] max-w-md">
              Jump directly to any moment during the presentation, pause the clock, or operate every delivery and reconciliation manually.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6 pt-2">
            {ACTS.map((act) => (
              <div
                key={act.number}
                className="border-t border-[#D4D0C5] pt-4 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between text-xs text-[#6E7A75] font-mono tabular-nums">
                  <span>Act 0{act.number}</span>
                  <span>{act.timeLabel}</span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#141A18]">
                  {act.title}
                </h3>
                <p className="text-sm text-[#525E59] leading-relaxed">
                  {act.subtitle}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="w-full max-w-[1380px] mx-auto px-6 lg:px-10 py-5 border-t border-[#E2DFD7] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6E7A75]">
        <span>AquaTrack CG · Interactive local business simulation</span>
        <span>Controlled demo dataset · No live banking, GPS hardware, or payment gateway connections</span>
      </footer>
    </div>
  );
}
