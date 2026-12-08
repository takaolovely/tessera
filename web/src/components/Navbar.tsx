"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { AlertCircle, Copy, LogOut, Wallet } from "lucide-react";
import { shortAddr, usePayeeGuard } from "./PayeeGuardProvider";
import { TesseraLogo } from "./TesseraLogo";

const NAV_LINKS = [
    { href: "/", label: "Overview" },
    { href: "/app", label: "App" },
    { href: "/judge", label: "Judge Lab" },
];

export function Navbar() {
    const pathname = usePathname();
    const {
        account,
        chainId,
        tusd8Bal,
        isConnecting,
        connectWallet,
        disconnectWallet,
        switchNetwork,
        pushToast,
    } = usePayeeGuard();

    const wrongChain = account !== null && chainId !== 44005;

    return (
        <header className="sticky top-0 z-40 h-[76px] w-full border-b border-white/[0.06] bg-[#0d0d0f]/75 backdrop-blur-xl">
            <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between px-4 sm:px-8">
                {/* Brand */}
                <Link href="/" className="group flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/10 bg-[#111113] transition-transform duration-200 group-hover:scale-105">
                        <TesseraLogo size={24} />
                    </div>
                    <span className="font-display text-[18px] font-medium tracking-[-0.02em] text-white">
                        Tessera
                    </span>
                    <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#b0b0b0] md:inline-flex">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#21d2ed] shadow-[0_0_8px_#21d2ed]" />
                        Aevum 44005
                    </span>
                </Link>

                {/* Center 3-Route Switcher */}
                <nav className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111113]/90 p-1">
                    {NAV_LINKS.map((item) => {
                        const active =
                            item.href === "/"
                                ? pathname === "/"
                                : pathname.startsWith(item.href);

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`relative rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:px-4 sm:text-[13px] ${active ? "text-white" : "text-[#9ca3af] hover:text-white"
                                    }`}
                            >
                                {active && (
                                    <motion.span
                                        layoutId="nav-active-pill"
                                        transition={{ type: "spring", stiffness: 380, damping: 32 }}
                                        className="absolute inset-0 rounded-full border border-white/10 bg-white/[0.09]"
                                    />
                                )}
                                <span className="relative z-10">{item.label}</span>
                            </Link>
                        );
                    })}
                </nav>

                {/* Right Action: Wallet + Copy + Disconnect */}
                <div className="flex items-center gap-2">
                    {account ? (
                        <>
                            {wrongChain && (
                                <button
                                    type="button"
                                    onClick={switchNetwork}
                                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/25"
                                >
                                    <AlertCircle className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">Switch Aevum</span>
                                </button>
                            )}
                            <div className="flex items-center gap-2 rounded-[10px] border border-white/10 bg-[#111113] px-3 py-1.5">
                                <span className="hidden font-mono text-xs text-[#21d2ed] sm:inline">
                                    {tusd8Bal} tUSD8
                                </span>
                                <span className="hidden h-3.5 w-px bg-white/10 sm:inline-block" />
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard.writeText(account);
                                        pushToast({ type: "info", title: "Wallet address copied" });
                                    }}
                                    title="Copy address"
                                    className="inline-flex items-center gap-1.5 font-mono text-xs text-white transition-colors hover:text-[#21d2ed]"
                                >
                                    <span>{shortAddr(account)}</span>
                                    <Copy className="h-3 w-3 opacity-60" />
                                </button>
                                <span className="h-3.5 w-px bg-white/10" />
                                <button
                                    type="button"
                                    onClick={disconnectWallet}
                                    title="Disconnect wallet"
                                    aria-label="Disconnect wallet"
                                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-[#9ca3af] transition-colors hover:bg-red-500/15 hover:text-red-400"
                                >
                                    <LogOut className="h-3.5 w-3.5" />
                                    <span className="hidden lg:inline">Disconnect</span>
                                </button>
                            </div>
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={connectWallet}
                            disabled={isConnecting}
                            className="inline-flex items-center gap-2 rounded-[10px] border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:border-white/30 hover:bg-white/[0.09] disabled:opacity-50 sm:text-[13px]"
                        >
                            <Wallet className="h-3.5 w-3.5 text-[#21d2ed]" />
                            {isConnecting ? "Connecting..." : "Connect Wallet"}
                        </button>
                    )}
                </div>
            </div>
        </header>
    );
}