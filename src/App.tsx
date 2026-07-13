/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from "react";
import { useGhostStore } from "./store/ghostStore";
import { Header } from "./components/Header";
import { Dashboard } from "./components/Dashboard";
import { TerminalRoom } from "./components/TerminalRoom";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { ErrorBoundary } from "./components/ErrorBoundary";

export default function App() {
  const { roomId, initSession } = useGhostStore();

  // Initialize operator session ID on mount
  useEffect(() => {
    initSession();
  }, [initSession]);

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-cyber-bg text-cyber-text-bright relative overflow-hidden flex flex-col font-sans">
        {/* Constant background scanning visual glow lines */}
        <div className="absolute inset-0 bg-radial-gradient from-transparent via-transparent to-black/80 pointer-events-none z-10" />

        {/* Header Telemetry bar */}
        <Header />

        {/* Sentinel indicators */}
        <OfflineIndicator />

        {/* Main Viewport Router */}
        <main className="flex-1 relative z-20">
          {roomId ? <TerminalRoom /> : <Dashboard />}
        </main>
      </div>
    </ErrorBoundary>
  );
}

