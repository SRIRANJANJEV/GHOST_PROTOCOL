/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertOctagon, RefreshCw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[CRITICAL GHOST CRASH]", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-cyber-bg flex items-center justify-center p-6 font-mono selection:bg-red-500 selection:text-white">
          <div className="max-w-md w-full border border-cyber-neon-red bg-cyber-panel p-6 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-cyber-neon-red animate-pulse" />
            
            <div className="flex items-center gap-3 text-cyber-neon-red mb-4">
              <AlertOctagon size={28} />
              <h2 className="text-xl font-bold tracking-wider">FATAL MEMORY LEAK</h2>
            </div>

            <p className="text-sm text-cyber-text-dim mb-4 leading-relaxed">
              The GHOST sandboxed runtime environment has experienced an unhandled state exception. 
              The session has been suspended to prevent memory leakage.
            </p>

            <div className="bg-black/40 border border-zinc-800 p-3 rounded mb-6 text-xs text-red-400 overflow-x-auto max-h-32">
              <code>{this.state.error?.message || "Unknown cryptographic state corruption"}</code>
            </div>

            <button
              onClick={this.handleReset}
              className="w-full flex items-center justify-center gap-2 border border-cyber-neon-red hover:bg-cyber-neon-red/10 text-cyber-neon-red py-2 px-4 transition-all duration-300 font-bold uppercase tracking-widest text-xs"
            >
              <RefreshCw size={14} />
              Reboot Terminal Sandbox
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
