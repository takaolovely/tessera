<p align="center">
  <img src="./web/src/app/icon.svg" width="76" height="76" alt="Tessera Logo" />
</p>

<h1 align="center">Tessera</h1>

<p align="center">
  <strong>On-Chain Confirmation of Payee & Gasless Stablecoin Settlement on QDay Aevum</strong>
</p>

<p align="center">
  <a href="https://tessera-xi-gold.vercel.app"><strong>Live App</strong></a> ·
  <a href="https://tessera-xi-gold.vercel.app/judge"><strong>Judge Lab (Zero-Wallet Audit)</strong></a> ·
  <a href="https://explorer-test.qday.info/address/0x9ae827ED2f037224a25Aebb0dF30a933aa61264D"><strong>Blockscout Contract</strong></a>
</p>

<p align="center">
  <code>Network: QDay Aevum (44005)</code> ·
  <code>Identity: ERC-8004</code> ·
  <code>Gasless: EIP-3009</code> ·
  <code>Stack: Next.js 16 + viem</code>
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

| Route | Live URL | Purpose |
| :--- | :--- | :--- |
| **`/` (Overview)** | [tessera-xi-gold.vercel.app](https://tessera-xi-gold.vercel.app) | Product introduction, interactive **Branching Circuit Pipeline** (`Valid Match` vs `Poisoned Spoof`), target personas, architecture showcase, and comparison matrix. |
| **`/app` (App Console)** | [tessera-xi-gold.vercel.app/app](https://tessera-xi-gold.vercel.app/app) | Full wallet-connected user flow: 3-step verified `Send`, `My Handles` (claim, live availability check, interactive owned-handle selector, wallet rotation, pause/resume), and `Activity` on-chain receipt ledger. |
| **`/judge` (Judge Lab)** | [tessera-xi-gold.vercel.app/judge](https://tessera-xi-gold.vercel.app/judge) | **Zero-wallet live security audit suite.** Judges can run 4 live RPC/relayer vectors (`VEC-01` to `VEC-04`) and a **1-Byte Address Spoof Tester** directly against QDay Aevum without MetaMask or testnet gas. |
| **`/api/relay`** | `/api/relay` | Server-side EIP-3009 relayer endpoint executing `payVerifiedGasless()` and live revert proofs against QDay Aevum RPC. |

---

## Deployed Contracts (QDay Aevum Testnet)

- **Chain ID:** `44005`
- **RPC URL:** `https://rpc-test.qday.info`
- **Explorer:** `https://explorer-test.qday.info`

| Contract | Address | Role |
| :--- | :--- | :--- |
| **PayeeRegistry8004** | [`0xFb70b24f1622fe1f4e5b9b1DD8f9ba49f0a60543`](https://explorer-test.qday.info/address/0xFb70b24f1622fe1f4e5b9b1DD8f9ba49f0a60543) | ERC-721 / ERC-8004 payee identity registry (`registerPayee`, `verifyPayee`, `updatePayoutWallet`, `setPayeeActive`) |
| **PayeeGuardRail** | [`0x9ae827ED2f037224a25Aebb0dF30a933aa61264D`](https://explorer-test.qday.info/address/0x9ae827ED2f037224a25Aebb0dF30a933aa61264D) | Atomic Confirmation of Payee payment rail (`payVerified`, `payVerifiedGasless`, invoice replay lock, on-chain receipts) |
| **tUSD8 (EIP-3009 v2)** | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) | 6-decimal test stablecoin supporting `transferWithAuthorization` |

---

## Judge Lab — Live Verification Vectors

Open [Judge Lab](https://tessera-xi-gold.vercel.app/judge) and click **Run All 4 Live Vectors** to verify live EVM behavior with zero wallet setup:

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