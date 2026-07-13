/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Shield, Radio, Power, EyeOff } from "lucide-react";
import { useGhostStore } from "../store/ghostStore";

export function Header() {
  const { isConnected, isReconnecting, roomId, leaveRoom, participants } = useGhostStore();

  const handleDisconnect = () => {
    if (confirm("WARNING: Exiting will immediately purge this secure terminal session and wipe local key memory. Proceed?")) {
      leaveRoom();
    }
  };

  return (
    <header className="border-b border-cyber-border bg-cyber-bg/95 backdrop-blur sticky top-0 z-40 font-mono select-none">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <div className="w-8 h-8 rounded-sm bg-cyber-neon-green/10 border border-cyber-neon-green flex items-center justify-center text-cyber-neon-green">
              <EyeOff size={16} />
            </div>
            {isConnected && (
              <span className="absolute -bottom-0.5 -right-0.5 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyber-neon-green opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyber-neon-green"></span>
              </span>
            )}
          </div>
          <div>
            <div className="flex items-center gap-1.5 leading-none">
              <span className="text-sm font-black tracking-widest text-cyber-neon-green animate-terminal-glow">
                GHOST
              </span>
              <span className="text-[10px] text-zinc-600 border border-zinc-800 px-1 rounded">
                v1.0.0
              </span>
            </div>
            <span className="text-[9px] text-cyber-text-dim tracking-wider uppercase block mt-1">
              PROTOCOL
            </span>
          </div>
        </div>

        {/* Telemetry Status Indicator */}
        <div className="flex items-center gap-4 text-xs">
          <div className="hidden sm:flex items-center gap-2 border border-cyber-border bg-black/40 px-3 py-1.5 rounded-sm">
            <Shield className="text-cyber-neon-green" size={13} />
            <span className="text-cyber-text-dim uppercase text-[10px] tracking-wider">
              Encryption:
            </span>
            <span className="text-cyber-text-bright font-bold">
              AES-256-GCM
            </span>
          </div>

          <div className="flex items-center gap-2 border border-cyber-border bg-black/40 px-3 py-1.5 rounded-sm">
            <Radio 
              className={
                isConnected 
                  ? "text-cyber-neon-green animate-pulse" 
                  : isReconnecting 
                  ? "text-amber-500 animate-spin" 
                  : "text-cyber-neon-red"
              } 
              size={13} 
            />
            <span className="text-cyber-text-dim uppercase text-[10px] tracking-wider">
              Status:
            </span>
            <span 
              className={`font-bold uppercase text-[10px] tracking-widest ${
                isConnected 
                  ? "text-cyber-neon-green" 
                  : isReconnecting 
                  ? "text-amber-500" 
                  : "text-cyber-neon-red"
              }`}
            >
              {isConnected ? "Operational" : isReconnecting ? "Reconnecting" : "Offline"}
            </span>
          </div>

          {roomId && (
            <button
              onClick={handleDisconnect}
              className="flex items-center gap-1.5 border border-cyber-neon-red/40 hover:bg-cyber-neon-red hover:text-white hover:border-cyber-neon-red text-cyber-neon-red px-3 py-1.5 rounded-sm transition-all duration-300 font-bold uppercase tracking-wider text-[10px] cursor-pointer"
            >
              <Power size={12} />
              <span className="hidden xs:inline">Term</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
