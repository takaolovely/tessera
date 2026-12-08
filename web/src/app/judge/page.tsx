"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
    CheckCircle2,
    ExternalLink,
    FlaskConical,
    Loader2,
    Play,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    Terminal,
} from "lucide-react";
import {
    keccak256,
    parseUnits,
    toBytes,
    zeroAddress,
    zeroHash,
    type Address,
    type Hex,
} from "viem";
import {
    extractRevertDetails,
    shortAddr,
    usePayeeGuard,
} from "@/components/PayeeGuardProvider";
import {
    CONTRACTS,
    DEMO_HANDLE,
    DEMO_POISON_ADDRESS,
    DEMO_VALID_ADDRESS,
    EXPLORER_URL,
    PAYEE_GUARD_RAIL_ABI,
    PAYEE_REGISTRY_ABI,
    publicClient,
} from "@/lib/contracts";

type VectorId = "gasless-pay" | "poison-block" | "unregistered" | "replay";
type VectorStatus = "idle" | "running" | "pass" | "fail";

interface TraceLine {
    id: string;
    level: "info" | "success" | "block" | "error";
    text: string;
    txHash?: string;
}

const VECTORS: {
    id: VectorId;
    code: string;
    title: string;
    expected: string;
    description: string;
}[] = [
        {
            id: "gasless-pay",
            code: "VEC-01",
            title: "Live Gasless EIP-3009 Settlement",
            expected: "CONFIRMED ON-CHAIN",
            description:
                "Relayer signs TransferWithAuthorization off-chain and settles 0.01 tUSD8 to @acme-studio on QDay Aevum.",
        },
        {
            id: "poison-block",
            code: "VEC-02",
            title: "Address Poisoning Attack Intercept",
            expected: "REVERT: PayeeAddressMismatch",
            description:
                "Submits lookalike decoy 0xb588...fd36 for @acme-studio; verifies EVM reverts before tokens move.",
        },
        {
            id: "unregistered",
            code: "VEC-03",
            title: "Unregistered Handle Spoof Guard",
            expected: "REVERT: PayeeUnregistered",
            description:
                "Live eth_call against Tessera GuardRail using unknown handle @ghost-vendor-404.",
        },
        {
            id: "replay",
            code: "VEC-04",
            title: "Duplicate Invoice Replay Protection",
            expected: "REVERT: InvoiceAlreadyPaid",
            description:
                "Re-submits an already settled on-chain invoiceRef hash to verify atomic replay protection.",
        },
    ];

export default function JudgeLabPage() {
    const {
        totalPayees,
        totalReceipts,
        receipts,
        refreshChainData,
        pushToast,
    } = usePayeeGuard();

    const [statuses, setStatuses] = useState<Record<VectorId, VectorStatus>>({
        "gasless-pay": "idle",
        "poison-block": "idle",
        unregistered: "idle",
        replay: "idle",
    });
    const [runningAll, setRunningAll] = useState<boolean>(false);
    const [traces, setTraces] = useState<TraceLine[]>([
        {
            id: "init-1",
            level: "info",
            text: "Connected to QDay Aevum RPC (Chain ID 44005). Zero wallet required.",
        },
    ]);

    // Live @acme-studio wallet synced directly from on-chain registry
    const [liveValidAddress, setLiveValidAddress] =
        useState<Address>(DEMO_VALID_ADDRESS);
    const [spoofAddress, setSpoofAddress] = useState<string>(DEMO_VALID_ADDRESS);
    const [mutating, setMutating] = useState<boolean>(false);
    const [mutationVerdict, setMutationVerdict] = useState<{
        status: "idle" | "pass" | "blocked";
        detail: string;
    }>({ status: "idle", detail: "" });

    useEffect(() => {
        publicClient
            .readContract({
                address: CONTRACTS.registry,
                abi: PAYEE_REGISTRY_ABI,
                functionName: "verifyPayee",
                args: [DEMO_HANDLE, zeroAddress],
            })
            .then((res) => {
                if (res[1] > BigInt(0) && res[2] !== zeroAddress) {
                    setLiveValidAddress(res[2]);
                    setSpoofAddress(res[2]);
                }
            })
            .catch(() => { });
    }, []);

    function appendTrace(
        level: TraceLine["level"],
        text: string,
        txHash?: string
    ) {
        setTraces((prev) => [
            ...prev,
            {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                level,
                text,
                txHash,
            },
        ]);
    }

    async function runSingleVector(id: VectorId): Promise<boolean> {
        setStatuses((prev) => ({ ...prev, [id]: "running" }));

        try {
            // VEC-01: Live EIP-3009 Gasless Tx via /api/relay
            if (id === "gasless-pay") {
                appendTrace(
                    "info",
                    `[VEC-01] Signing EIP-712 TransferWithAuthorization (0.01 tUSD8 -> @${DEMO_HANDLE})...`
                );
                const res = await fetch("/api/relay", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ mode: "demo-pay" }),
                });
                const data = await res.json();
                if (!res.ok || !data.ok) {
                    throw new Error(data.error || "Gasless relay failed");
                }
                if (typeof data.recipient === "string") {
                    setLiveValidAddress(data.recipient as Address);
                }
                appendTrace(
                    "success",
                    `[VEC-01 PASS] Settled on QDay Aevum (${data.invoiceLabel}) · status=${data.status}`,
                    data.hash
                );
                await refreshChainData();
                setStatuses((prev) => ({ ...prev, [id]: "pass" }));
                return true;
            }

            // VEC-02: Live Address Poisoning Revert Proof via /api/relay
            if (id === "poison-block") {
                appendTrace(
                    "info",
                    `[VEC-02] Sending lookalike decoy ${shortAddr(
                        DEMO_POISON_ADDRESS
                    )} for @${DEMO_HANDLE}...`
                );
                const res = await fetch("/api/relay", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        mode: "demo-poison",
                        handle: DEMO_HANDLE,
                        poisonedRecipient: DEMO_POISON_ADDRESS,
                    }),
                });
                const data = await res.json();
                if (!res.ok || !data.ok || !data.blocked) {
                    throw new Error(data.error || "Poisoned address was not blocked");
                }
                appendTrace(
                    "block",
                    `[VEC-02 PASS] EVM Reverted with ${data.errorName}(${(
                        data.args || []
                    ).join(", ")})`
                );
                setStatuses((prev) => ({ ...prev, [id]: "pass" }));
                return true;
            }

            // VEC-03: Live eth_call for Unregistered Handle
            if (id === "unregistered") {
                const fakeHandle = "ghost-vendor-404";
                appendTrace(
                    "info",
                    `[VEC-03] Simulating payVerified("@${fakeHandle}", ${shortAddr(
                        liveValidAddress
                    )})...`
                );
                try {
                    await publicClient.simulateContract({
                        account: liveValidAddress,
                        address: CONTRACTS.guardRail,
                        abi: PAYEE_GUARD_RAIL_ABI,
                        functionName: "payVerified",
                        args: [
                            fakeHandle,
                            liveValidAddress,
                            parseUnits("0.01", 6),
                            keccak256(toBytes(`UNREG-${Date.now()}`)),
                        ],
                    });
                    throw new Error("Expected PayeeUnregistered revert");
                } catch (simErr) {
                    const { errorName, message } = extractRevertDetails(simErr);
                    if (errorName === "PayeeUnregistered") {
                        appendTrace("block", `[VEC-03 PASS] EVM Reverted with ${message}`);
                        setStatuses((prev) => ({ ...prev, [id]: "pass" }));
                        return true;
                    }
                    throw simErr;
                }
            }

            // VEC-04: Live Invoice Replay Protection using a settled receipt
            if (id === "replay") {
                const matchingReceipt = receipts.find(
                    (r) =>
                        r.handle.toLowerCase() === DEMO_HANDLE.toLowerCase() &&
                        r.invoiceRef !== zeroHash
                );
                let existingInvoiceRef: Hex | null =
                    matchingReceipt?.invoiceRef ?? null;

                if (!existingInvoiceRef) {
                    appendTrace(
                        "info",
                        `[VEC-04] Seeding initial receipt for @${DEMO_HANDLE} to capture a live invoiceRef...`
                    );
                    const seedRes = await fetch("/api/relay", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ mode: "demo-pay" }),
                    });
                    const seedData = await seedRes.json();
                    if (!seedRes.ok || !seedData.ok) {
                        throw new Error(seedData.error || "Failed to seed receipt");
                    }
                    existingInvoiceRef = keccak256(toBytes(seedData.invoiceLabel));
                    await refreshChainData();
                }

                // Resolve fresh wallet for @acme-studio so CoP passes and invoice lock is tested
                const [, , currentWallet] = await publicClient.readContract({
                    address: CONTRACTS.registry,
                    abi: PAYEE_REGISTRY_ABI,
                    functionName: "verifyPayee",
                    args: [DEMO_HANDLE, zeroAddress],
                });
                const targetRecipient =
                    currentWallet !== zeroAddress ? currentWallet : liveValidAddress;

                appendTrace(
                    "info",
                    `[VEC-04] Replaying settled invoiceRef ${shortAddr(
                        existingInvoiceRef
                    )} against Tessera GuardRail...`
                );

                try {
                    await publicClient.simulateContract({
                        account: targetRecipient,
                        address: CONTRACTS.guardRail,
                        abi: PAYEE_GUARD_RAIL_ABI,
                        functionName: "payVerified",
                        args: [
                            DEMO_HANDLE,
                            targetRecipient,
                            parseUnits("0.01", 6),
                            existingInvoiceRef,
                        ],
                    });
                    throw new Error("Expected InvoiceAlreadyPaid revert");
                } catch (simErr) {
                    const { errorName, message } = extractRevertDetails(simErr);
                    if (errorName === "InvoiceAlreadyPaid") {
                        appendTrace("block", `[VEC-04 PASS] EVM Reverted with ${message}`);
                        setStatuses((prev) => ({ ...prev, [id]: "pass" }));
                        return true;
                    }
                    throw simErr;
                }
            }

            return false;
        } catch (err) {
            const msg = extractRevertDetails(err).message;
            appendTrace("error", `[${id.toUpperCase()} ERROR] ${msg}`);
            setStatuses((prev) => ({ ...prev, [id]: "fail" }));
            return false;
        }
    }

    async function handleRunFullSuite() {
        setRunningAll(true);
        appendTrace("info", "=== Starting Full 4-Vector Live On-Chain Audit ===");
        let passed = 0;
        for (const vec of VECTORS) {
            const ok = await runSingleVector(vec.id);
            if (ok) passed += 1;
        }
        appendTrace(
            passed === VECTORS.length ? "success" : "error",
            `=== Audit Complete: ${passed}/${VECTORS.length} vectors verified live on QDay Aevum ===`
        );
        pushToast({
            type: passed === VECTORS.length ? "success" : "error",
            title: `Audit Complete (${passed}/${VECTORS.length} Passed)`,
            detail: "All assertions executed directly against QDay Aevum RPC.",
        });
        setRunningAll(false);
    }

    // --- CUSTOM 1-BYTE MUTATION LAB ---
    function mutateOneHexByte() {
        const base = (spoofAddress || liveValidAddress).trim().toLowerCase();
        if (!/^0x[0-9a-f]{40}$/.test(base)) {
            setMutationVerdict({
                status: "blocked",
                detail: "Enter a valid 42-character 0x hex address first.",
            });
            return;
        }
        const chars = base.split("");
        const idx = 18;
        chars[idx] = chars[idx] === "f" ? "a" : "f";
        const mutated = chars.join("");
        setSpoofAddress(mutated);
        testCustomAddress(mutated);
    }

    async function testCustomAddress(targetAddr: string) {
        const normalized = targetAddr.trim().toLowerCase();
        if (!/^0x[0-9a-f]{40}$/.test(normalized)) {
            setMutationVerdict({
                status: "blocked",
                detail: "Invalid address format. Must be 0x followed by 40 hex characters.",
            });
            return;
        }

        setMutating(true);
        try {
            await publicClient.simulateContract({
                account: liveValidAddress,
                address: CONTRACTS.guardRail,
                abi: PAYEE_GUARD_RAIL_ABI,
                functionName: "payVerified",
                args: [
                    DEMO_HANDLE,
                    normalized as Address,
                    parseUnits("0.01", 6),
                    keccak256(toBytes(`CUSTOM-${Date.now()}`)),
                ],
            });
            setMutationVerdict({
                status: "pass",
                detail: `Confirmation of Payee PASSED — Address matches @${DEMO_HANDLE}.`,
            });
        } catch (err) {
            const { errorName, message } = extractRevertDetails(err);
            if (errorName === "PayeeAddressMismatch") {
                setMutationVerdict({
                    status: "blocked",
                    detail: `EVM BLOCKED: ${message}`,
                });
            } else if (
                message.toLowerCase().includes("allowance") ||
                message.toLowerCase().includes("balance")
            ) {
                setMutationVerdict({
                    status: "pass",
                    detail: `Confirmation of Payee PASSED — Address matched @${DEMO_HANDLE} on-chain.`,
                });
            } else {
                setMutationVerdict({
                    status: "blocked",
                    detail: `EVM Reverted: ${message}`,
                });
            }
        } finally {
            setMutating(false);
        }
    }

    return (
        <main className="min-h-[calc(100vh-76px)] bg-[#0d0d0f] px-4 py-10 text-[#fafafa] sm:px-8">
            <div className="mx-auto max-w-[1140px] space-y-8">
                {/* Header Strip */}
                <div className="flex flex-wrap items-end justify-between gap-4 rounded-[24px] border border-white/[0.08] bg-[#111113] p-6 sm:p-8">
                    <div className="max-w-[640px]">
                        <div className="inline-flex items-center gap-2 font-mono text-xs text-[#21d2ed]">
                            <FlaskConical className="h-3.5 w-3.5" />
                            <span>ZERO-WALLET VERIFICATION LAB · QDAY AEVUM (44005)</span>
                        </div>
                        <h1 className="mt-2 font-display text-3xl font-normal tracking-[-0.03em] text-white sm:text-4xl">
                            Live On-Chain Security Audit
                        </h1>
                        <p className="mt-2 text-sm leading-relaxed text-[#b0b0b0]">
                            Every test below executes live against deployed Tessera contracts
                            on QDay Aevum using our sponsored relayer—no MetaMask or testnet
                            faucet needed.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <button
                            type="button"
                            onClick={handleRunFullSuite}
                            disabled={runningAll}
                            className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-medium text-[#0d0d0f] transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                            {runningAll ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Running Live Suite...
                                </>
                            ) : (
                                <>
                                    <Play className="h-4 w-4 fill-current" />
                                    Run All 4 Live Vectors
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Main 2-Column Audit Console */}
                <div className="grid gap-6 lg:grid-cols-12">
                    {/* Left: 4 Live Test Vectors */}
                    <div className="space-y-3 lg:col-span-6">
                        {VECTORS.map((vec) => {
                            const st = statuses[vec.id];
                            return (
                                <div
                                    key={vec.id}
                                    className="rounded-2xl border border-white/[0.08] bg-[#111113] p-5 transition-colors hover:border-white/15"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono text-[11px] text-[#21d2ed]">
                                                    {vec.code}
                                                </span>
                                                <span className="rounded bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-[#9ca3af]">
                                                    {vec.expected}
                                                </span>
                                            </div>
                                            <h2 className="mt-1.5 font-display text-base font-normal text-white">
                                                {vec.title}
                                            </h2>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => runSingleVector(vec.id)}
                                            disabled={runningAll || st === "running"}
                                            className="shrink-0 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:border-[#21d2ed]/50 hover:bg-white/[0.08] disabled:opacity-50"
                                        >
                                            {st === "running" ? (
                                                <span className="inline-flex items-center gap-1.5">
                                                    <Loader2 className="h-3 w-3 animate-spin text-[#21d2ed]" />
                                                    Running
                                                </span>
                                            ) : st === "pass" ? (
                                                <span className="inline-flex items-center gap-1 text-emerald-400">
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    Passed
                                                </span>
                                            ) : (
                                                "Run Test"
                                            )}
                                        </button>
                                    </div>

                                    <p className="mt-2 text-xs leading-relaxed text-[#9ca3af]">
                                        {vec.description}
                                    </p>
                                </div>
                            );
                        })}
                    </div>

                    {/* Right: Live EVM Trace Terminal + 1-Byte Mutation Sandbox */}
                    <div className="flex flex-col gap-6 lg:col-span-6">
                        {/* Terminal */}
                        <div className="flex flex-1 flex-col rounded-2xl border border-white/[0.08] bg-[#111113] p-5">
                            <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
                                <div className="flex items-center gap-2 font-mono text-xs text-white">
                                    <Terminal className="h-3.5 w-3.5 text-[#21d2ed]" />
                                    <span>Live EVM Execution Trace</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setTraces([
                                            {
                                                id: `clear-${Date.now()}`,
                                                level: "info",
                                                text: "Trace cleared. Ready for live RPC execution.",
                                            },
                                        ])
                                    }
                                    className="text-xs text-[#71717a] hover:text-white"
                                >
                                    Clear
                                </button>
                            </div>

                            <div className="mt-3 max-h-[270px] flex-1 space-y-2 overflow-y-auto font-mono text-xs">
                                {traces.map((line) => (
                                    <motion.div
                                        key={line.id}
                                        initial={{ opacity: 0, x: -6 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        className={`rounded-lg px-3 py-2 leading-relaxed ${line.level === "success"
                                                ? "bg-emerald-500/10 text-emerald-300"
                                                : line.level === "block"
                                                    ? "bg-[#21d2ed]/10 text-[#21d2ed]"
                                                    : line.level === "error"
                                                        ? "bg-red-500/12 text-red-300"
                                                        : "bg-white/[0.03] text-[#b0b0b0]"
                                            }`}
                                    >
                                        <div className="break-all">{line.text}</div>
                                        {line.txHash && (
                                            <a
                                                href={`${EXPLORER_URL}/tx/${line.txHash}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-white underline"
                                            >
                                                Verify Tx on Blockscout ({shortAddr(line.txHash)})
                                                <ExternalLink className="h-3 w-3" />
                                            </a>
                                        )}
                                    </motion.div>
                                ))}
                            </div>
                        </div>

                        {/* Interactive 1-Byte Mutation Sandbox */}
                        <div className="rounded-2xl border border-white/[0.08] bg-[#111113] p-5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Sparkles className="h-4 w-4 text-[#21d2ed]" />
                                    <h3 className="font-display text-base font-normal text-white">
                                        1-Byte Address Spoof Tester
                                    </h3>
                                </div>
                                <span className="font-mono text-[11px] text-[#71717a]">
                                    Target: @{DEMO_HANDLE}
                                </span>
                            </div>

                            <p className="mt-1.5 text-xs text-[#9ca3af]">
                                Alter even a single hex character in @{DEMO_HANDLE}&apos;s
                                registered address and query QDay Aevum RPC live.
                            </p>

                            <div className="mt-3">
                                <input
                                    value={spoofAddress}
                                    onChange={(e) => setSpoofAddress(e.target.value)}
                                    className="w-full rounded-xl border border-white/10 bg-[#0d0d0f] px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-[#21d2ed]/60"
                                />
                            </div>

                            <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={mutateOneHexByte}
                                    disabled={mutating}
                                    className="rounded-xl border border-red-500/35 bg-red-500/12 px-3.5 py-2 text-xs font-medium text-red-200 hover:bg-red-500/20 disabled:opacity-50"
                                >
                                    Mutate 1 Hex Byte
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSpoofAddress(liveValidAddress);
                                        testCustomAddress(liveValidAddress);
                                    }}
                                    disabled={mutating}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs text-white hover:bg-white/[0.08]"
                                >
                                    <RotateCcw className="h-3 w-3" />
                                    Restore Valid
                                </button>
                                <button
                                    type="button"
                                    onClick={() => testCustomAddress(spoofAddress)}
                                    disabled={mutating}
                                    className="rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-[#0d0d0f] hover:opacity-90"
                                >
                                    {mutating ? "Checking..." : "Verify on RPC"}
                                </button>
                            </div>

                            {mutationVerdict.status !== "idle" && (
                                <div
                                    className={`mt-3 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 font-mono text-xs ${mutationVerdict.status === "blocked"
                                            ? "border-red-500/35 bg-red-500/10 text-red-300"
                                            : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                                        }`}
                                >
                                    {mutationVerdict.status === "blocked" ? (
                                        <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
                                    ) : (
                                        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                                    )}
                                    <span className="break-all">{mutationVerdict.detail}</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Verified Deployments Strip */}
                <div className="grid gap-4 sm:grid-cols-3">
                    <a
                        href={`${EXPLORER_URL}/address/${CONTRACTS.registry}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#111113] p-4 transition-colors hover:border-[#21d2ed]/35"
                    >
                        <div>
                            <div className="text-xs text-[#9ca3af]">PayeeRegistry8004</div>
                            <div className="mt-1 font-mono text-xs text-white">
                                {shortAddr(CONTRACTS.registry)} · {totalPayees.toString()} Payees
                            </div>
                        </div>
                        <ExternalLink className="h-4 w-4 text-[#21d2ed]" />
                    </a>

                    <a
                        href={`${EXPLORER_URL}/address/${CONTRACTS.guardRail}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#111113] p-4 transition-colors hover:border-[#21d2ed]/35"
                    >
                        <div>
                            <div className="text-xs text-[#9ca3af]">PayeeGuardRail</div>
                            <div className="mt-1 font-mono text-xs text-white">
                                {shortAddr(CONTRACTS.guardRail)} · {totalReceipts.toString()}{" "}
                                Receipts
                            </div>
                        </div>
                        <ExternalLink className="h-4 w-4 text-[#21d2ed]" />
                    </a>

                    <a
                        href={`${EXPLORER_URL}/address/${CONTRACTS.tusd8}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#111113] p-4 transition-colors hover:border-[#21d2ed]/35"
                    >
                        <div>
                            <div className="text-xs text-[#9ca3af]">tUSD8 (EIP-3009 v2)</div>
                            <div className="mt-1 font-mono text-xs text-white">
                                {shortAddr(CONTRACTS.tusd8)} · 6 Decimals
                            </div>
                        </div>
                        <ExternalLink className="h-4 w-4 text-[#21d2ed]" />
                    </a>
                </div>
            </div>
        </main>
    );
}