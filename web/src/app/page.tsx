"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Fuel,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { LightBeam } from "@/components/LightBeam";
import { usePayeeGuard } from "@/components/PayeeGuardProvider";
import { TesseraLogo } from "@/components/TesseraLogo";
import { CONTRACTS, EXPLORER_URL } from "@/lib/contracts";

const SPRING_LADDER = (delay: number) => ({
  type: "spring" as const,
  bounce: 0.1,
  duration: 1.2,
  delay,
});

const AUDIENCE_CARDS = [
  {
    tag: "FREELANCERS & STUDIOS",
    title: "Share one handle instead of raw hex strings",
    description:
      "Clients verify your official payout wallet before releasing milestone invoices—eliminating clipboard hijackers and wrong-address anxiety.",
    highlight: "Rotate payout wallets anytime without changing your @handle",
    icon: Users,
  },
  {
    tag: "DAOS & TREASURY OPS",
    title: "Guard contributor & vendor payouts",
    description:
      "Prevent address-poisoning losses from copied transaction history and lock every invoice reference on-chain against accidental double payments.",
    highlight: "Atomic EVM revert + keccak256 invoice replay protection",
    icon: Building2,
  },
  {
    tag: "EVERYDAY STABLECOIN USERS",
    title: "Bank-grade payee checks with zero gas friction",
    description:
      "Confirm you are paying the right person before funds leave your wallet—and send tUSD8 without needing native gas tokens first.",
    highlight: "Powered by EIP-3009 TransferWithAuthorization",
    icon: Sparkles,
  },
];

const USE_CASES = [
  {
    id: "poisoning",
    tag: "01 · LOOKALIKE DEFENSE",
    title: "Block address poisoning before tokens move",
    summary:
      "Attackers copy your first 4 and last 4 hex characters into transaction history. Tessera verifies the full 20-byte payout wallet bound to the payee handle inside the EVM.",
    badge: "REVERTED: PayeeAddressMismatch",
    badgeTone: "crimson" as const,
  },
  {
    id: "gasless",
    tag: "02 · EIP-3009 RELAY",
    title: "Zero-gas stablecoin settlement for payers",
    summary:
      "Payers sign a single off-chain TransferWithAuthorization typed message. Tessera's relayer settles the verified transfer on QDay Aevum—requiring 0 tQDAY in the sender's wallet.",
    badge: "0.0000 tQDAY GAS SPENT",
    badgeTone: "cyan" as const,
  },
  {
    id: "treasury",
    tag: "03 · INVOICE & KEY ROTATION",
    title: "Atomic replay protection & instant wallet rotation",
    summary:
      "Every invoice reference is hashed and locked on-chain against duplicate payments, while businesses can rotate or pause payout wallets anytime without breaking their handle.",
    badge: "ERC-8004 IDENTITY ACTIVE",
    badgeTone: "emerald" as const,
  },
];

const COMPARISON_ROWS = [
  {
    label: "Recipient Verification",
    legacy: "Visual glance at first/last 4 hex chars",
    tessera: "Full 20-byte on-chain handle match",
  },
  {
    label: "Lookalike / Dust Poisoning",
    legacy: "Funds permanently lost on misclick",
    tessera: "Atomic EVM revert before transferFrom",
  },
  {
    label: "Sender Gas Requirement",
    legacy: "Must hold native gas token first",
    tessera: "0 gas via EIP-3009 authorization",
  },
  {
    label: "Duplicate Invoice Guard",
    legacy: "Manual spreadsheet tracking",
    tessera: "On-chain invoiceRef replay lock",
  },
  {
    label: "Key Rotation",
    legacy: "Re-share raw 0x addresses everywhere",
    tessera: "Update wallet behind static handle",
  },
];

export default function LandingPage() {
  const { totalPayees, totalReceipts } = usePayeeGuard();
  const [flowMode, setFlowMode] = useState<"valid" | "poison">("valid");
  const [activeCase, setActiveCase] = useState<string>("poisoning");

  const currentCase =
    USE_CASES.find((item) => item.id === activeCase) ?? USE_CASES[0];

  const isValidFlow = flowMode === "valid";

  return (
    <main className="relative overflow-hidden bg-[#0d0d0f] text-[#fafafa]">
      {/* 01. HERO: WHAT IS TESSERA */}
      <section className="relative flex min-h-[620px] flex-col items-center justify-center border-b border-white/[0.06] px-4 pt-20 pb-28 text-center sm:px-8">
        <LightBeam variant="hero" tone="cyan" />

        <div className="relative z-10 mx-auto max-w-[820px]">
          <motion.a
            href={`${EXPLORER_URL}/address/${CONTRACTS.guardRail}`}
            target="_blank"
            rel="noreferrer"
            initial={{ opacity: 0.001, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_LADDER(0.1)}
            className="group mb-7 inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-white/12 bg-[#111113]/90 py-1.5 pr-4 pl-2 backdrop-blur-md transition-colors hover:border-[#21d2ed]/45 hover:bg-[#111113]"
          >
            <span className="rounded-full bg-[#21d2ed] px-2.5 py-0.5 font-display text-[11px] font-medium tracking-wide text-[#0d0d0f]">
              LIVE
            </span>
            <span className="text-xs text-[#d4d4d8] transition-colors group-hover:text-white">
              On-Chain Confirmation of Payee on QDay Aevum
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#21d2ed] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </motion.a>

          <motion.h1
            initial={{ opacity: 0.001, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_LADDER(0.25)}
            className="font-display text-[40px] leading-[1.05] font-normal tracking-[-0.04em] text-white sm:text-[62px]"
          >
            Verify every recipient.{" "}
            <span className="text-[#8e8e93]">
              Block address poisoning on-chain.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0.001, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_LADDER(0.4)}
            className="mx-auto mt-6 max-w-[620px] text-base leading-relaxed text-[#b0b0b0] sm:text-[18px]"
          >
            Tessera is an on-chain Confirmation of Payee layer for stablecoin
            transfers. Match human-readable{" "}
            <span className="text-white">@handles</span> to verified payout
            wallets and settle gaslessly—stopping wrong-address transfers inside
            the EVM.
          </motion.p>

          <motion.div
            initial={{ opacity: 0.001, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_LADDER(0.55)}
            className="mt-9 flex flex-wrap items-center justify-center gap-3.5"
          >
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-[12px] bg-white px-6 py-3.5 text-sm font-medium text-[#0d0d0f] transition-opacity hover:opacity-90"
            >
              Launch App
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/judge"
              className="inline-flex items-center gap-2 rounded-[12px] border border-white/15 bg-[#111113]/85 px-6 py-3.5 text-sm font-medium text-white backdrop-blur-md transition-colors hover:border-white/30 hover:bg-white/[0.08]"
            >
              <Play className="h-3.5 w-3.5 text-[#21d2ed]" />
              Try Without Wallet
            </Link>
          </motion.div>

          {/* Live On-Chain Telemetry Strip */}
          <motion.div
            initial={{ opacity: 0.001, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_LADDER(0.7)}
            className="mt-12 inline-flex flex-wrap items-center justify-center gap-6 rounded-2xl border border-white/[0.08] bg-[#111113]/75 px-6 py-3 text-xs backdrop-blur-md"
          >
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-[#9ca3af]">Verified Payees:</span>
              <span className="font-mono font-medium text-white">
                {totalPayees.toString()}
              </span>
            </div>
            <span className="hidden h-3.5 w-px bg-white/10 sm:inline-block" />
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#21d2ed]" />
              <span className="text-[#9ca3af]">Guarded Settlements:</span>
              <span className="font-mono font-medium text-white">
                {totalReceipts.toString()}
              </span>
            </div>
            <span className="hidden h-3.5 w-px bg-white/10 sm:inline-block" />
            <div className="flex items-center gap-2">
              <span className="text-[#9ca3af]">Payer Gas Cost:</span>
              <span className="font-mono font-medium text-[#21d2ed]">
                0.00 tQDAY
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 02. SLOW PROTOCOL MARQUEE */}
      <section className="border-b border-white/[0.06] bg-[#0d0d0f] py-5">
        <div
          className="mx-auto max-w-[1200px] overflow-hidden"
          style={{
            maskImage:
              "linear-gradient(90deg, transparent 0%, #000 12%, #000 88%, transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(90deg, transparent 0%, #000 12%, #000 88%, transparent 100%)",
          }}
        >
          <div className="animate-marquee flex w-max items-center gap-12 font-mono text-xs tracking-wider text-[#71717a] uppercase">
            {[0, 1].map((loop) => (
              <div key={loop} className="flex items-center gap-12">
                <span>QDay Aevum · Chain 44005</span>
                <span className="text-[#21d2ed]">◆</span>
                <span>ERC-8004 Payee Registry</span>
                <span className="text-[#21d2ed]">◆</span>
                <span>EIP-3009 Gasless Authorization</span>
                <span className="text-[#21d2ed]">◆</span>
                <span>Atomic EVM Revert Protection</span>
                <span className="text-[#21d2ed]">◆</span>
                <span>keccak256 Invoice Replay Guard</span>
                <span className="text-[#21d2ed]">◆</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 03. INTERACTIVE BRANCHING CIRCUIT PIPELINE (HOW IT WORKS) */}
      <section className="mx-auto max-w-[1200px] px-4 py-24 sm:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <motion.div
            initial={{ opacity: 0.001, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={SPRING_LADDER(0.1)}
            className="max-w-[600px]"
          >
            <p className="font-mono text-xs tracking-[0.14em] text-[#21d2ed] uppercase">
              How Tessera Works
            </p>
            <h2 className="mt-3 font-display text-[34px] leading-[1.08] font-normal tracking-[-0.04em] text-white sm:text-[48px]">
              One verification gate.{" "}
              <span className="text-[#8e8e93]">Two deterministic outcomes.</span>
            </h2>
          </motion.div>

          {/* Interactive Flow Simulation Switch */}
          <div className="inline-flex self-start rounded-full border border-white/10 bg-[#111113] p-1 md:self-auto">
            <button
              type="button"
              onClick={() => setFlowMode("valid")}
              className={`relative rounded-full px-4 py-2 text-xs font-medium transition-colors ${isValidFlow ? "text-white" : "text-[#9ca3af] hover:text-white"
                }`}
            >
              {isValidFlow && (
                <motion.span
                  layoutId="pipeline-mode-pill"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-full border border-emerald-500/35 bg-emerald-500/15"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Valid Match
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFlowMode("poison")}
              className={`relative rounded-full px-4 py-2 text-xs font-medium transition-colors ${!isValidFlow ? "text-white" : "text-[#9ca3af] hover:text-white"
                }`}
            >
              {!isValidFlow && (
                <motion.span
                  layoutId="pipeline-mode-pill"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-full border border-red-500/40 bg-red-500/15"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                Poisoned Spoof
              </span>
            </button>
          </div>
        </div>

        {/* Circuit Schematic Canvas */}
        <motion.div
          initial={{ opacity: 0.001, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={SPRING_LADDER(0.2)}
          className="relative mt-10 overflow-hidden rounded-[28px] border border-white/[0.08] bg-[#111113] p-6 sm:p-10"
        >
          {/* Subtle architectural dot-grid background */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{
              backgroundImage:
                "radial-gradient(rgba(255,255,255,0.14) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
              maskImage:
                "radial-gradient(90% 80% at 50% 50%, #000 40%, transparent 100%)",
              WebkitMaskImage:
                "radial-gradient(90% 80% at 50% 50%, #000 40%, transparent 100%)",
            }}
          />

          {/* Ambient glow tied to selected path */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-500"
            style={{
              background: isValidFlow
                ? "radial-gradient(50% 60% at 55% 45%, rgba(33,210,237,0.11) 0%, transparent 72%)"
                : "radial-gradient(50% 60% at 55% 60%, rgba(239,68,68,0.12) 0%, transparent 72%)",
            }}
          />

          {/* DESKTOP HORIZONTAL BRANCHING CIRCUIT */}
          <div className="relative z-10 grid items-center gap-4 lg:grid-cols-[1.05fr_64px_1.15fr_88px_1.15fr] lg:gap-0">
            {/* NODE 1: PAYER INTENT */}
            <div className="rounded-2xl border border-white/10 bg-[#0d0d0f]/95 p-5 shadow-xl">
              <div className="flex items-center justify-between font-mono text-[10px] tracking-wider text-[#9ca3af] uppercase">
                <span>01 · Payment Input</span>
                <span className="text-[#21d2ed]">EIP-3009</span>
              </div>

              <div className="mt-3 font-display text-base font-normal text-white">
                Send <span className="font-mono text-[#21d2ed]">0.10 tUSD8</span>
              </div>

              <div className="mt-3 space-y-2 rounded-xl border border-white/[0.07] bg-[#111113] p-3 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#71717a]">Handle</span>
                  <span className="text-white">@acme-studio</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#71717a]">Pasted</span>
                  <span
                    className={
                      isValidFlow ? "text-emerald-400" : "text-red-400"
                    }
                  >
                    {isValidFlow ? "0x01d8...7956" : "0xb588...fd36"}
                  </span>
                </div>
              </div>
            </div>

            {/* CONNECTOR 1: NODE 1 -> GATE */}
            <div className="hidden h-24 w-full items-center lg:flex">
              <svg
                viewBox="0 0 64 40"
                className="h-10 w-full overflow-visible"
                fill="none"
              >
                <path
                  d="M 0 20 L 64 20"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="2"
                />
                <motion.path
                  key={`in-${flowMode}`}
                  d="M 0 20 L 64 20"
                  stroke={isValidFlow ? "#21d2ed" : "#f87171"}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray="16 64"
                  initial={{ strokeDashoffset: 80 }}
                  animate={{ strokeDashoffset: 0 }}
                  transition={{
                    duration: 1.35,
                    repeat: Infinity,
                    ease: "linear",
                  }}
                />
                <circle
                  cx="62"
                  cy="20"
                  r="3"
                  fill={isValidFlow ? "#21d2ed" : "#f87171"}
                />
              </svg>
            </div>

            {/* Mobile Vertical Connector 1 */}
            <div className="flex justify-center lg:hidden">
              <div
                className={`h-7 w-0.5 ${isValidFlow
                  ? "bg-gradient-to-b from-[#21d2ed]/20 to-[#21d2ed]"
                  : "bg-gradient-to-b from-red-400/20 to-red-400"
                  }`}
              />
            </div>

            {/* NODE 2: CENTRAL TESSERA GUARDRAIL GATE */}
            <motion.div
              animate={{
                borderColor: isValidFlow
                  ? "rgba(33, 210, 237, 0.45)"
                  : "rgba(239, 68, 68, 0.50)",
              }}
              transition={{ duration: 0.35 }}
              className="relative rounded-2xl border bg-[#0d0d0f] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-[#111113]">
                    <TesseraLogo size={18} />
                  </div>
                  <div>
                    <div className="font-display text-sm font-medium text-white">
                      Tessera GuardRail
                    </div>
                    <div className="font-mono text-[10px] text-[#71717a]">
                      02 · On-Chain EVM Gate
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${isValidFlow
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "bg-red-500/15 text-red-400"
                    }`}
                >
                  {isValidFlow ? "MATCH" : "MISMATCH"}
                </span>
              </div>

              <div className="mt-4 rounded-xl border border-white/[0.07] bg-[#111113] p-3 font-mono text-[11px]">
                <div className="text-[10px] text-[#71717a]">
                  verifyPayee(&quot;acme-studio&quot;, recipient)
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-[#9ca3af]">ERC-8004 Wallet:</span>
                  <span className="text-emerald-400">0x01d8...7956</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-[#9ca3af]">20-Byte Check:</span>
                  <span
                    className={
                      isValidFlow
                        ? "font-medium text-[#21d2ed]"
                        : "font-medium text-red-400"
                    }
                  >
                    {isValidFlow ? "20 / 20 bytes ok" : "1+ bytes altered"}
                  </span>
                </div>
              </div>
            </motion.div>

            {/* CONNECTOR 2: BRANCHING Y-SPLIT SVG (DESKTOP) */}
            <div className="hidden h-[240px] w-full items-center lg:flex">
              <svg
                viewBox="0 0 88 240"
                className="h-full w-full overflow-visible"
                fill="none"
              >
                {/* Static dim top & bottom tracks */}
                <path
                  d="M 0 120 C 44 120, 40 52, 88 52"
                  stroke={
                    isValidFlow
                      ? "rgba(16, 185, 129, 0.30)"
                      : "rgba(255, 255, 255, 0.08)"
                  }
                  strokeWidth="2"
                />
                <path
                  d="M 0 120 C 44 120, 40 188, 88 188"
                  stroke={
                    !isValidFlow
                      ? "rgba(239, 68, 68, 0.35)"
                      : "rgba(255, 255, 255, 0.08)"
                  }
                  strokeWidth="2"
                />

                {/* Active glowing animated pulse on selected branch */}
                {isValidFlow ? (
                  <>
                    <motion.path
                      key="branch-top"
                      d="M 0 120 C 44 120, 40 52, 88 52"
                      stroke="#34d399"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeDasharray="24 140"
                      initial={{ strokeDashoffset: 164 }}
                      animate={{ strokeDashoffset: 0 }}
                      transition={{
                        duration: 1.5,
                        repeat: Infinity,
                        ease: "linear",
                      }}
                    />
                    <circle cx="86" cy="52" r="3.5" fill="#34d399" />
                    <circle cx="86" cy="188" r="2.5" fill="rgba(255,255,255,0.18)" />
                  </>
                ) : (
                  <>
                    <motion.path
                      key="branch-bottom"
                      d="M 0 120 C 44 120, 40 188, 88 188"
                      stroke="#f87171"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeDasharray="24 140"
                      initial={{ strokeDashoffset: 164 }}
                      animate={{ strokeDashoffset: 0 }}
                      transition={{
                        duration: 1.5,
                        repeat: Infinity,
                        ease: "linear",
                      }}
                    />
                    <circle cx="86" cy="188" r="3.5" fill="#f87171" />
                    <circle cx="86" cy="52" r="2.5" fill="rgba(255,255,255,0.18)" />
                  </>
                )}
              </svg>
            </div>

            {/* Mobile Vertical Connector 2 */}
            <div className="flex justify-center lg:hidden">
              <div
                className={`h-7 w-0.5 ${isValidFlow
                  ? "bg-gradient-to-b from-emerald-400/20 to-emerald-400"
                  : "bg-gradient-to-b from-red-400/20 to-red-400"
                  }`}
              />
            </div>

            {/* NODE 3A & 3B: DUAL BRANCH OUTCOMES */}
            <div className="flex flex-col gap-4">
              {/* Top Branch: Settled */}
              <motion.button
                type="button"
                onClick={() => setFlowMode("valid")}
                animate={{
                  opacity: isValidFlow ? 1 : 0.42,
                  scale: isValidFlow ? 1 : 0.985,
                }}
                transition={{ duration: 0.28 }}
                className={`w-full rounded-2xl border p-4 text-left transition-colors ${isValidFlow
                  ? "border-emerald-500/45 bg-emerald-500/[0.08] shadow-[0_0_28px_rgba(16,185,129,0.12)]"
                  : "border-white/[0.08] bg-[#0d0d0f]/80 hover:opacity-75"
                  }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-emerald-400 uppercase">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Path A · Exact Match
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                    0 GAS
                  </span>
                </div>
                <div className="mt-2 font-display text-sm font-medium text-white">
                  Settled Gaslessly via EIP-3009
                </div>
                <div className="mt-1 font-mono text-[11px] text-[#9ca3af]">
                  Relayer executes &amp; mints receipt · 0.00 tQDAY spent
                </div>
              </motion.button>

              {/* Bottom Branch: Blocked */}
              <motion.button
                type="button"
                onClick={() => setFlowMode("poison")}
                animate={{
                  opacity: !isValidFlow ? 1 : 0.42,
                  scale: !isValidFlow ? 1 : 0.985,
                }}
                transition={{ duration: 0.28 }}
                className={`w-full rounded-2xl border p-4 text-left transition-colors ${!isValidFlow
                  ? "border-red-500/45 bg-red-500/[0.08] shadow-[0_0_28px_rgba(239,68,68,0.14)]"
                  : "border-white/[0.08] bg-[#0d0d0f]/80 hover:opacity-75"
                  }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-red-400 uppercase">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Path B · Address Spoof
                  </span>
                  <span className="rounded-full bg-red-500/15 px-2 py-0.5 font-mono text-[10px] text-red-300">
                    REVERT
                  </span>
                </div>
                <div className="mt-2 font-display text-sm font-medium text-white">
                  Blocked Atomically Inside EVM
                </div>
                <div className="mt-1 font-mono text-[11px] text-[#9ca3af]">
                  PayeeAddressMismatch() · 0 tokens leave your wallet
                </div>
              </motion.button>
            </div>
          </div>

          {/* Compact 3-Step Legend Footer */}
          <div className="relative z-10 mt-8 grid gap-4 border-t border-white/[0.07] pt-6 text-xs sm:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#21d2ed]" />
              <div>
                <div className="font-medium text-white">
                  1. Recipients claim @handle once
                </div>
                <p className="mt-0.5 text-[#8e8e93]">
                  Bind your official wallet on-chain; rotate anytime without
                  changing handles.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#21d2ed]" />
              <div>
                <div className="font-medium text-white">
                  2. Payers verify before sending
                </div>
                <p className="mt-0.5 text-[#8e8e93]">
                  No signup required for senders—just paste the 0x address and
                  let Tessera match it.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Fuel className="mt-0.5 h-4 w-4 shrink-0 text-[#21d2ed]" />
              <div>
                <div className="font-medium text-white">
                  3. Settle free or block spoofs
                </div>
                <p className="mt-0.5 text-[#8e8e93]">
                  Valid matches relay with 0 gas; tampered addresses revert
                  before funds move.
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* 04. WHO IT'S FOR */}
      <section className="border-y border-white/[0.06] bg-[#111113]/40 py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-8">
          <motion.div
            initial={{ opacity: 0.001, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={SPRING_LADDER(0.1)}
            className="max-w-[640px]"
          >
            <p className="font-mono text-xs tracking-[0.14em] text-[#21d2ed] uppercase">
              Who Tessera Is For
            </p>
            <h2 className="mt-3 font-display text-[34px] leading-[1.08] font-normal tracking-[-0.04em] text-white sm:text-[46px]">
              Built for anyone moving stablecoins.{" "}
              <span className="text-[#8e8e93]">
                Protected at the contract level.
              </span>
            </h2>
          </motion.div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {AUDIENCE_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.tag}
                  initial={{ opacity: 0.001, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={SPRING_LADDER(0.15 * (idx + 1))}
                  className="flex flex-col justify-between rounded-[20px] border border-white/[0.08] bg-[#111113] p-6"
                >
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono text-[10px] tracking-wider text-[#9ca3af]">
                      <Icon className="h-3 w-3 text-[#21d2ed]" />
                      <span>{card.tag}</span>
                    </div>
                    <h3 className="mt-4 font-display text-[20px] leading-snug font-normal tracking-[-0.02em] text-white">
                      {card.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#b0b0b0]">
                      {card.description}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-white/[0.06] pt-3.5 font-mono text-[11px] text-[#21d2ed]">
                    &rarr; {card.highlight}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 05. SIGNATURE INTERACTIVE ARCHITECTURE SHOWCASE */}
      <section className="mx-auto max-w-[1200px] px-4 py-24 sm:px-8">
        <div className="rounded-[32px] border border-white/[0.08] bg-[#111113] p-6 sm:p-10">
          <div className="max-w-[600px]">
            <p className="font-mono text-xs tracking-[0.14em] text-[#21d2ed] uppercase">
              Under The Hood
            </p>
            <h2 className="mt-3 font-display text-[32px] leading-[1.08] font-normal tracking-[-0.04em] text-white sm:text-[42px]">
              Deterministic EVM enforcement.
            </h2>
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            {/* Left Vertical Accordion Tabs */}
            <div className="space-y-3 lg:col-span-5">
              {USE_CASES.map((item) => {
                const isOpen = item.id === activeCase;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveCase(item.id)}
                    className={`relative w-full rounded-2xl border p-5 text-left transition-colors ${isOpen
                      ? "border-[#21d2ed]/35 bg-white/[0.04]"
                      : "border-white/[0.06] bg-transparent hover:border-white/15"
                      }`}
                  >
                    {isOpen && (
                      <motion.span
                        layoutId="showcase-active-bar"
                        transition={{
                          type: "spring",
                          stiffness: 360,
                          damping: 30,
                        }}
                        className="absolute top-4 bottom-4 left-0 w-1 rounded-r-full bg-[#21d2ed]"
                      />
                    )}
                    <div className="font-mono text-[11px] tracking-wider text-[#21d2ed]">
                      {item.tag}
                    </div>
                    <div className="mt-1.5 font-display text-lg font-normal text-white">
                      {item.title}
                    </div>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.25 }}
                          className="mt-2.5 overflow-hidden text-sm leading-relaxed text-[#b0b0b0]"
                        >
                          {item.summary}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </button>
                );
              })}
            </div>

            {/* Right Live Preview Panel */}
            <div className="relative flex min-h-[320px] flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0d0d0f] p-6 lg:col-span-7">
              <LightBeam
                variant="card"
                tone={currentCase.badgeTone}
                className="opacity-55"
              />

              <div className="relative z-10 flex items-center justify-between border-b border-white/[0.07] pb-4">
                <div className="flex items-center gap-2 font-mono text-xs text-[#9ca3af]">
                  <Lock className="h-3.5 w-3.5 text-[#21d2ed]" />
                  <span>Tessera GuardRail · Aevum</span>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 font-mono text-[11px] ${currentCase.badgeTone === "crimson"
                    ? "border-red-500/35 bg-red-500/15 text-red-300"
                    : currentCase.badgeTone === "emerald"
                      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                      : "border-[#21d2ed]/35 bg-[#21d2ed]/15 text-[#21d2ed]"
                    }`}
                >
                  {currentCase.badge}
                </span>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={currentCase.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22 }}
                  className="relative z-10 my-auto py-6"
                >
                  {currentCase.id === "poisoning" && (
                    <div className="space-y-4 font-mono text-xs">
                      <div className="rounded-xl border border-white/10 bg-[#111113]/90 p-4">
                        <div className="text-[11px] text-[#9ca3af]">
                          REGISTERED (@acme-studio)
                        </div>
                        <div className="mt-1 break-all text-emerald-400">
                          0xB588dE48D25FcFC0784a263517d00ecb2710fd36
                        </div>
                      </div>
                      <div className="rounded-xl border border-red-500/30 bg-[#161012]/95 p-4">
                        <div className="flex items-center gap-1.5 text-[11px] text-red-400">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>POISONED RECIPIENT DETECTED</span>
                        </div>
                        <div className="mt-1 break-all text-white">
                          <span className="rounded bg-amber-500/25 px-0.5 text-amber-200">
                            0xb588
                          </span>
                          <span className="rounded bg-red-500/35 px-0.5 text-red-200">
                            9a12c34de56f78901234567890abcdef
                          </span>
                          <span className="rounded bg-amber-500/25 px-0.5 text-amber-200">
                            fd36
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {currentCase.id === "gasless" && (
                    <div className="space-y-3 font-mono text-xs">
                      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111113]/90 px-4 py-3">
                        <span className="text-[#9ca3af]">
                          1. EIP-712 Signature
                        </span>
                        <span className="text-emerald-400">
                          Signed Off-Chain
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111113]/90 px-4 py-3">
                        <span className="text-[#9ca3af]">
                          2. Relayer Execution
                        </span>
                        <span className="text-[#21d2ed]">
                          payVerifiedGasless()
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111113]/90 px-4 py-3">
                        <span className="text-[#9ca3af]">
                          3. Sender Gas Paid
                        </span>
                        <span className="text-white">0.0000 tQDAY</span>
                      </div>
                    </div>
                  )}

                  {currentCase.id === "treasury" && (
                    <div className="space-y-3 font-mono text-xs">
                      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111113]/90 px-4 py-3">
                        <span className="text-[#9ca3af]">Invoice Lock</span>
                        <span className="text-white">
                          keccak256(&quot;INV-2026-001&quot;)
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111113]/90 px-4 py-3">
                        <span className="text-[#9ca3af]">Replay Attempt</span>
                        <span className="text-red-400">
                          InvoiceAlreadyPaid()
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111113]/90 px-4 py-3">
                        <span className="text-[#9ca3af]">Wallet Rotation</span>
                        <span className="text-emerald-400">
                          updatePayoutWallet()
                        </span>
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              <div className="relative z-10 flex items-center justify-between border-t border-white/[0.07] pt-3 text-xs text-[#9ca3af]">
                <span>Live on QDay Aevum (Chain 44005)</span>
                <Link
                  href="/judge"
                  className="inline-flex items-center gap-1 font-medium text-[#21d2ed] hover:underline"
                >
                  Test live in Judge Lab
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 06. CLEAN COMPARISON TABLE */}
      <section className="mx-auto max-w-[1200px] px-4 pb-24 sm:px-8">
        <div className="max-w-[620px]">
          <p className="font-mono text-xs tracking-[0.14em] text-[#21d2ed] uppercase">
            Why Confirmation of Payee
          </p>
          <h2 className="mt-3 font-display text-[32px] leading-[1.08] font-normal tracking-[-0.04em] text-white sm:text-[44px]">
            Raw hex addresses fail humans.{" "}
            <span className="text-[#8e8e93]">Tessera verifies intent.</span>
          </h2>
        </div>

        <div className="mt-10 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111113]">
          <div className="grid grid-cols-12 border-b border-white/[0.08] bg-white/[0.02] px-5 py-4 text-xs font-medium text-[#9ca3af]">
            <div className="col-span-4">Security Dimension</div>
            <div className="col-span-4">Standard ERC-20 Transfer</div>
            <div className="col-span-4 text-[#21d2ed]">Tessera GuardRail</div>
          </div>
          {COMPARISON_ROWS.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-12 items-center border-b border-white/[0.06] px-5 py-4 text-xs last:border-b-0 sm:text-sm"
            >
              <div className="col-span-4 font-medium text-white">
                {row.label}
              </div>
              <div className="col-span-4 flex items-center gap-2 text-[#8e8e93]">
                <X className="h-4 w-4 shrink-0 text-white/30" />
                <span>{row.legacy}</span>
              </div>
              <div className="col-span-4 flex items-center gap-2 text-white">
                <Check className="h-4 w-4 shrink-0 text-[#21d2ed]" />
                <span>{row.tessera}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 07. FINAL SPLIT CTA */}
      <section className="mx-auto max-w-[1200px] px-4 pb-24 sm:px-8">
        <div className="relative overflow-hidden rounded-[32px] border border-white/[0.08] bg-[#111113] p-8 sm:p-12">
          <LightBeam variant="cta" tone="cyan" className="opacity-70" />
          <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-[560px]">
              <div className="inline-flex items-center gap-2 font-mono text-xs text-[#21d2ed]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>READY ON QDAY AEVUM TESTNET</span>
              </div>
              <h2 className="mt-3 font-display text-[32px] leading-[1.08] font-normal tracking-[-0.04em] text-white sm:text-[42px]">
                Send with cryptographic proof.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#b0b0b0] sm:text-base">
                Open the App to claim your handle and send gasless tUSD8, or
                jump straight into Judge Lab to verify live EVM blocks with zero
                setup.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-[12px] bg-white px-6 py-3.5 text-sm font-medium text-[#0d0d0f] transition-opacity hover:opacity-90"
              >
                Open App
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/judge"
                className="inline-flex items-center gap-2 rounded-[12px] border border-white/15 bg-[#0d0d0f]/80 px-6 py-3.5 text-sm font-medium text-white backdrop-blur-md hover:border-white/30"
              >
                Open Judge Lab
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 08. FOOTER */}
      <footer className="border-t border-white/[0.06] py-8">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-4 px-4 text-xs text-[#71717a] sm:flex-row sm:px-8">
          <div className="flex items-center gap-2.5">
            <TesseraLogo size={18} />
            <span className="text-white/80">Tessera</span>
            <span>· On-Chain Confirmation of Payee</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <a
              href={`${EXPLORER_URL}/address/${CONTRACTS.registry}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#21d2ed]"
            >
              Registry ↗
            </a>
            <a
              href={`${EXPLORER_URL}/address/${CONTRACTS.guardRail}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#21d2ed]"
            >
              GuardRail ↗
            </a>
            <a
              href={`${EXPLORER_URL}/address/${CONTRACTS.tusd8}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#21d2ed]"
            >
              tUSD8 ↗
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}