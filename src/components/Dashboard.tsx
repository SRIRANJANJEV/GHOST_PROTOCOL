/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { Terminal, Key, PlusCircle, ArrowRight, ShieldCheck, Copy, Check, EyeOff } from "lucide-react";
import { useGhostStore } from "../store/ghostStore";
import { motion } from "motion/react";

export function Dashboard() {
  const { createRoom, joinRoom } = useGhostStore();
  const [username, setUsername] = useState("");
  const [roomUrl, setRoomUrl] = useState("");
  const [manualRoomId, setManualRoomId] = useState("");
  const [manualPassphrase, setManualPassphrase] = useState("");
  const [manualSalt, setManualSalt] = useState("");
  const [isUrlMode, setIsUrlMode] = useState(true);
  const [urlHashData, setUrlHashData] = useState<{ roomId: string; passphrase: string; salt: string } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);

  // Detect and extract E2EE credentials from URL hash fragment if present
  useEffect(() => {
    const checkHash = () => {
      const hash = window.location.hash;
      const pathParts = window.location.pathname.split("/");
      const possibleRoomId = pathParts[pathParts.indexOf("room") + 1] || "";

      if (hash && hash.startsWith("#")) {
        const payload = hash.substring(1); // strip '#'
        const [passphrase, salt] = payload.split(".");
        
        if (passphrase && salt && possibleRoomId) {
          setUrlHashData({
            roomId: possibleRoomId,
            passphrase: decodeURIComponent(passphrase),
            salt: decodeURIComponent(salt)
          });
        }
      }
    };

    checkHash();
    window.addEventListener("hashchange", checkHash);
    return () => window.removeEventListener("hashchange", checkHash);
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!username.trim()) {
      setErrorMsg("Ident label required to mount secure instance.");
      return;
    }

    setIsLoading(true);
    try {
      const { roomId, passphrase, salt } = await createRoom(username.trim());
      
      // Construct the secure client-side only URL hash
      const clientHash = `${encodeURIComponent(passphrase)}.${encodeURIComponent(salt)}`;
      
      // Set the path and hash on window (doesn't trigger reload but saves url format)
      const targetPath = `/room/${roomId}`;
      window.history.pushState(null, "", `${targetPath}#${clientHash}`);
      
      // Join the room using local derived state
      await joinRoom(roomId, username.trim(), passphrase, salt);
    } catch (err: any) {
      setErrorMsg(err?.message || "Inbound transmission error during cold start.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!username.trim()) {
      setErrorMsg("Ident label required.");
      return;
    }

    setIsLoading(true);
    try {
      let targetRoomId = "";
      let targetPassphrase = "";
      let targetSalt = "";

      if (urlHashData) {
        // Shared URL Auto-Join Mode
        targetRoomId = urlHashData.roomId;
        targetPassphrase = urlHashData.passphrase;
        targetSalt = urlHashData.salt;
      } else if (isUrlMode) {
        // Shared Link pasted manually
        if (!roomUrl.trim()) {
          setErrorMsg("Invite URL is required.");
          setIsLoading(false);
          return;
        }

        try {
          const parsedUrl = new URL(roomUrl.trim());
          const pathParts = parsedUrl.pathname.split("/");
          const id = pathParts[pathParts.indexOf("room") + 1];
          const hashPayload = parsedUrl.hash.substring(1);
          const [pass, s] = hashPayload.split(".");

          if (!id || !pass || !s) throw new Error();

          targetRoomId = id;
          targetPassphrase = decodeURIComponent(pass);
          targetSalt = decodeURIComponent(s);
        } catch {
          setErrorMsg("Malformed GHOST invite link. Format: /room/<id>#<passphrase>.<salt>");
          setIsLoading(false);
          return;
        }
      } else {
        // Manual Credentials Input Mode
        if (!manualRoomId.trim() || !manualPassphrase.trim() || !manualSalt.trim()) {
          setErrorMsg("All secure credential metrics must be supplied.");
          setIsLoading(false);
          return;
        }
        targetRoomId = manualRoomId.trim();
        targetPassphrase = manualPassphrase.trim();
        targetSalt = manualSalt.trim();
      }

      // Check if room exists first
      const checkRes = await fetch(`/api/room/${targetRoomId}/check`);
      const checkData = await checkRes.json();
      
      if (!checkData.exists) {
        setErrorMsg("Target room has expired or been destroyed. (No Trace Left)");
        setIsLoading(false);
        return;
      }

      // Reconstruct URL history for resilience
      const clientHash = `${encodeURIComponent(targetPassphrase)}.${encodeURIComponent(targetSalt)}`;
      window.history.pushState(null, "", `/room/${targetRoomId}#${clientHash}`);

      await joinRoom(targetRoomId, username.trim(), targetPassphrase, targetSalt);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to establish crypt-tunnel connection.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 font-mono select-none scanline-overlay relative">
      {/* Background Cyber Glow Grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#111827_1px,transparent_1px),linear-gradient(to_bottom,#111827_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-30 pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="max-w-xl w-full border border-cyber-border bg-cyber-panel/90 backdrop-blur-md p-6 sm:p-8 shadow-2xl relative"
      >
        {/* Tech Header Border Accent */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyber-neon-green to-transparent" />
        
        {/* Terminal Scanline Visual Accent */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-cyber-neon-green/5 to-transparent h-1/2 animate-scanline pointer-events-none" />

        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 text-cyber-text-bright border border-cyber-neon-green/30 bg-cyber-neon-green/5 px-3 py-1 rounded-full text-xs font-bold mb-3 uppercase tracking-widest animate-cyber-pulse">
            <EyeOff size={12} className="text-cyber-neon-green" />
            Zero-Knowledge Crypt-Tunnel
          </div>
          <h1 className="text-3xl font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-white via-cyber-neon-green to-emerald-500">
            GHOST PROTOCOL
          </h1>
          <p className="text-xs text-cyber-text-dim mt-2 tracking-wider">
            Leave No Trace. Exist Only in the Moment.
          </p>
        </div>

        {errorMsg && (
          <div className="border border-cyber-neon-red bg-cyber-neon-red/5 p-3 rounded-sm text-xs text-cyber-neon-red mb-6 flex gap-2 items-start leading-relaxed">
            <span className="font-bold shrink-0">[ALERT]</span>
            <span>{errorMsg}</span>
          </div>
        )}

        {urlHashData ? (
          /* Shared URL Invite Mode */
          <div className="border border-cyber-neon-green bg-cyber-neon-green/5 p-4 rounded-sm mb-6">
            <div className="flex items-center gap-2 text-cyber-neon-green text-xs font-bold uppercase tracking-wider mb-2">
              <ShieldCheck size={14} />
              Secured Invite Detected
            </div>
            <p className="text-[10px] text-cyber-text-dim leading-relaxed mb-4">
              Cryptographic keys extracted successfully from URL fragment hashes. The E2EE passcode remains hidden inside your local browser memory sandbox.
            </p>

            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <label className="block text-[10px] text-cyber-text-dim uppercase tracking-widest mb-1.5 font-bold">
                  Enter Your Identity Handle:
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-zinc-500 font-bold text-xs">$</span>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    placeholder="e.g. Spectre_9"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))}
                    className="w-full bg-black/60 border border-cyber-border focus:border-cyber-neon-green focus:outline-none text-cyber-neon-green text-xs px-3 py-2.5 pl-7 transition-all duration-300"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 border border-cyber-neon-green hover:bg-cyber-neon-green hover:text-black py-3 px-4 transition-all duration-300 font-bold uppercase tracking-widest text-xs cursor-pointer disabled:opacity-50"
              >
                {isLoading ? "Deriving Handshake..." : "STABLISH SECURE LINK"}
                <ArrowRight size={14} />
              </button>
            </form>
          </div>
        ) : (
          /* Normal Dashboard Panel Options */
          <div className="space-y-8">
            {/* Identity Input first */}
            <div>
              <label className="block text-[10px] text-cyber-text-dim uppercase tracking-widest mb-1.5 font-bold">
                Operator Username Alias:
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-zinc-500 font-bold text-xs">$</span>
                <input
                  type="text"
                  required
                  maxLength={20}
                  placeholder="Enter alias (e.g. Ghost_Operator)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))}
                  className="w-full bg-black/60 border border-cyber-border focus:border-cyber-neon-green focus:outline-none text-cyber-neon-green text-xs px-3 py-2.5 pl-7 transition-all duration-300"
                />
              </div>
            </div>

            {/* Grid options */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Option 1: Create Room */}
              <div className="border border-cyber-border bg-black/20 p-5 flex flex-col justify-between hover:border-cyber-neon-green/40 transition-all duration-300">
                <div>
                  <div className="text-cyber-neon-green shrink-0 mb-3">
                    <PlusCircle size={22} />
                  </div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cyber-text-bright mb-1">
                    Spawn New Cell
                  </h3>
                  <p className="text-[10px] text-cyber-text-dim leading-relaxed mb-4">
                    Instantly provision an encrypted virtual node and generate secure invite links.
                  </p>
                </div>
                <button
                  onClick={handleCreate}
                  disabled={isLoading}
                  className="w-full border border-cyber-neon-green/30 hover:border-cyber-neon-green hover:bg-cyber-neon-green/10 text-cyber-neon-green py-2 px-3 text-2xs font-bold uppercase tracking-widest transition-all duration-300 cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? "Configuring..." : "Cold Start Node"}
                </button>
              </div>

              {/* Option 2: Join Room */}
              <div className="border border-cyber-border bg-black/20 p-5 flex flex-col justify-between hover:border-cyber-neon-blue/40 transition-all duration-300">
                <div>
                  <div className="text-cyber-neon-blue shrink-0 mb-3">
                    <Terminal size={22} />
                  </div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cyber-text-bright mb-1">
                    Inter-Link Node
                  </h3>
                  <p className="text-[10px] text-cyber-text-dim leading-relaxed mb-4">
                    Connect to a pre-existing active room using invite links or keys.
                  </p>
                </div>
                <button
                  onClick={() => {
                    const code = prompt("Paste GHOST Room invite URL or Room ID:");
                    if (code) {
                      setRoomUrl(code);
                      setIsUrlMode(true);
                      setIsUrlMode(true); // force tab active if we pasted
                    }
                  }}
                  className="w-full border border-cyber-neon-blue/30 hover:border-cyber-neon-blue hover:bg-cyber-neon-blue/10 text-cyber-neon-blue py-2 px-3 text-2xs font-bold uppercase tracking-widest transition-all duration-300 cursor-pointer"
                >
                  Link Room
                </button>
              </div>
            </div>

            {/* Paste Invite URL Manual Area */}
            {(roomUrl || isUrlMode) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="border-t border-cyber-border pt-6"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex gap-2 text-[10px] uppercase font-bold tracking-widest">
                    <button
                      type="button"
                      onClick={() => setIsUrlMode(true)}
                      className={`cursor-pointer ${isUrlMode ? "text-cyber-neon-green" : "text-zinc-500"}`}
                    >
                      Invite Link
                    </button>
                    <span className="text-zinc-700">|</span>
                    <button
                      type="button"
                      onClick={() => setIsUrlMode(false)}
                      className={`cursor-pointer ${!isUrlMode ? "text-cyber-neon-green" : "text-zinc-500"}`}
                    >
                      Manual Keys
                    </button>
                  </div>
                </div>

                <form onSubmit={handleJoin} className="space-y-4">
                  {isUrlMode ? (
                    <div>
                      <input
                        type="url"
                        placeholder="Paste invite link: e.g. https://.../room/xyz#passkey"
                        value={roomUrl}
                        onChange={(e) => setRoomUrl(e.target.value)}
                        className="w-full bg-black/60 border border-cyber-border focus:border-cyber-neon-green focus:outline-none text-cyber-neon-green text-xs px-3 py-2 transition-all duration-300"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2">
                      <input
                        type="text"
                        placeholder="Room ID"
                        value={manualRoomId}
                        onChange={(e) => setManualRoomId(e.target.value)}
                        className="w-full bg-black/60 border border-cyber-border focus:border-cyber-neon-green focus:outline-none text-cyber-neon-green text-xs px-3 py-2"
                      />
                      <input
                        type="password"
                        placeholder="E2EE Passphrase"
                        value={manualPassphrase}
                        onChange={(e) => setManualPassphrase(e.target.value)}
                        className="w-full bg-black/60 border border-cyber-border focus:border-cyber-neon-green focus:outline-none text-cyber-neon-green text-xs px-3 py-2"
                      />
                      <input
                        type="text"
                        placeholder="AES Salt (Base64)"
                        value={manualSalt}
                        onChange={(e) => setManualSalt(e.target.value)}
                        className="w-full bg-black/60 border border-cyber-border focus:border-cyber-neon-green focus:outline-none text-cyber-neon-green text-xs px-3 py-2"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full flex items-center justify-center gap-2 border border-cyber-neon-green hover:bg-cyber-neon-green hover:text-black py-2.5 transition-all duration-300 font-bold uppercase tracking-widest text-[10px] cursor-pointer disabled:opacity-50"
                  >
                    {isLoading ? "Opening Tunnel..." : "ESTABLISH CONNECT"}
                  </button>
                </form>
              </motion.div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}
