/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimatePresence, motion } from 'framer-motion';
import { LandingScreen } from './components/LandingScreen';
import { DriverPhone } from './components/driver/DriverPhone';
import { OwnerDashboard } from './components/owner/OwnerDashboard';
import { InspectorDrawer } from './components/shell/InspectorDrawer';
import { SimulationShell } from './components/shell/SimulationShell';
import { SupervisorView } from './components/supervisor/SupervisorView';
import { useSimulationStore } from './store/simulationStore';

export default function App() {
  const { hasStarted, activeRole, invoices, launchSimulation } = useSimulationStore();

  if (!hasStarted) {
    return (
      <LandingScreen
        onStart={launchSimulation}
        hasSavedProgress={invoices.length > 0}
      />
    );
  }

  return (
    <SimulationShell>
      <AnimatePresence mode="wait">
        <motion.div
          key={activeRole}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          {activeRole === 'owner' && <OwnerDashboard />}
          {activeRole === 'driver' && <DriverPhone />}
          {activeRole === 'supervisor' && <SupervisorView />}
        </motion.div>
      </AnimatePresence>
      <InspectorDrawer />
    </SimulationShell>
  );
}
