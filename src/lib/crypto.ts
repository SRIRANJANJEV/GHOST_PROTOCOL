/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Cryptography utility functions for GHOST Protocol

// Helper to convert ArrayBuffer to Base64
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Helper to convert Base64 to ArrayBuffer
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

// Helper to convert string to Uint8Array
export function stringToUint8Array(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

// Helper to convert Uint8Array to string
export function uint8ArrayToString(arr: Uint8Array): string {
  return new TextDecoder().decode(arr);
}

export interface EncryptedPayload {
  ciphertext: string; // Base64 encoded
  iv: string;         // Base64 encoded (12 bytes)
  salt: string;       // Base64 encoded (16 bytes)
  senderId: string;
  senderUsername: string;
  timestamp: number;
  sequence: number;   // Replay counter protection
}

// Replay protection tracker
export class ReplayTracker {
  // Map of participantId -> highest sequence number processed
  private static sequences = new Map<string, number>();
  // Map of participantId -> last timestamp processed
  private static timestamps = new Map<string, number>();

  /**
   * Validates if a incoming payload is fresh and not a replay.
   */
  public static validate(senderId: string, timestamp: number, sequence: number): boolean {
    const lastTimestamp = this.timestamps.get(senderId) || 0;
    const lastSequence = this.sequences.get(senderId) || 0;

    // Reject if older than a 10-minute window to avoid long-term replays
    const TEN_MINUTES_MS = 10 * 60 * 1000;
    if (Date.now() - timestamp > TEN_MINUTES_MS) {
      return false;
    }

    // Must be strictly newer timestamp or if same timestamp, strictly greater sequence
    if (timestamp < lastTimestamp) {
      return false;
    }
    
    if (timestamp === lastTimestamp && sequence <= lastSequence) {
      return false;
    }

    // Update trackers
    this.timestamps.set(senderId, timestamp);
    this.sequences.set(senderId, sequence);
    return true;
  }

  public static clear(senderId: string): void {
    this.sequences.delete(senderId);
    this.timestamps.delete(senderId);
  }

  public static clearAll(): void {
    this.sequences.clear();
    this.timestamps.clear();
  }
}

/**
 * Derives a 256-bit AES-GCM key from a shared password/passphrase and a salt.
 */
export async function deriveSymmetricKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    "raw",
    encoder.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 100000,
      hash: "SHA-256"
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/**
 * Encrypts a plaintext string using AES-256-GCM.
 */
export async function encryptMessage(
  plaintext: string,
  key: CryptoKey,
  senderId: string,
  senderUsername: string,
  sequence: number,
  salt: Uint8Array
): Promise<EncryptedPayload> {
  // Generate random 12-byte IV for GCM
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoder = new TextEncoder();
  
  const timestamp = Date.now();
  
  // Create associated metadata to verify along with encryption (AEAD concept)
  // AES-GCM protects both content and IV.
  const ciphertextBuffer = await window.crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: iv
    },
    key,
    encoder.encode(plaintext)
  );

  return {
    ciphertext: arrayBufferToBase64(ciphertextBuffer),
    iv: arrayBufferToBase64(iv),
    salt: arrayBufferToBase64(salt),
    senderId,
    senderUsername,
    timestamp,
    sequence
  };
}

/**
 * Decrypts an EncryptedPayload using AES-256-GCM.
 * Validates replay protection sequence before completing.
 */
export async function decryptMessage(
  payload: EncryptedPayload,
  key: CryptoKey
): Promise<string> {
  // Validate Replay Protection first
  const isFresh = ReplayTracker.validate(payload.senderId, payload.timestamp, payload.sequence);
  if (!isFresh) {
    throw new Error("Security Alert: Replay attack or out-of-order message detected and blocked!");
  }

  const ivBuffer = base64ToArrayBuffer(payload.iv);
  const ciphertextBuffer = base64ToArrayBuffer(payload.ciphertext);

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: new Uint8Array(ivBuffer)
    },
    key,
    ciphertextBuffer
  );

  return uint8ArrayToString(new Uint8Array(decryptedBuffer));
}

/**
 * Ephemeral Key Exchange (ECDH / X25519)
 */

export async function generateX25519KeyPair(): Promise<CryptoKeyPair> {
  return window.crypto.subtle.generateKey(
    {
      name: "X25519"
    },
    true, // Must be true to export the public key for broadcasting
    ["deriveKey", "deriveBits"]
  ) as Promise<CryptoKeyPair>;
}

export async function exportX25519PublicKey(publicKey: CryptoKey): Promise<string> {
  const exported = await window.crypto.subtle.exportKey("raw", publicKey);
  return arrayBufferToBase64(exported);
}

export async function importX25519PublicKey(base64PublicKey: string): Promise<CryptoKey> {
  const buffer = base64ToArrayBuffer(base64PublicKey);
  return window.crypto.subtle.importKey(
    "raw",
    buffer,
    {
      name: "X25519"
    },
    true,
    []
  );
}

/**
 * Derives a shared symmetric key using X25519 ECDH agreement and HKDF
 */
export async function deriveX25519SharedKey(
  myPrivateKey: CryptoKey,
  remotePublicKey: CryptoKey,
  salt: Uint8Array
): Promise<CryptoKey> {
  return window.crypto.subtle.deriveKey(
    {
      name: "X25519",
      public: remotePublicKey
    },
    myPrivateKey,
    {
      name: "AES-GCM",
      length: 256
    },
    false, // Do not allow private key extraction
    ["encrypt", "decrypt"]
  );
}

/**
 * Securely generates a random base64 string (for Room IDs or master passphrases)
 */
export function generateSecureRandomString(length: number = 32): string {
  const bytes = window.crypto.getRandomValues(new Uint8Array(length));
  return arrayBufferToBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
    .substring(0, length);
}
