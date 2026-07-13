# 👁️ GHOST Protocol

> **"Leave No Trace. Exist Only in the Moment."**

GHOST Protocol is an open-source, zero-knowledge, end-to-end encrypted (E2EE), real-time collaboration terminal. Designed for operations requiring high confidentiality, GHOST guarantees that no plaintexts ever touch the network or the server. 

With an ephemeral, memory-only backend architecture and client-side web cryptographic isolation, messages disappear forever the moment a session expires.

---

## 🚀 Key Architectural Strengths

*   **Zero-Knowledge Key Derivation**: Symmetric keys are derived on the client using **PBKDF2** (100,000 iterations of SHA-256) and a cryptographically secure salt. The raw passphrase and salt reside only in the browser's in-memory React state.
*   **Invisible Invitations (URL Hashes)**: Invite links use URL hash fragments (`https://domain.com/room/<id>#<passphrase>.<salt>`). Browsers strictly resolve fragments locally and **never** transmit the hash portion in HTTP requests, rendering the key invisible to the network, proxies, and the Express server.
*   **Monotonic Replay Protection**: Every packet carries a high-resolution timestamp and sequence counter. The decrypting client validates sequence freshness using an in-memory sliding tracker, suppressing replay attacks, duplicates, or backwards packet injections.
*   **Auto-Destruct Lifecycles**: The server operates on a memory-only registry. When the last participant leaves a secure room, a 5-minute countdown is triggered. If no one rejoins before expiry, the server garbage-collects the room and purges all socket connections.

---

## 📂 System Directory Layout

```text
/
├── server.ts                       # Full-Stack Express Server + Socket.IO Handler
├── package.json                    # Full-Stack npm package definitions & build pipeline
├── tsconfig.json                   # Strict TypeScript compiler definitions
├── vite.config.ts                  # Vite Bundler configurations & HMR boundaries
├── metadata.json                   # Applet permissions & major capabilities mapping
└── src/
    ├── main.tsx                    # React client mounting node
    ├── index.css                   # Global TailwindCSS custom styles & scanlines
    ├── App.tsx                     # Primary layout state controller
    ├── lib/
    │   └── crypto.ts               # Browser Web Crypto API E2EE cryptographic wrapper
    ├── store/
    │   └── ghostStore.ts           # Centralized Zustand client session state machine
    └── components/
        ├── ErrorBoundary.tsx       # Sandboxed crash handler preventing memory leaks
        ├── OfflineIndicator.tsx    # Real-time network severance sentinel
        ├── Header.tsx              # Top telemetry visual control unit
        ├── Dashboard.tsx           # Room creation, secure links & credentials setup
        └── TerminalRoom.tsx        # Crypto-terminal, log stream & backup drawer
```

---

## 🛠️ Cryptographic Underpinnings

```text
   [Creator Node]
  1. Generate rand(RoomID), rand(Passphrase), rand(Salt)
  2. Derive Symmetric Key (PBKDF2 SHA-256, 100k iterations)
  3. Generate client invitation: /room/<RoomID>#<Passphrase>.<Salt>
  4. Connect via Socket.IO -> roomId
                                         │
                                         ▼ (Shared via E2EE side-channel)
                                  [Joiner Node]
                                 1. Extract Passphrase + Salt from URL Hash (Never sent to Server)
                                 2. Derive matching Symmetric Key
                                 3. Connect via Socket.IO -> roomId
```

1.  **Symmetric Cipher**: AES-256-GCM (Authenticated Encryption with Associated Data).
2.  **Key Exchange**: Out-of-band URL fragment distribution + optional ephemeral X25519 ECDH for secure peer-to-peer tunnels.
3.  **Entropy**: Built directly on `window.crypto.getRandomValues()` for all IVs, nonces, and passcodes.

---

## 🛡️ Threat Model & Security Audit (STRIDE)

| Threat Category | Potential Risk | GHOST Defense |
| :--- | :--- | :--- |
| **Spoofing Identity** | Malicious users mimicking operators. | Unique static `participantId` generated via secure client-side entropy and bound during the Socket room synchronization handshake. |
| **Tampering with Data** | Attackers altering ciphertext in transit. | **AES-256-GCM** authenticated tags fail decryption instantly if any bit of the ciphertext or IV has been modified on the wire. |
| **Repudiation** | Denying having sent a message. | Every message is encrypted and bound to the sender's ephemeral session sequence. |
| **Information Disclosure** | Server logs or database leaks exposing logs. | **Zero-Knowledge Architecture**: The Express backend only facilitates packet routing. Text is encrypted *before* transmission; the server never has access to plaintexts. |
| **Denial of Service** | Flooding the room creation server. | In-memory IP rate-limiters constrain API routes to `100 requests per minute`. |
| **Elevation of Privilege** | Users hijacking room admin. | No admin concept; memory-only state maps room peers symmetrically as equals. |

---

## 📡 API & Socket.IO Specifications

### 1. REST Endpoints

#### `GET /api/health`
Checks server vitality, memory footprint, and uptime.
*   **Response**:
    ```json
    {
      "status": "healthy",
      "uptime": 124.5,
      "memoryUsage": { "rss": 42000000, "heapTotal": 31000000 },
      "timestamp": 1783930000
    }
    ```

#### `GET /api/room/:id/check`
Validates room existence without leaking active operator details.
*   **Response**:
    ```json
    {
      "exists": true,
      "participantCount": 2,
      "isCountingDown": false
    }
    ```

### 2. Socket.IO Events

*   `join-room`: Sent by clients to establish connection.
    *   Payload: `{ roomId: string, username: string, publicKey: string, participantId: string }`
*   `send-message`: Transmits the E2EE envelope.
    *   Payload: `{ ciphertext: string, iv: string, salt: string, senderId: string, senderUsername: string, timestamp: number, sequence: number }`
*   `typing`: Broadcasts typing state.
    *   Payload: `{ typing: boolean, username: string }`
*   `room-sync`: Emitted by server to keep active node rosters aligned.
    *   Payload: `{ roomId: string, participants: Array<{ participantId, username, publicKey }>, createdAt: number }`

---

## 🚀 Deployment Guide

### Railway & Vercel (Recommended Hybrid)

1.  **Backend (Railway / Render)**:
    *   Deploy the project folder. Railway automatically triggers the `"build"` and `"start"` scripts inside `package.json`.
    *   **Environment Variables**:
        *   `NODE_ENV=production`
        *   `PORT=3000`
2.  **Frontend (Vercel / Netlify)**:
    *   Alternatively, the entire stack can run as a monostatic container on standard Cloud Run (or AI Studio environments) as standard on port `3000`.

---

## 🔒 Production Checklist

- [x] Strict Content Security Policy (CSP) headers applied to prevent script injections.
- [x] HTTP Strict Transport Security (HSTS) verified for forcing HTTPS.
- [x] `X-Frame-Options` locked to `SAMEORIGIN` with specific exemptions for Google Studio frames.
- [x] Input sanitization enforced on all REST parameters.
- [x] Memory leaks guarded via robust event listener unmounting in React hooks.
- [x] TypeScript set to strict compile checks, ensuring zero implicit `any`.

---

## 👩‍💻 Developer Guide & Contributions

To set up a local development instance:

```bash
# Install dependencies
npm install

# Run full-stack TypeScript Vite Server in watch mode
npm run dev

# Run TypeScript linter checks
npm run lint

# Compile and build production-ready artifacts
npm run build
```

---

## 📝 License
GHOST Protocol is distributed under the Apache-2.0 License.
