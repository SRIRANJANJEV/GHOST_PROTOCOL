/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from "react";
import { WifiOff, ShieldAlert } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export function OfflineIndicator() {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return (
    <AnimatePresence>
      {isOffline && (
        <motion.div
          initial={{ y: -100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -100, opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed top-4 left-4 right-4 md:left-auto md:right-4 md:w-80 z-50 font-mono"
        >
          <div className="bg-cyber-panel border border-cyber-neon-red p-4 shadow-2xl flex gap-3 relative overflow-hidden">
            <div className="absolute top-0 bottom-0 left-0 w-[3px] bg-cyber-neon-red" />
            <div className="text-cyber-neon-red shrink-0 mt-0.5">
              <WifiOff size={20} />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-cyber-neon-red flex items-center gap-1.5">
                <ShieldAlert size={12} />
                Network Severed
              </div>
              <p className="text-[10px] text-cyber-text-dim mt-1 leading-normal">
                Your browser has lost internet connectivity. GHOST cryptosystem is fully isolated. Re-establishing secure handshake.
              </p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
