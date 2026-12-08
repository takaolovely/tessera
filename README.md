<p align="center">
  <img src="./web/src/app/icon.svg" width="76" height="76" alt="Tessera Logo" />
</p>

<h1 align="center">Tessera</h1>

<p align="center">
  <strong>On-Chain Confirmation of Payee &amp; Gasless Stablecoin Settlement on QDay Aevum</strong>
</p>

<p align="center">
  <a href="[https://explorer-test.qday.info/address/0x9ae827ED2f037224a25Aebb0dF30a933aa61264D](https://explorer-test.qday.info/address/0x9ae827ED2f037224a25Aebb0dF30a933aa61264D)">
    <img src="[https://img.shields.io/badge/Network-QDay%20Aevum%20(44005)-21d2ed?style=flat-square&logoColor=0d0d0f](https://img.shields.io/badge/Network-QDay%20Aevum%20(44005)-21d2ed?style=flat-square&logoColor=0d0d0f)" alt="QDay Aevum 44005" />
  </a>
  <img src="[https://img.shields.io/badge/Identity-ERC--8004-111113?style=flat-square](https://img.shields.io/badge/Identity-ERC--8004-111113?style=flat-square)" alt="ERC-8004" />
  <img src="[https://img.shields.io/badge/Gasless-EIP--3009-111113?style=flat-square](https://img.shields.io/badge/Gasless-EIP--3009-111113?style=flat-square)" alt="EIP-3009" />
  <img src="[https://img.shields.io/badge/Frontend-Next.js%2016%20%2B%20viem-111113?style=flat-square](https://img.shields.io/badge/Frontend-Next.js%2016%20%2B%20viem-111113?style=flat-square)" alt="Next.js 16 + viem" />
</p>

---

## Overview

Named after the Roman two-part verification token (*tessera hospitalis*), **Tessera** brings bank-grade **Confirmation of Payee (CoP)** directly to the EVM layer.

Raw `0x` hex addresses make users vulnerable to **address poisoning** and clipboard hijackers, where attackers generate lookalike decoy addresses matching the first and last 4 characters. Tessera eliminates this at the smart contract level:

1. **Recipients claim a `@handle` once** — minting an ERC-8004 payee identity bound on-chain to their official payout wallet (rotatable or pausable anytime without changing the handle).
2. **Payers verify `@handle` + `0x` address before sending** — Tessera validates all 20 bytes on-chain. If even a single hex byte is altered, `PayeeGuardRail` reverts atomically with `PayeeAddressMismatch` before any token leaves the sender's wallet.
3. **Gasless settlement with replay protection** — Payers sign a single off-chain EIP-3009 (`TransferWithAuthorization`) message and settle `tUSD8` with **0 tQDAY** gas, while every `keccak256(invoiceId)` is locked on-chain against duplicate payments.

---

## Application Routes

| Route | Purpose |
| :--- | :--- |
| **`/` (Overview)** | Product introduction, interactive **Branching Circuit Pipeline** (`Valid Match` vs `Poisoned Spoof`), target personas, architecture showcase, and comparison matrix. |
| **`/app` (App Console)** | Full wallet-connected user flow: 3-step verified `Send`, `My Handles` (claim, live availability check, interactive owned-handle selector, wallet rotation, pause/resume), and `Activity` on-chain receipt ledger. |
| **`/judge` (Judge Lab)** | **Zero-wallet live security audit suite.** Judges can run 4 live RPC/relayer vectors (`VEC-01` to `VEC-04`) and a **1-Byte Address Spoof Tester** directly against QDay Aevum without MetaMask or testnet gas. |
| **`/api/relay`** | Server-side EIP-3009 relayer endpoint executing `payVerifiedGasless()` and live revert proofs against QDay Aevum RPC. |

---

## Deployed Contracts (QDay Aevum Testnet)

- **Chain ID:** `44005`
- **RPC URL:** `[https://rpc-test.qday.info](https://rpc-test.qday.info)`
- **Explorer:** `[https://explorer-test.qday.info](https://explorer-test.qday.info)`

| Contract | Address | Role |
| :--- | :--- | :--- |
| **PayeeRegistry8004** | [`0xFb70b24f1622fe1f4e5b9b1DD8f9ba49f0a60543`](https://explorer-test.qday.info/address/0xFb70b24f1622fe1f4e5b9b1DD8f9ba49f0a60543) | ERC-721 / ERC-8004 payee identity registry (`registerPayee`, `verifyPayee`, `updatePayoutWallet`, `setPayeeActive`) |
| **PayeeGuardRail** | [`0x9ae827ED2f037224a25Aebb0dF30a933aa61264D`](https://explorer-test.qday.info/address/0x9ae827ED2f037224a25Aebb0dF30a933aa61264D) | Atomic Confirmation of Payee payment rail (`payVerified`, `payVerifiedGasless`, invoice replay lock, on-chain receipts) |
| **tUSD8 (EIP-3009 v2)** | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) | 6-decimal test stablecoin supporting `transferWithAuthorization` |

---

## Judge Lab — Live Verification Vectors

Open `/judge` and click **Run All 4 Live Vectors** to verify live EVM behavior with zero wallet setup:

| Vector | Execution | Expected On-Chain Result |
| :--- | :--- | :--- |
| **`VEC-01`** | Live EIP-3009 gasless settlement (`0.01 tUSD8` -> `@acme-studio`) | Confirmed tx hash on QDay Blockscout |
| **`VEC-02`** | Lookalike address poisoning payload (`0xb588...fd36`) | Atomic revert: `PayeeAddressMismatch` |
| **`VEC-03`** | Payment to unregistered handle (`@ghost-vendor-404`) | Atomic revert: `PayeeUnregistered` |
| **`VEC-04`** | Re-submission of an already settled `invoiceRef` hash | Atomic revert: `InvoiceAlreadyPaid` |

---

## Repository Structure

```text
.
├── contracts/          # Solidity smart contracts (Foundry)
│   └── src/
│       ├── PayeeRegistry8004.sol
│       └── PayeeGuardRail.sol
└── web/                # Next.js 16 App Router frontend + EIP-3009 relayer
    └── src/
        ├── app/
        │   ├── page.tsx            # Overview & Branching Circuit Pipeline
        │   ├── app/page.tsx        # Send, My Handles & Activity Console
        │   ├── judge/page.tsx      # Zero-Wallet Live Security Audit Lab
        │   ├── api/relay/route.ts  # Gasless EIP-3009 Relayer API
        │   └── icon.svg            # Tessera Vector Emblem
        ├── components/
        └── lib/contracts.ts        # Chain config, ABIs & EIP-712 typed data
```

---

## Local Development

### Prerequisites
- Node.js 20+
- A funded QDay Aevum relayer key (`tQDAY` for gas + `tUSD8` for zero-wallet demo settlements)

### Setup & Run

```bash
cd web
npm install
```

Create `web/.env.local`:

```env
RELAYER_PRIVATE_KEY=0xYOUR_RELAYER_PRIVATE_KEY
```

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

For a production build check:

```bash
npm run build
npm run start
```

---

## Deployment (Vercel)

1. Import this repository into **Vercel**.
2. Set **Root Directory** to `web`.
3. Add `RELAYER_PRIVATE_KEY` under **Project Settings -> Environment Variables**.
4. Deploy — `/`, `/app`, `/judge`, and `/api/relay` will be live immediately.

> **Security Note:** Never commit `web/.env.local` or `contracts/.env` to version control.