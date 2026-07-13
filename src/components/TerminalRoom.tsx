/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { useGhostStore } from "../store/ghostStore";
import {
  Send,
  Users,
  Copy,
  Check,
  AlertTriangle,
  History,
  Trash2,
  Download,
  Upload,
  Lock,
  ChevronRight,
  RefreshCw
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export function TerminalRoom() {
  const {
    roomId,
    username,
    participantId,
    participants,
    messages,
    isConnected,
    destructionTime,
    typingParticipants,
    passphrase,
    salt,
    sendMessage,
    setTyping,
    leaveRoom,
    exportBackup,
    importBackup
  } = useGhostStore();

  const [inputText, setInputText] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedKeys, setCopiedKeys] = useState(false);
  const [countdownStr, setCountdownStr] = useState("");
  const [showStats, setShowStats] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll on new message packets
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Handle local keyboard shortcuts (e.g., Ctrl+L to clear, ESC to unfocus)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+L or Cmd+L to clear chat viewport locally (for visual sanity and security)
      if ((e.ctrlKey || e.metaKey) && e.key === "l") {
        e.preventDefault();
        useGhostStore.setState({ messages: [] });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Update destruction stopwatch if active
  useEffect(() => {
    if (!destructionTime) {
      setCountdownStr("");
      return;
    }

    const interval = setInterval(() => {
      const remainingMs = destructionTime - Date.now();
      if (remainingMs <= 0) {
        clearInterval(interval);
        setCountdownStr("PURGING...");
        leaveRoom();
        return;
      }

      const minutes = Math.floor(remainingMs / 60000);
      const seconds = Math.floor((remainingMs % 60000) / 1000);
      setCountdownStr(
        `[${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}]`
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [destructionTime, leaveRoom]);

  // Handle typing state broadcast with debounce
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);
    
    // Set typing state to true
    setTyping(true);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      setTyping(false);
    }, 1500);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    setTyping(false);

    try {
      const text = inputText.trim();
      setInputText("");
      await sendMessage(text);
    } catch (err: any) {
      alert(`Message transmission failed: ${err.message}`);
    }
  };

  // Copy invitation link (including client-side only E2EE keys in URL hash)
  const handleCopyInviteLink = () => {
    const clientHash = `${encodeURIComponent(passphrase || "")}.${encodeURIComponent(salt || "")}`;
    const inviteUrl = `${window.location.origin}/room/${roomId}#${clientHash}`;

    navigator.clipboard.writeText(inviteUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  };

  // Copy raw room keys for direct manual sharing
  const handleCopyRawKeys = () => {
    const credentialBlock = `GHOST PROTOCOL PACKET\nRoom ID: ${roomId}\nPassphrase: ${passphrase}\nSalt: ${salt}`;
    navigator.clipboard.writeText(credentialBlock).then(() => {
      setCopiedKeys(true);
      setTimeout(() => setCopiedKeys(false), 2000);
    });
  };

  // Export encrypted session logs
  const handleExportBackup = () => {
    const backup = exportBackup();
    if (!backup) return;

    const dataUri = "data:application/json;charset=utf-8," + encodeURIComponent(backup.blob);
    const exportFileDefaultName = backup.filename;

    const linkElement = document.createElement("a");
    linkElement.setAttribute("href", dataUri);
    linkElement.setAttribute("download", exportFileDefaultName);
    linkElement.click();
  };

  // Import encrypted session logs
  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = await importBackup(content.trim());
        if (success) {
          alert("Backup successfully re-loaded into the client viewport.");
        } else {
          alert("Security Error: Decryption mismatched or backup does not match current Room ID.");
        }
      }
    };
    reader.readAsText(file);
    e.target.value = ""; // Reset
  };

  const handlePurgeLogsLocally = () => {
    if (confirm("Are you sure you want to clear your local terminal view? This does not delete other participants' displays.")) {
      useGhostStore.setState({ messages: [] });
    }
  };

  // Formatted typing participants array
  const typingNames = Object.values(typingParticipants);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 font-mono select-none scanline-overlay min-h-[calc(100vh-4rem)] flex flex-col md:grid md:grid-cols-4 gap-6">
      
      {/* Sidebar Controls (Col 1) */}
      <div className="md:col-span-1 flex flex-col gap-5">
        
        {/* Room Info Control Unit */}
        <div className="border border-cyber-border bg-cyber-panel p-5 relative overflow-hidden flex flex-col gap-4">
          <div className="absolute top-0 left-0 w-[2px] bottom-0 bg-cyber-neon-green" />
          
          <div>
            <span className="text-[9px] text-cyber-text-dim tracking-widest uppercase block font-bold mb-1">
              CURRENT NODE INSTANCE
            </span>
            <h2 className="text-sm font-black text-cyber-neon-green truncate tracking-wider flex items-center gap-1.5">
              <Lock size={12} />
              {roomId?.substring(0, 8)}...
            </h2>
          </div>

          <div className="space-y-3">
            <div>
              <span className="text-[9px] text-cyber-text-dim block mb-1">
                OPERATOR IDENTITY:
              </span>
              <span className="text-xs font-bold text-cyber-text-bright">
                {username} (You)
              </span>
            </div>

            <div>
              <span className="text-[9px] text-cyber-text-dim block mb-1">
                FINGERPRINT:
              </span>
              <span className="text-[10px] text-zinc-500 font-bold block truncate max-w-full">
                {participantId}
              </span>
            </div>
          </div>

          {/* Secure Invites widget */}
          <div className="pt-2 border-t border-zinc-900 flex flex-col gap-2">
            <button
              onClick={handleCopyInviteLink}
              className="w-full flex items-center justify-between text-xs border border-cyber-neon-green/30 hover:border-cyber-neon-green bg-cyber-neon-green/5 text-cyber-neon-green py-2 px-3 transition-all duration-300 cursor-pointer font-bold"
            >
              <span className="text-2xs uppercase tracking-wider">
                {copiedLink ? "Link Copied!" : "Copy E2EE invite"}
              </span>
              {copiedLink ? <Check size={12} /> : <Copy size={12} />}
            </button>

            <button
              onClick={handleCopyRawKeys}
              className="w-full flex items-center justify-between text-xs border border-zinc-800 hover:border-zinc-700 bg-black/40 text-cyber-text-dim py-2 px-3 transition-all duration-300 cursor-pointer font-bold"
            >
              <span className="text-2xs uppercase tracking-wider">
                {copiedKeys ? "Keys Copied!" : "Copy Raw Keys"}
              </span>
              {copiedKeys ? <Check size={12} /> : <Lock size={12} />}
            </button>
          </div>
        </div>

        {/* Local Session Logs E2EE backup */}
        <div className="border border-cyber-border bg-cyber-panel p-5 relative overflow-hidden flex flex-col gap-4">
          <div className="absolute top-0 left-0 w-[2px] bottom-0 bg-cyber-neon-blue" />
          
          <div>
            <span className="text-[9px] text-cyber-text-dim tracking-widest uppercase block font-bold mb-1">
              CLIENT COMPARTMENT
            </span>
            <h3 className="text-xs font-bold text-cyber-text-bright tracking-wider flex items-center gap-1.5">
              <History size={12} className="text-cyber-neon-blue" />
              Cryptographic Backups
            </h3>
          </div>

          <p className="text-[10px] text-cyber-text-dim leading-relaxed">
            Download locally-encrypted session logs or restore logs from an existing backup in this browser sandbox.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-900">
            <button
              onClick={handleExportBackup}
              disabled={messages.length === 0}
              className="flex items-center justify-center gap-1.5 text-2xs border border-zinc-800 hover:border-cyber-neon-blue bg-black/40 text-cyber-text-bright py-2 px-2 transition-all duration-300 cursor-pointer disabled:opacity-30 font-bold uppercase tracking-wider"
              title="Download backup"
            >
              <Download size={11} />
              Export
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 text-2xs border border-zinc-800 hover:border-cyber-neon-blue bg-black/40 text-cyber-text-bright py-2 px-2 transition-all duration-300 cursor-pointer font-bold uppercase tracking-wider"
              title="Restore from backup"
            >
              <Upload size={11} />
              Import
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImportBackup}
              accept=".json"
              className="hidden"
            />
          </div>

          <button
            onClick={handlePurgeLogsLocally}
            className="w-full flex items-center justify-center gap-1.5 text-2xs border border-cyber-neon-red/30 hover:border-cyber-neon-red bg-cyber-neon-red/5 text-cyber-neon-red py-2 transition-all duration-300 cursor-pointer font-bold uppercase tracking-wider"
          >
            <Trash2 size={11} />
            Wipe Viewport (Locally)
          </button>
        </div>
      </div>

      {/* Primary Communication Terminal Viewport (Col 2-4) */}
      <div className="md:col-span-3 flex flex-col border border-cyber-border bg-cyber-panel/80 backdrop-blur-sm relative h-[calc(100vh-8rem)]">
        
        {/* Destruction Count overlay warning banner */}
        {countdownStr && (
          <div className="bg-cyber-neon-red/10 border-b border-cyber-neon-red text-cyber-neon-red p-3 flex items-center justify-between text-xs tracking-wide">
            <div className="flex items-center gap-2 font-bold animate-pulse">
              <AlertTriangle size={15} />
              <span>GHOST DESTRUCT REGISTERED - NO RE-ENTRY</span>
            </div>
            <div className="font-mono text-sm font-black text-cyber-neon-red tracking-widest">
              {countdownStr}
            </div>
          </div>
        )}

        {/* Terminal Header Info Panel */}
        <div className="border-b border-cyber-border px-5 py-3.5 bg-black/40 flex items-center justify-between text-xs select-none">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 bg-cyber-neon-green rounded-full animate-pulse" />
            <span className="text-[10px] text-cyber-text-bright uppercase tracking-widest font-black">
              SECURE CHANNEL MATRIX
            </span>
          </div>

          <div className="flex items-center gap-4 text-[10px] text-cyber-text-dim">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider">
              <Users size={12} className="text-cyber-neon-green" />
              CONNECTED NODES: {participants.length}
            </span>
          </div>
        </div>

        {/* Live Chat Telemetry Messages Viewport */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 font-mono select-text selection:bg-cyber-neon-green selection:text-black">
          <div className="text-zinc-600 text-center text-3xs select-none tracking-widest uppercase mb-4 border-b border-dashed border-zinc-900 pb-2">
            *** START OF SECURE CRYPTO TELEMETRY LOG [ZERO KNOWLEDGE SANCTIONED] ***
          </div>

          <AnimatePresence initial={false}>
            {messages.map((msg) => {
              const isMe = msg.senderId === participantId;
              
              if (msg.isSystem) {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-center text-3xs select-none font-bold"
                  >
                    <span className="text-zinc-500 bg-zinc-900/60 border border-zinc-800 px-3.5 py-1.5 uppercase rounded-full tracking-widest leading-loose inline-block">
                      {msg.senderUsername === "ALARM" ? (
                        <span className="text-cyber-neon-red font-black animate-pulse">[SECURITY BREACH ALERT] {msg.text}</span>
                      ) : (
                        <span>[SYSLOG] {msg.text}</span>
                      )}
                    </span>
                  </motion.div>
                );
              }

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, scale: 0.98, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                >
                  <div className="flex items-center gap-2 text-3xs mb-1.5 select-none text-cyber-text-dim font-bold">
                    <span className={isMe ? "text-cyber-neon-green" : "text-cyber-neon-blue"}>
                      {isMe ? "LOCAL_OPERATOR" : msg.senderUsername}
                    </span>
                    <span className="text-zinc-700">|</span>
                    <span>
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>

                  <div
                    className={`max-w-[85%] text-xs border p-3 rounded-sm leading-relaxed relative ${
                      isMe
                        ? "bg-cyber-neon-green/5 border-cyber-neon-green/40 text-cyber-text-bright shadow-[0_0_10px_rgba(16,185,129,0.05)]"
                        : "bg-black/40 border-cyber-border text-cyber-text-dim"
                    }`}
                  >
                    {msg.text}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Typing Telemetry overlay */}
          <AnimatePresence>
            {typingNames.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 5 }}
                className="text-3xs text-cyber-neon-green select-none font-bold tracking-widest uppercase flex items-center gap-2 italic"
              >
                <span className="flex h-1.5 w-1.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyber-neon-green opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-cyber-neon-green"></span>
                </span>
                <span>
                  {typingNames.join(", ")} {typingNames.length === 1 ? "is" : "are"} decrypting keystroke packets...
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          <div ref={messagesEndRef} />
        </div>

        {/* Shell Commands / Terminal Text Transmissions */}
        <div className="border-t border-cyber-border bg-black/40 p-4">
          <form onSubmit={handleSend} className="flex gap-3">
            <div className="relative flex-1">
              <span className="absolute left-3.5 top-3 text-cyber-neon-green text-xs font-bold animate-pulse">
                $
              </span>
              <input
                type="text"
                required
                maxLength={2000}
                placeholder="Compose encrypted message..."
                value={inputText}
                onChange={handleInputChange}
                className="w-full bg-black/60 border border-cyber-border focus:border-cyber-neon-green text-cyber-text-bright text-xs pl-8 pr-4 py-3 focus:outline-none focus:shadow-[0_0_10px_rgba(16,185,129,0.05)] transition-all duration-300 placeholder-zinc-700"
              />
            </div>

            <button
              type="submit"
              disabled={!inputText.trim() || !isConnected}
              className="border border-cyber-neon-green hover:bg-cyber-neon-green hover:text-black text-cyber-neon-green px-5 py-3 flex items-center justify-center gap-2 transition-all duration-300 text-xs font-bold uppercase tracking-widest disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-cyber-neon-green cursor-pointer"
            >
              <Send size={13} />
              Transmit
            </button>
          </form>

          {/* Quick Shortcuts Hint overlay footer */}
          <div className="flex items-center justify-between text-4xs text-zinc-600 mt-2.5 uppercase tracking-wider select-none">
            <span>Tunnel Status: {isConnected ? "OPERATIONAL" : "MUTED"}</span>
            <span>Shortcut: [Ctrl + L] Wipe viewport Locally</span>
          </div>
        </div>
      </div>
    </div>
  );
}
