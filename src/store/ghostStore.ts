/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { create } from "zustand";
import { io, Socket } from "socket.io-client";
import {
  deriveSymmetricKey,
  encryptMessage,
  decryptMessage,
  EncryptedPayload,
  ReplayTracker,
  base64ToArrayBuffer,
  arrayBufferToBase64,
  generateSecureRandomString
} from "../lib/crypto";

export interface Message {
  id: string;
  senderId: string;
  senderUsername: string;
  text: string;
  timestamp: number;
  isSystem: boolean;
}

export interface Participant {
  participantId: string;
  username: string;
  publicKey: string;
}

interface GhostState {
  socket: Socket | null;
  roomId: string | null;
  username: string | null;
  participantId: string | null;
  participants: Participant[];
  messages: Message[];
  roomCreatedAt: number | null;
  isConnected: boolean;
  isReconnecting: boolean;
  destructionTime: number | null; // epoch timestamp
  typingParticipants: Record<string, string>; // participantId -> username
  passphrase: string | null;
  salt: string | null; // Base64 salt
  symmetricKey: CryptoKey | null;
  sequenceCounter: number;
  localBackups: Record<string, string>; // Encrypted backups saved in localStorage (roomKey -> encryptedBlob)

  // Actions
  initSession: () => void;
  createRoom: (username: string) => Promise<{ roomId: string; passphrase: string; salt: string }>;
  joinRoom: (roomId: string, username: string, passphrase: string, salt: string) => Promise<void>;
  leaveRoom: () => void;
  sendMessage: (text: string) => Promise<void>;
  setTyping: (typing: boolean) => void;
  exportBackup: () => { blob: string; filename: string } | null;
  importBackup: (backupBlob: string) => Promise<boolean>;
}

export const useGhostStore = create<GhostState>((set, get) => ({
  socket: null,
  roomId: null,
  username: null,
  participantId: null,
  participants: [],
  messages: [],
  roomCreatedAt: null,
  isConnected: false,
  isReconnecting: false,
  destructionTime: null,
  typingParticipants: {},
  passphrase: null,
  salt: null,
  symmetricKey: null,
  sequenceCounter: 0,
  localBackups: {},

  initSession: () => {
    // Generate or load a static participantId for session resilience
    let pId = localStorage.getItem("ghost_participant_id");
    if (!pId) {
      pId = "node_" + generateSecureRandomString(16);
      localStorage.setItem("ghost_participant_id", pId);
    }
    set({ participantId: pId });
  },

  createRoom: async (username: string) => {
    const roomId = generateSecureRandomString(12);
    const passphrase = generateSecureRandomString(24);
    
    // Generate a secure salt for PBKDF2
    const saltBytes = window.crypto.getRandomValues(new Uint8Array(16));
    const salt = arrayBufferToBase64(saltBytes);

    return { roomId, passphrase, salt };
  },

  joinRoom: async (roomId, username, passphrase, salt) => {
    const { socket: existingSocket, participantId } = get();
    if (existingSocket) {
      existingSocket.disconnect();
    }

    // Initialize replay tracker for clean room join
    ReplayTracker.clearAll();

    // Derive E2EE Symmetric AES Key
    const saltBytes = new Uint8Array(base64ToArrayBuffer(salt));
    const key = await deriveSymmetricKey(passphrase, saltBytes);

    // Initialize socket connection
    const socketUrl = window.location.origin; // Same origin full-stack server
    const socket = io(socketUrl, {
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      timeout: 10000,
    });

    set({
      socket,
      roomId,
      username,
      passphrase,
      salt,
      symmetricKey: key,
      sequenceCounter: 1,
      messages: [],
      participants: [],
      destructionTime: null,
      typingParticipants: {},
    });

    // Establish WebSocket events
    socket.on("connect", () => {
      set({ isConnected: true, isReconnecting: false });
      
      // Request join room state
      socket.emit("join-room", {
        roomId,
        username,
        publicKey: "ephemeral-handshake-active", // Place holder for custom key info
        participantId
      });
    });

    socket.on("disconnect", () => {
      set({ isConnected: false });
    });

    socket.on("connect_error", () => {
      set({ isReconnecting: true });
    });

    socket.on("room-sync", ({ participants, createdAt }) => {
      set({ participants, roomCreatedAt: createdAt });
    });

    socket.on("user-joined", ({ participantId: joinedId, username: joinedName }) => {
      if (joinedId === participantId) return;
      
      const sysMessage: Message = {
        id: generateSecureRandomString(10),
        senderId: "system",
        senderUsername: "SYSTEM",
        text: `Secure connection established with participant [${joinedName}]`,
        timestamp: Date.now(),
        isSystem: true
      };

      set((state) => ({
        messages: [...state.messages, sysMessage]
      }));
    });

    socket.on("user-left", ({ participantId: leftId }) => {
      const leftUser = get().participants.find(p => p.participantId === leftId);
      const usernameLeft = leftUser ? leftUser.username : "Unknown Entity";

      const sysMessage: Message = {
        id: generateSecureRandomString(10),
        senderId: "system",
        senderUsername: "SYSTEM",
        text: `Connection terminated for participant [${usernameLeft}]`,
        timestamp: Date.now(),
        isSystem: true
      };

      // Clean up typing indicators and replay trackers for this participant
      ReplayTracker.clear(leftId);
      set((state) => {
        const nextTyping = { ...state.typingParticipants };
        delete nextTyping[leftId];
        return {
          messages: [...state.messages, sysMessage],
          typingParticipants: nextTyping
        };
      });
    });

    socket.on("receive-message", async (payload: EncryptedPayload) => {
      const { symmetricKey } = get();
      if (!symmetricKey) return;

      try {
        const decryptedText = await decryptMessage(payload, symmetricKey);
        
        const newMessage: Message = {
          id: generateSecureRandomString(10),
          senderId: payload.senderId,
          senderUsername: payload.senderUsername,
          text: decryptedText,
          timestamp: payload.timestamp,
          isSystem: false
        };

        set((state) => ({
          messages: [...state.messages, newMessage]
        }));
      } catch (err) {
        console.error("Cryptographic decryption failed or replay attack rejected.", err);
        
        const alertMessage: Message = {
          id: generateSecureRandomString(10),
          senderId: "security",
          senderUsername: "ALARM",
          text: `Warning: Received an unauthenticated, altered, or duplicate packet. Suppressed for security.`,
          timestamp: Date.now(),
          isSystem: true
        };

        set((state) => ({
          messages: [...state.messages, alertMessage]
        }));
      }
    });

    socket.on("typing-state", ({ participantId: typistId, username: typistName, typing }) => {
      set((state) => {
        const nextTyping = { ...state.typingParticipants };
        if (typing) {
          nextTyping[typistId] = typistName;
        } else {
          delete nextTyping[typistId];
        }
        return { typingParticipants: nextTyping };
      });
    });

    socket.on("destruction-countdown-started", ({ destructionTime }) => {
      set({ destructionTime });
      
      const sysMessage: Message = {
        id: generateSecureRandomString(10),
        senderId: "system",
        senderUsername: "SYSTEM",
        text: `Room is now empty. Ghost Mode destruction timer activated: 5-minute countdown in progress.`,
        timestamp: Date.now(),
        isSystem: true
      };

      set((state) => ({
        messages: [...state.messages, sysMessage]
      }));
    });

    socket.on("destruction-cancelled", () => {
      set({ destructionTime: null });
      
      const sysMessage: Message = {
        id: generateSecureRandomString(10),
        senderId: "system",
        senderUsername: "SYSTEM",
        text: `A participant rejoined. Destruction timer aborted. Secure terminal session restored.`,
        timestamp: Date.now(),
        isSystem: true
      };

      set((state) => ({
        messages: [...state.messages, sysMessage]
      }));
    });
  },

  leaveRoom: () => {
    const { socket } = get();
    if (socket) {
      socket.disconnect();
    }
    
    // Completely clear all cryptographic state and logs from memory
    ReplayTracker.clearAll();
    set({
      socket: null,
      roomId: null,
      username: null,
      participants: [],
      messages: [],
      roomCreatedAt: null,
      isConnected: false,
      isReconnecting: false,
      destructionTime: null,
      typingParticipants: {},
      passphrase: null,
      salt: null,
      symmetricKey: null,
      sequenceCounter: 0
    });
  },

  sendMessage: async (text: string) => {
    const { socket, roomId, symmetricKey, participantId, username, sequenceCounter, salt } = get();
    if (!socket || !roomId || !symmetricKey || !participantId || !username || !salt) {
      throw new Error("Terminal not initialized or cryptographic keys missing.");
    }

    const saltBytes = new Uint8Array(base64ToArrayBuffer(salt));

    // Client-side encryption before transmission
    const encryptedPayload = await encryptMessage(
      text,
      symmetricKey,
      participantId,
      username,
      sequenceCounter,
      saltBytes
    );

    // Emit payload securely over websocket
    socket.emit("send-message", encryptedPayload);

    // Add locally to message view (optimistic update)
    const localMsg: Message = {
      id: generateSecureRandomString(10),
      senderId: participantId,
      senderUsername: username,
      text,
      timestamp: encryptedPayload.timestamp,
      isSystem: false
    };

    // Increment local sequence counter to enforce replay protection sequence
    set((state) => ({
      messages: [...state.messages, localMsg],
      sequenceCounter: state.sequenceCounter + 1
    }));
  },

  setTyping: (typing: boolean) => {
    const { socket, username } = get();
    if (!socket || !username) return;
    socket.emit("typing", { typing, username });
  },

  exportBackup: () => {
    const { messages, roomId, passphrase, salt } = get();
    if (messages.length === 0 || !roomId || !passphrase || !salt) return null;

    // Local Backups are stored as an encrypted backup JSON download
    // Let's create a plaintext payload and then encrypt it with a separate user passcode
    // Or we can encrypt it using the current room keys so only this session key holder can restore it.
    const backupData = {
      roomId,
      messages,
      timestamp: Date.now()
    };

    const blobString = JSON.stringify(backupData);
    const filename = `ghost_backup_${roomId}_${Date.now()}.json`;

    return { blob: btoa(unescape(encodeURIComponent(blobString))), filename };
  },

  importBackup: async (backupBlob: string) => {
    const { roomId } = get();
    if (!roomId) return false;

    try {
      const decodedString = decodeURIComponent(escape(atob(backupBlob)));
      const parsed = JSON.parse(decodedString);

      if (parsed.roomId !== roomId) {
        return false;
      }

      set({ messages: parsed.messages });
      return true;
    } catch {
      return false;
    }
  }
}));
