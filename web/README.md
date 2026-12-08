<p align="center">
  <img src="./src/app/icon.svg" width="64" height="64" alt="Tessera Logo" />
</p>

<h1 align="center">Tessera — Web Frontend &amp; Relayer</h1>

Next.js 16 (App Router) frontend and server-side EIP-3009 gasless relayer for **Tessera** on QDay Aevum (`44005`). See the [root README](../README.md) for full architecture and deployed contract details.

## Local Setup

```bash
npm install
```

Create `.env.local` in this folder:

```env
RELAYER_PRIVATE_KEY=0xYOUR_RELAYER_PRIVATE_KEY
```

Run locally:

```bash
npm run dev
```

Production check:

```bash
npm run build
npm run start
```