<p align="center">
  <img src="../web/src/app/icon.svg" width="64" height="64" alt="Tessera Logo" />
</p>

<h1 align="center">Tessera — Smart Contracts (Foundry)</h1>

On-chain **Confirmation of Payee (CoP)** registry and gasless **EIP-3009** settlement guardrail deployed on **QDay Aevum Testnet (`44005`)**. See the [root README](../README.md) for full architecture and live demo instructions.

## Contracts (`src/`)

| Contract | Deployed Address (QDay Aevum) | Description |
| :--- | :--- | :--- |
| **`PayeeRegistry8004.sol`** | [`0xFb70b24f1622fe1f4e5b9b1DD8f9ba49f0a60543`](https://explorer-test.qday.info/address/0xFb70b24f1622fe1f4e5b9b1DD8f9ba49f0a60543) | ERC-721 / ERC-8004 payee identity registry binding `@handles` to payout wallets with owner-controlled rotation and pause toggles. |
| **`PayeeGuardRail.sol`** | [`0x9ae827ED2f037224a25Aebb0dF30a933aa61264D`](https://explorer-test.qday.info/address/0x9ae827ED2f037224a25Aebb0dF30a933aa61264D) | Atomic recipient verifier (`payVerified`, `payVerifiedGasless`), `keccak256` invoice replay lock, and on-chain receipt ledger. |

## Local Commands

```bash
# Build contracts
forge build

# Run Foundry test suite
forge test -vvv
```

> **Security Note:** Never commit `contracts/.env` containing deployment private keys.