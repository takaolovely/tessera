"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
    AlertTriangle,
    ArrowUpRight,
    BookOpen,
    Check,
    CheckCircle2,
    ChevronDown,
    ExternalLink,
    Fuel,
    History,
    KeyRound,
    Loader2,
    RefreshCw,
    Send,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    UserCheck,
    UserPlus,
    Wallet,
    X,
} from "lucide-react";
import {
    decodeEventLog,
    formatUnits,
    isAddress,
    keccak256,
    parseAbi,
    parseSignature,
    parseUnits,
    toBytes,
    toHex,
    zeroAddress,
    zeroHash,
    type Address,
    type Hex,
} from "viem";
import {
    extractRevertDetails,
    parseMetadataName,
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
    TUSD8_ABI,
    TUSD8_EIP712_DOMAIN,
    TUSD8_EIP712_TYPES,
} from "@/lib/contracts";

type AppTab = "send" | "handles" | "activity";

interface VerificationResult {
    isMatch: boolean;
    payeeId: bigint;
    registeredWallet: Address;
    isActive: boolean;
    metadataURI: string;
    parsedName?: string;
}

interface DiscoveredHandle {
    payeeId: bigint;
    handle: string;
    wallet: Address;
    isActive: boolean;
    name?: string;
}

const KNOWN_HANDLES_KEY = "tessera_known_handles";

const ERC721_DISCOVERY_ABI = parseAbi([
    "function ownerOf(uint256 tokenId) view returns (address)",
    "function tokenURI(uint256 tokenId) view returns (string)",
]);

const REGISTERED_EVENT_ABIS = [
    parseAbi([
        "event PayeeRegistered(uint256 indexed payeeId, string handle, address indexed payoutWallet, string metadataURI)",
    ]),
    parseAbi([
        "event PayeeRegistered(uint256 indexed payeeId, address indexed owner, string handle, address indexed payoutWallet, string metadataURI)",
    ]),
    parseAbi([
        "event PayeeRegistered(uint256 indexed payeeId, address indexed owner, address indexed payoutWallet, string handle, string metadataURI)",
    ]),
    parseAbi([
        "event PayeeRegistered(uint256 indexed payeeId, address indexed owner, string handle, address payoutWallet, string metadataURI)",
    ]),
    parseAbi([
        "event PayeeRegistered(uint256 indexed payeeId, string handle, address payoutWallet, string metadataURI)",
    ]),
];

const TABS: { id: AppTab; label: string; icon: typeof Send }[] = [
    { id: "send", label: "Send", icon: Send },
    { id: "handles", label: "My Handles", icon: KeyRound },
    { id: "activity", label: "Activity", icon: History },
];

function formatTokenAmount(amount: bigint): string {
    const num = Number(formatUnits(amount, 6));
    if (num > 0 && num < 0.01) return num.toFixed(4);
    return num.toFixed(2);
}

function readCachedHandles(): string[] {
    try {
        const raw = localStorage.getItem(KNOWN_HANDLES_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed)
            ? parsed.filter((v): v is string => typeof v === "string" && v.length >= 3)
            : [];
    } catch {
        return [];
    }
}

function cacheKnownHandle(h: string) {
    const clean = h.trim().toLowerCase();
    if (clean.length < 3) return;
    try {
        const existing = new Set(readCachedHandles().map((x) => x.toLowerCase()));
        existing.add(clean);
        localStorage.setItem(KNOWN_HANDLES_KEY, JSON.stringify(Array.from(existing)));
    } catch { }
}

function extractHandleFromLog(log: {
    data: Hex;
    topics: readonly Hex[];
}): string | null {
    if (!log.topics.length) return null;
    for (const abi of REGISTERED_EVENT_ABIS) {
        try {
            const decoded = decodeEventLog({
                abi,
                data: log.data,
                topics: log.topics as [Hex, ...Hex[]],
                strict: false,
            });
            const args = decoded.args as unknown as
                | Record<string, unknown>
                | undefined;
            if (args && typeof args.handle === "string" && args.handle.trim()) {
                return args.handle.trim();
            }
        } catch { }
    }
    return null;
}

export default function AppConsolePage() {
    const {
        account,
        tusd8Bal,
        totalPayees,
        receipts,
        loadingChainData,
        connectWallet,
        getReadyWalletClient,
        refreshChainData,
        refreshBalances,
        pushToast,
        updateToast,
    } = usePayeeGuard();

    const [activeTab, setActiveTab] = useState<AppTab>("send");
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [showGuide, setShowGuide] = useState<boolean>(true);

    // --- OWNED & PAYOUT-LINKED HANDLES FOR CONNECTED WALLET ---
    const [ownedHandles, setOwnedHandles] = useState<DiscoveredHandle[]>([]);
    const [payoutHandles, setPayoutHandles] = useState<DiscoveredHandle[]>([]);
    const [loadingOwned, setLoadingOwned] = useState<boolean>(false);

    // --- TAB 1: SEND STATE ---
    const [handle, setHandle] = useState<string>(DEMO_HANDLE);
    const [recipient, setRecipient] = useState<string>(DEMO_VALID_ADDRESS);
    const [amountStr, setAmountStr] = useState<string>("0.10");
    const [invoiceStr, setInvoiceStr] = useState<string>("INV-2026-001");
    const [gaslessMode, setGaslessMode] = useState<boolean>(true);
    const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
    const [verification, setVerification] = useState<VerificationResult | null>(
        null
    );
    const [verifyError, setVerifyError] = useState<string | null>(null);
    const [isVerifying, setIsVerifying] = useState<boolean>(false);

    // --- TAB 2: REGISTER & MANAGE HANDLES ---
    const [regHandle, setRegHandle] = useState<string>("");
    const [regDisplayName, setRegDisplayName] = useState<string>("");
    const [regWallet, setRegWallet] = useState<string>("");
    const [handleStatus, setHandleStatus] = useState<
        "idle" | "checking" | "available" | "taken" | "invalid"
    >("idle");
    const [takenByPayeeId, setTakenByPayeeId] = useState<bigint>(BigInt(0));

    const [manageHandle, setManageHandle] = useState<string>(DEMO_HANDLE);
    const [managedInfo, setManagedInfo] = useState<{
        payeeId: bigint;
        wallet: Address;
        isActive: boolean;
        name?: string;
    } | null>(null);
    const [checkingManaged, setCheckingManaged] = useState<boolean>(false);
    const [newPayoutWallet, setNewPayoutWallet] = useState<string>("");

    // --- TAB 3: RESOLVED DISPLAY NAMES FOR ACTIVITY ---
    const [handleNames, setHandleNames] = useState<Record<string, string>>({});

    const receiptHandlesKey = useMemo(
        () => Array.from(new Set(receipts.map((r) => r.handle))).join(","),
        [receipts]
    );

    // Sync live @acme-studio wallet & fresh invoice ID on mount
    useEffect(() => {
        setInvoiceStr(`INV-${Date.now().toString().slice(-6)}`);
        try {
            if (localStorage.getItem("tessera_guide_dismissed") === "1") {
                setShowGuide(false);
            }
        } catch { }

        publicClient
            .readContract({
                address: CONTRACTS.registry,
                abi: PAYEE_REGISTRY_ABI,
                functionName: "verifyPayee",
                args: [DEMO_HANDLE, zeroAddress],
            })
            .then((res) => {
                if (res[1] > BigInt(0) && res[2] !== zeroAddress) {
                    setRecipient(res[2]);
                }
            })
            .catch(() => { });
    }, []);

    // Keep Claim Handle Payout Wallet synced with the currently connected account
    useEffect(() => {
        setRegWallet(account ?? "");
    }, [account]);

    // Multi-source discovery of all handles owned by (or paying out to) connected wallet
    const refreshOwnedHandles = useCallback(async () => {
        if (!account) {
            setOwnedHandles([]);
            setPayoutHandles([]);
            return;
        }

        setLoadingOwned(true);
        try {
            const candidates = new Set<string>([
                DEMO_HANDLE,
                ...readCachedHandles(),
                ...(receiptHandlesKey ? receiptHandlesKey.split(",") : []),
            ]);

            // 1. Query on-chain PayeeRegistered logs directly from QDay Aevum RPC
            let logs: { data: Hex; topics: readonly Hex[] }[] = [];
            try {
                logs = await publicClient.getLogs({
                    address: CONTRACTS.registry,
                    fromBlock: BigInt(0),
                    toBlock: "latest",
                });
            } catch {
                try {
                    const latest = await publicClient.getBlockNumber();
                    const fromBlock =
                        latest > BigInt(200000) ? latest - BigInt(200000) : BigInt(0);
                    logs = await publicClient.getLogs({
                        address: CONTRACTS.registry,
                        fromBlock,
                        toBlock: latest,
                    });
                } catch { }
            }

            for (const log of logs) {
                const parsed = extractHandleFromLog(log);
                if (parsed) candidates.add(parsed);
            }

            // 2. Secondary fallback: Blockscout v2 decoded logs API (handles wide block ranges)
            try {
                const res = await fetch(
                    `${EXPLORER_URL}/api/v2/addresses/${CONTRACTS.registry}/logs`
                );
                if (res.ok) {
                    const json = (await res.json()) as {
                        items?: Array<{
                            decoded?: {
                                parameters?: Array<{ name?: string; value?: unknown }>;
                            };
                        }>;
                    };
                    for (const item of json.items ?? []) {
                        for (const param of item.decoded?.parameters ?? []) {
                            if (
                                param.name === "handle" &&
                                typeof param.value === "string" &&
                                param.value.trim()
                            ) {
                                candidates.add(param.value.trim());
                            }
                        }
                    }
                }
            } catch { }

            // 3. Scan ERC-721 ownerOf + tokenURI fallback for all minted payee IDs
            const count =
                totalPayees > BigInt(0)
                    ? totalPayees
                    : await publicClient.readContract({
                        address: CONTRACTS.registry,
                        abi: PAYEE_REGISTRY_ABI,
                        functionName: "totalPayees",
                    });

            const maxScan = Math.min(Number(count), 50);
            const ownerById = new Map<string, Address>();

            if (maxScan > 0) {
                const ids = Array.from({ length: maxScan }, (_, i) => BigInt(i + 1));
                await Promise.all(
                    ids.map(async (id) => {
                        try {
                            const owner = await publicClient.readContract({
                                address: CONTRACTS.registry,
                                abi: ERC721_DISCOVERY_ABI,
                                functionName: "ownerOf",
                                args: [id],
                            });
                            ownerById.set(id.toString(), owner);

                            const uri = await publicClient.readContract({
                                address: CONTRACTS.registry,
                                abi: ERC721_DISCOVERY_ABI,
                                functionName: "tokenURI",
                                args: [id],
                            });
                            const metaName = parseMetadataName(uri);
                            if (metaName) {
                                candidates.add(metaName.trim());
                                const slug = metaName
                                    .trim()
                                    .toLowerCase()
                                    .replace(/\s+/g, "-");
                                if (slug.length >= 3) candidates.add(slug);
                            }
                        } catch { }
                    })
                );
            }

            // 4. Verify every unique candidate live against PayeeRegistry8004
            const uniqueCandidates = Array.from(
                new Set(
                    Array.from(candidates)
                        .map((h) => h.trim())
                        .filter((h) => h.length >= 3)
                )
            );

            const verifiedMap = new Map<string, DiscoveredHandle>();
            await Promise.all(
                uniqueCandidates.map(async (h) => {
                    try {
                        const info = await publicClient.readContract({
                            address: CONTRACTS.registry,
                            abi: PAYEE_REGISTRY_ABI,
                            functionName: "verifyPayee",
                            args: [h, zeroAddress],
                        });
                        const payeeId = info[1];
                        if (payeeId > BigInt(0)) {
                            cacheKnownHandle(h);
                            verifiedMap.set(payeeId.toString(), {
                                payeeId,
                                handle: h,
                                wallet: info[2],
                                isActive: info[3],
                                name: parseMetadataName(info[4]),
                            });
                        }
                    } catch { }
                })
            );

            const owned: DiscoveredHandle[] = [];
            const payoutOnly: DiscoveredHandle[] = [];
            const lowerAccount = account.toLowerCase();

            for (const item of verifiedMap.values()) {
                const owner = ownerById.get(item.payeeId.toString());
                if (owner && owner.toLowerCase() === lowerAccount) {
                    owned.push(item);
                } else if (item.wallet.toLowerCase() === lowerAccount) {
                    payoutOnly.push(item);
                }
            }

            owned.sort((a, b) => (b.payeeId > a.payeeId ? 1 : -1));
            payoutOnly.sort((a, b) => (b.payeeId > a.payeeId ? 1 : -1));

            setOwnedHandles(owned);
            setPayoutHandles(payoutOnly);
        } catch (err) {
            console.error("Failed to fetch owned handles:", err);
        } finally {
            setLoadingOwned(false);
        }
    }, [account, totalPayees, receiptHandlesKey]);

    useEffect(() => {
        refreshOwnedHandles();
    }, [refreshOwnedHandles]);

    // Resolve display names for handles shown in Activity ledger
    useEffect(() => {
        if (receipts.length === 0) return;
        const uniqueHandles = Array.from(new Set(receipts.map((r) => r.handle)));
        let cancelled = false;

        Promise.all(
            uniqueHandles.map(async (h) => {
                try {
                    const res = await publicClient.readContract({
                        address: CONTRACTS.registry,
                        abi: PAYEE_REGISTRY_ABI,
                        functionName: "verifyPayee",
                        args: [h, zeroAddress],
                    });
                    const name = parseMetadataName(res[4]);
                    return [h, name ?? ""] as const;
                } catch {
                    return [h, ""] as const;
                }
            })
        ).then((pairs) => {
            if (cancelled) return;
            const next: Record<string, string> = {};
            for (const [h, name] of pairs) {
                if (name) next[h] = name;
            }
            setHandleNames((prev) => ({ ...prev, ...next }));
        });

        return () => {
            cancelled = true;
        };
    }, [receipts]);

    function dismissGuide() {
        setShowGuide(false);
        try {
            localStorage.setItem("tessera_guide_dismissed", "1");
        } catch { }
    }

    // Live CoP verification for Send tab
    const runVerification = useCallback(
        async (targetHandle: string, targetRecipient: string) => {
            const cleanHandle = targetHandle.trim();
            if (cleanHandle.length < 3) {
                setVerification(null);
                setVerifyError("Enter a handle (at least 3 characters).");
                return;
            }
            if (!isAddress(targetRecipient)) {
                setVerification(null);
                setVerifyError("Paste a valid 0x wallet address to verify.");
                return;
            }

            setIsVerifying(true);
            setVerifyError(null);
            try {
                const res = await publicClient.readContract({
                    address: CONTRACTS.registry,
                    abi: PAYEE_REGISTRY_ABI,
                    functionName: "verifyPayee",
                    args: [cleanHandle, targetRecipient as Address],
                });

                if (res[1] > BigInt(0)) cacheKnownHandle(cleanHandle);

                setVerification({
                    isMatch: res[0],
                    payeeId: res[1],
                    registeredWallet: res[2],
                    isActive: res[3],
                    metadataURI: res[4],
                    parsedName: parseMetadataName(res[4]),
                });
            } catch (err) {
                setVerification(null);
                setVerifyError(extractRevertDetails(err).message);
            } finally {
                setIsVerifying(false);
            }
        },
        []
    );

    useEffect(() => {
        const timer = setTimeout(() => {
            runVerification(handle, recipient);
        }, 240);
        return () => clearTimeout(timer);
    }, [handle, recipient, runVerification]);

    // Live availability check for Register Handle
    useEffect(() => {
        const clean = regHandle.trim();
        if (!clean) {
            setHandleStatus("idle");
            return;
        }
        if (clean.length < 3 || !/^[a-zA-Z0-9._-]+$/.test(clean)) {
            setHandleStatus("invalid");
            return;
        }

        setHandleStatus("checking");
        const timer = setTimeout(async () => {
            try {
                const res = await publicClient.readContract({
                    address: CONTRACTS.registry,
                    abi: PAYEE_REGISTRY_ABI,
                    functionName: "verifyPayee",
                    args: [clean, zeroAddress],
                });
                if (res[1] === BigInt(0)) {
                    setHandleStatus("available");
                    setTakenByPayeeId(BigInt(0));
                } else {
                    cacheKnownHandle(clean);
                    setHandleStatus("taken");
                    setTakenByPayeeId(res[1]);
                }
            } catch {
                setHandleStatus("invalid");
            }
        }, 260);

        return () => clearTimeout(timer);
    }, [regHandle]);

    // Live lookup for Manage Handle tab
    const refreshManagedHandle = useCallback(async (target: string) => {
        const clean = target.trim();
        if (clean.length < 3) {
            setManagedInfo(null);
            setCheckingManaged(false);
            return;
        }
        setCheckingManaged(true);
        try {
            const res = await publicClient.readContract({
                address: CONTRACTS.registry,
                abi: PAYEE_REGISTRY_ABI,
                functionName: "verifyPayee",
                args: [clean, zeroAddress],
            });
            if (res[1] > BigInt(0)) {
                cacheKnownHandle(clean);
                setManagedInfo({
                    payeeId: res[1],
                    wallet: res[2],
                    isActive: res[3],
                    name: parseMetadataName(res[4]),
                });
            } else {
                setManagedInfo(null);
            }
        } catch {
            setManagedInfo(null);
        } finally {
            setCheckingManaged(false);
        }
    }, []);

    useEffect(() => {
        const t = setTimeout(() => refreshManagedHandle(manageHandle), 240);
        return () => clearTimeout(t);
    }, [manageHandle, refreshManagedHandle]);

    const isPoisonedMismatch =
        verification !== null &&
        verification.payeeId > BigInt(0) &&
        verification.isActive &&
        !verification.isMatch;

    const isVerifiedReady =
        verification !== null &&
        verification.payeeId > BigInt(0) &&
        verification.isActive &&
        verification.isMatch;

    const primaryHandle = ownedHandles[0] ?? payoutHandles[0] ?? null;
    const totalAssociatedHandles = ownedHandles.length + payoutHandles.length;

    // --- EXECUTE TRANSFER ---
    async function handleSendTransfer(e: React.FormEvent) {
        e.preventDefault();
        if (!account) {
            await connectWallet();
            return;
        }
        if (!isAddress(recipient)) {
            pushToast({
                type: "error",
                title: "Invalid recipient address",
                detail: "Please paste a valid 0x address.",
            });
            return;
        }

        const parsedAmt = Number(amountStr);
        if (!amountStr || Number.isNaN(parsedAmt) || parsedAmt <= 0) {
            pushToast({
                type: "error",
                title: "Invalid amount",
                detail: "Enter an amount greater than 0 tUSD8.",
            });
            return;
        }

        const amount = parseUnits(amountStr, 6);
        const invoiceRef = invoiceStr.trim()
            ? keccak256(toBytes(invoiceStr.trim()))
            : zeroHash;

        if (gaslessMode) {
            setBusyAction("send");
            const toastId = pushToast({
                type: "loading",
                title: "Sign authorization in wallet...",
                detail: "Free gasless transfer (0 tQDAY spent).",
            });

            try {
                const now = Math.floor(Date.now() / 1000);
                const validAfter = BigInt(now - 300);
                const validBefore = BigInt(now + 3600);
                const nonceBytes = new Uint8Array(32);
                crypto.getRandomValues(nonceBytes);
                const nonce = toHex(nonceBytes);

                const walletClient = await getReadyWalletClient();
                const signature = await walletClient.signTypedData({
                    account,
                    domain: TUSD8_EIP712_DOMAIN,
                    types: TUSD8_EIP712_TYPES,
                    primaryType: "TransferWithAuthorization",
                    message: {
                        from: account,
                        to: CONTRACTS.guardRail,
                        value: amount,
                        validAfter,
                        validBefore,
                        nonce,
                    },
                });

                const sig = parseSignature(signature);
                const v = sig.v !== undefined ? Number(sig.v) : sig.yParity + 27;

                updateToast(toastId, {
                    type: "loading",
                    title: "Verifying & settling on QDay Aevum...",
                    detail: "Tessera is verifying the recipient on-chain.",
                });

                const res = await fetch("/api/relay", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        mode: "relay",
                        handle: handle.trim(),
                        payer: account,
                        recipient,
                        amount: amount.toString(),
                        invoiceRef,
                        validAfter: validAfter.toString(),
                        validBefore: validBefore.toString(),
                        nonce,
                        v,
                        r: sig.r,
                        s: sig.s,
                    }),
                });

                const data = await res.json();
                if (!res.ok || !data.ok) {
                    throw new Error(
                        data.errorName
                            ? `${data.errorName}(${(data.args || []).join(", ")})`
                            : data.error || "Transfer failed"
                    );
                }

                updateToast(toastId, {
                    type: "success",
                    title: `Sent ${amountStr} tUSD8 to @${handle.trim()}`,
                    detail: "Verified & settled gaslessly by Tessera.",
                    txHash: data.hash,
                });
                setInvoiceStr(`INV-${Date.now().toString().slice(-6)}`);
                await Promise.all([refreshChainData(), refreshBalances(account)]);
            } catch (err) {
                updateToast(toastId, {
                    type: "error",
                    title: "Transfer blocked by Tessera",
                    detail: extractRevertDetails(err).message,
                });
            } finally {
                setBusyAction(null);
            }
        } else {
            setBusyAction("send");
            const toastId = pushToast({
                type: "loading",
                title: "Preparing standard transfer...",
            });

            try {
                const walletClient = await getReadyWalletClient();
                const currentAllowance = await publicClient.readContract({
                    address: CONTRACTS.tusd8,
                    abi: TUSD8_ABI,
                    functionName: "allowance",
                    args: [account, CONTRACTS.guardRail],
                });

                if (currentAllowance < amount) {
                    updateToast(toastId, {
                        type: "loading",
                        title: "Step 1/2: Approve tUSD8 in wallet...",
                    });
                    const approveHash = await walletClient.writeContract({
                        account,
                        chain: walletClient.chain,
                        address: CONTRACTS.tusd8,
                        abi: TUSD8_ABI,
                        functionName: "approve",
                        args: [CONTRACTS.guardRail, amount],
                    });
                    await publicClient.waitForTransactionReceipt({ hash: approveHash });
                }

                updateToast(toastId, {
                    type: "loading",
                    title: "Step 2/2: Confirm payment in wallet...",
                });

                const { request } = await publicClient.simulateContract({
                    account,
                    address: CONTRACTS.guardRail,
                    abi: PAYEE_GUARD_RAIL_ABI,
                    functionName: "payVerified",
                    args: [handle.trim(), recipient as Address, amount, invoiceRef],
                });

                const txHash = await walletClient.writeContract(request);
                await publicClient.waitForTransactionReceipt({ hash: txHash });

                updateToast(toastId, {
                    type: "success",
                    title: `Sent ${amountStr} tUSD8 to @${handle.trim()}`,
                    detail: "Verified & settled on QDay Aevum.",
                    txHash,
                });
                setInvoiceStr(`INV-${Date.now().toString().slice(-6)}`);
                await Promise.all([refreshChainData(), refreshBalances(account)]);
            } catch (err) {
                updateToast(toastId, {
                    type: "error",
                    title: "Transfer blocked or reverted",
                    detail: extractRevertDetails(err).message,
                });
            } finally {
                setBusyAction(null);
            }
        }
    }

    // --- REGISTER PAYEE ---
    async function handleRegisterPayee(e: React.FormEvent) {
        e.preventDefault();
        if (!account) {
            await connectWallet();
            return;
        }
        if (!isAddress(regWallet)) {
            pushToast({
                type: "error",
                title: "Invalid payout wallet",
                detail: "Please provide a valid 0x address.",
            });
            return;
        }

        setBusyAction("register");
        const toastId = pushToast({
            type: "loading",
            title: `Registering @${regHandle.trim()}...`,
            detail: "Confirm transaction in your wallet.",
        });

        try {
            const metadataURI = `data:application/json,${JSON.stringify({
                name: regDisplayName.trim() || regHandle.trim(),
                verified: true,
                protocol: "Tessera",
            })}`;

            const walletClient = await getReadyWalletClient();
            const { request } = await publicClient.simulateContract({
                account,
                address: CONTRACTS.registry,
                abi: PAYEE_REGISTRY_ABI,
                functionName: "registerPayee",
                args: [regHandle.trim(), regWallet as Address, metadataURI],
            });

            const txHash = await walletClient.writeContract(request);
            await publicClient.waitForTransactionReceipt({ hash: txHash });

            const newHandle = regHandle.trim();
            cacheKnownHandle(newHandle);

            updateToast(toastId, {
                type: "success",
                title: `@${newHandle} is now live`,
                detail: "Added to your minted handles and ready to receive payments.",
                txHash,
            });
            setManageHandle(newHandle);
            setRegHandle("");
            setRegDisplayName("");
            await Promise.all([
                refreshChainData(),
                refreshOwnedHandles(),
                refreshManagedHandle(newHandle),
            ]);
        } catch (err) {
            updateToast(toastId, {
                type: "error",
                title: "Registration failed",
                detail: extractRevertDetails(err).message,
            });
        } finally {
            setBusyAction(null);
        }
    }

    // --- UPDATE PAYOUT WALLET ---
    async function handleUpdateWallet() {
        if (!account) {
            await connectWallet();
            return;
        }
        if (!managedInfo) {
            pushToast({ type: "error", title: "Handle not found" });
            return;
        }
        if (!isAddress(newPayoutWallet)) {
            pushToast({
                type: "error",
                title: "Invalid new wallet address",
            });
            return;
        }

        setBusyAction("update-wallet");
        const toastId = pushToast({
            type: "loading",
            title: `Updating @${manageHandle.trim()}...`,
        });

        try {
            const walletClient = await getReadyWalletClient();
            const { request } = await publicClient.simulateContract({
                account,
                address: CONTRACTS.registry,
                abi: PAYEE_REGISTRY_ABI,
                functionName: "updatePayoutWallet",
                args: [managedInfo.payeeId, newPayoutWallet as Address],
            });
            const txHash = await walletClient.writeContract(request);
            await publicClient.waitForTransactionReceipt({ hash: txHash });

            updateToast(toastId, {
                type: "success",
                title: `@${manageHandle.trim()} wallet updated`,
                txHash,
            });
            setNewPayoutWallet("");
            await Promise.all([
                refreshOwnedHandles(),
                refreshManagedHandle(manageHandle),
                runVerification(handle, recipient),
            ]);
        } catch (err) {
            updateToast(toastId, {
                type: "error",
                title: "Wallet update failed",
                detail: extractRevertDetails(err).message,
            });
        } finally {
            setBusyAction(null);
        }
    }

    // --- PAUSE / ACTIVATE ---
    async function handleToggleActive(active: boolean) {
        if (!account) {
            await connectWallet();
            return;
        }
        if (!managedInfo) {
            pushToast({ type: "error", title: "Handle not found" });
            return;
        }

        setBusyAction("toggle-active");
        const toastId = pushToast({
            type: "loading",
            title: `${active ? "Activating" : "Pausing"} @${manageHandle.trim()}...`,
        });

        try {
            const walletClient = await getReadyWalletClient();
            const { request } = await publicClient.simulateContract({
                account,
                address: CONTRACTS.registry,
                abi: PAYEE_REGISTRY_ABI,
                functionName: "setPayeeActive",
                args: [managedInfo.payeeId, active],
            });
            const txHash = await walletClient.writeContract(request);
            await publicClient.waitForTransactionReceipt({ hash: txHash });

            updateToast(toastId, {
                type: "success",
                title: `@${manageHandle.trim()} is now ${active ? "ACTIVE" : "PAUSED"}`,
                txHash,
            });
            await Promise.all([
                refreshOwnedHandles(),
                refreshManagedHandle(manageHandle),
                runVerification(handle, recipient),
            ]);
        } catch (err) {
            updateToast(toastId, {
                type: "error",
                title: "Status update failed",
                detail: extractRevertDetails(err).message,
            });
        } finally {
            setBusyAction(null);
        }
    }

    return (
        <main className="min-h-[calc(100vh-76px)] bg-[#0d0d0f] px-4 py-8 text-[#fafafa] sm:px-8">
            <div className="mx-auto max-w-[580px]">
                {/* Collapsible First-Time Quick Start Guide */}
                <AnimatePresence initial={false}>
                    {showGuide && (
                        <motion.div
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                            transition={{ duration: 0.2 }}
                            className="mb-5 overflow-hidden rounded-2xl border border-[#21d2ed]/25 bg-[#111113] p-4"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-2 font-mono text-[11px] tracking-wide text-[#21d2ed] uppercase">
                                    <BookOpen className="h-3.5 w-3.5" />
                                    <span>Quick Start — How Tessera Works</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={dismissGuide}
                                    className="rounded-md p-0.5 text-[#71717a] hover:bg-white/10 hover:text-white"
                                    aria-label="Hide guide"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </div>

                            <div className="mt-3 grid gap-2.5 text-xs sm:grid-cols-2">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab("send")}
                                    className="rounded-xl border border-white/[0.07] bg-[#0d0d0f] p-3 text-left transition-colors hover:border-[#21d2ed]/40"
                                >
                                    <div className="font-medium text-white">
                                        1. Paying someone?
                                    </div>
                                    <p className="mt-1 leading-relaxed text-[#9ca3af]">
                                        No registration needed. Enter their{" "}
                                        <span className="text-white">@handle</span> + paste their{" "}
                                        <span className="font-mono text-white">0x</span> wallet to
                                        verify it isn&apos;t poisoned, then send with 0 gas.
                                    </p>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setActiveTab("handles")}
                                    className="rounded-xl border border-white/[0.07] bg-[#0d0d0f] p-3 text-left transition-colors hover:border-[#21d2ed]/40"
                                >
                                    <div className="font-medium text-white">
                                        2. Receiving payments?
                                    </div>
                                    <p className="mt-1 leading-relaxed text-[#9ca3af]">
                                        Open <span className="text-[#21d2ed]">My Handles</span> to
                                        claim your <span className="text-white">@handle</span> once
                                        so anyone paying you can verify your real wallet on-chain.
                                    </p>
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Top Segmented Tabs + Guide Toggle */}
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1 rounded-2xl border border-white/[0.08] bg-[#111113] p-1">
                        {TABS.map((tab) => {
                            const Icon = tab.icon;
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`relative flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors sm:px-4 sm:text-sm ${active ? "text-white" : "text-[#9ca3af] hover:text-white"
                                        }`}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="app-subtab-pill"
                                            transition={{
                                                type: "spring",
                                                stiffness: 380,
                                                damping: 32,
                                            }}
                                            className="absolute inset-0 rounded-xl border border-white/10 bg-white/[0.08]"
                                        />
                                    )}
                                    <Icon
                                        className={`relative z-10 h-3.5 w-3.5 ${active ? "text-[#21d2ed]" : ""
                                            }`}
                                    />
                                    <span className="relative z-10">{tab.label}</span>
                                    {tab.id === "handles" && ownedHandles.length > 0 && (
                                        <span className="relative z-10 rounded-full bg-[#21d2ed]/15 px-1.5 font-mono text-[10px] text-[#21d2ed]">
                                            {ownedHandles.length}
                                        </span>
                                    )}
                                    {tab.id === "activity" && receipts.length > 0 && (
                                        <span className="relative z-10 rounded-full bg-white/10 px-1.5 font-mono text-[10px] text-[#21d2ed]">
                                            {receipts.length}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex items-center gap-3">
                        {!showGuide && (
                            <button
                                type="button"
                                onClick={() => setShowGuide(true)}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-[#9ca3af] hover:border-[#21d2ed]/40 hover:text-white"
                            >
                                <BookOpen className="h-3 w-3 text-[#21d2ed]" />
                                Guide
                            </button>
                        )}
                        <div className="font-mono text-xs text-[#9ca3af]">
                            {account ? (
                                <span>
                                    <strong className="text-white">{tusd8Bal}</strong> tUSD8
                                </span>
                            ) : (
                                <span>{totalPayees.toString()} payees</span>
                            )}
                        </div>
                    </div>
                </div>

                {/* TAB CONTENT */}
                <AnimatePresence mode="wait">
                    {/* ==================== TAB 1: SEND ==================== */}
                    {activeTab === "send" && (
                        <motion.form
                            key="tab-send"
                            onSubmit={handleSendTransfer}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.2 }}
                            className="rounded-[24px] border border-white/[0.08] bg-[#111113] p-6 sm:p-7"
                        >
                            <div>
                                <h1 className="font-display text-2xl font-normal tracking-[-0.03em] text-white">
                                    Send tUSD8
                                </h1>
                                <p className="mt-1 text-xs text-[#9ca3af]">
                                    Enter who you&apos;re paying and paste the address they gave
                                    you. Tessera verifies both match before money moves.
                                </p>
                            </div>

                            {/* Connected Sender Identity Strip */}
                            {account && (
                                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0d0d0f] px-3.5 py-2.5 text-xs">
                                    <div className="flex items-center gap-2 text-[#9ca3af]">
                                        <UserCheck className="h-3.5 w-3.5 text-[#21d2ed]" />
                                        <span>Signed in as</span>
                                        {loadingOwned ? (
                                            <span className="font-mono text-white/70">
                                                {shortAddr(account)}...
                                            </span>
                                        ) : primaryHandle ? (
                                            <span className="inline-flex items-center gap-1.5">
                                                <strong className="font-medium text-white">
                                                    @{primaryHandle.handle}
                                                </strong>
                                                <span className="font-mono text-[11px] text-[#71717a]">
                                                    ({shortAddr(account)})
                                                </span>
                                            </span>
                                        ) : (
                                            <span className="font-mono text-white">
                                                {shortAddr(account)}
                                            </span>
                                        )}
                                    </div>

                                    {primaryHandle ? (
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab("handles")}
                                            className="font-mono text-[11px] text-[#21d2ed] hover:underline"
                                        >
                                            {totalAssociatedHandles > 1
                                                ? `+${totalAssociatedHandles - 1} more · Manage`
                                                : "Manage handle"}
                                        </button>
                                    ) : (
                                        !loadingOwned && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveTab("handles")}
                                                className="text-[11px] font-medium text-[#21d2ed] hover:underline"
                                            >
                                                Claim @handle &rarr;
                                            </button>
                                        )
                                    )}
                                </div>
                            )}

                            {/* Step 1: Who are you paying? */}
                            <div className="mt-5">
                                <label className="block text-xs font-medium text-[#d4d4d8]">
                                    1. Who are you paying? (Recipient)
                                </label>
                                <div className="relative mt-2">
                                    <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm text-[#71717a]">
                                        @
                                    </span>
                                    <input
                                        value={handle}
                                        onChange={(e) => setHandle(e.target.value)}
                                        placeholder="acme-studio"
                                        className="w-full rounded-xl border border-white/10 bg-[#0d0d0f] py-3 pr-4 pl-8 text-sm text-white placeholder-[#52525b] outline-none focus:border-[#21d2ed]/60"
                                    />
                                </div>
                            </div>

                            {/* Step 2: Address to verify */}
                            <div className="mt-4">
                                <div className="flex items-center justify-between text-xs">
                                    <label className="font-medium text-[#d4d4d8]">
                                        2. Wallet address to double-check
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setHandle(DEMO_HANDLE);
                                            setRecipient(DEMO_POISON_ADDRESS);
                                        }}
                                        className="text-[11px] text-red-400/90 hover:text-red-300 hover:underline"
                                    >
                                        Try fake address
                                    </button>
                                </div>
                                <input
                                    value={recipient}
                                    onChange={(e) => setRecipient(e.target.value)}
                                    placeholder="Paste 0x address from invoice or chat..."
                                    className={`mt-2 w-full rounded-xl border bg-[#0d0d0f] px-3.5 py-3 font-mono text-xs text-white placeholder-[#52525b] outline-none sm:text-sm ${isPoisonedMismatch
                                            ? "border-red-500/60"
                                            : isVerifiedReady
                                                ? "border-emerald-500/40"
                                                : "border-white/10 focus:border-[#21d2ed]/60"
                                        }`}
                                />
                            </div>

                            {/* Live Match Result */}
                            <div className="mt-3.5">
                                {isVerifying ? (
                                    <div className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-[#0d0d0f] px-3.5 py-2.5 text-xs text-[#9ca3af]">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#21d2ed]" />
                                        <span>Checking recipient on Tessera...</span>
                                    </div>
                                ) : verifyError ? (
                                    <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-amber-300">
                                        <AlertTriangle className="h-4 w-4 shrink-0" />
                                        <span>{verifyError}</span>
                                    </div>
                                ) : verification ? (
                                    <>
                                        {verification.payeeId === BigInt(0) && (
                                            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-amber-200">
                                                <span>
                                                    <strong>@{handle.trim()}</strong> isn&apos;t
                                                    registered yet.
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setRegHandle(handle.trim());
                                                        setActiveTab("handles");
                                                    }}
                                                    className="shrink-0 font-medium text-[#21d2ed] hover:underline"
                                                >
                                                    Claim it &rarr;
                                                </button>
                                            </div>
                                        )}

                                        {verification.payeeId > BigInt(0) &&
                                            !verification.isActive && (
                                                <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs text-amber-200">
                                                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                                                    <span>
                                                        @{handle.trim()} is currently paused by its owner.
                                                    </span>
                                                </div>
                                            )}

                                        {isVerifiedReady && (
                                            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] px-3.5 py-2.5 text-xs">
                                                <div className="flex items-center gap-2 text-emerald-300">
                                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                                                    <span className="text-white">
                                                        Verified match
                                                        {verification.parsedName
                                                            ? ` · ${verification.parsedName}`
                                                            : ""}
                                                    </span>
                                                </div>
                                                <span className="font-mono text-[10px] text-emerald-400">
                                                    SAFE
                                                </span>
                                            </div>
                                        )}

                                        {isPoisonedMismatch && (
                                            <div className="rounded-2xl border border-red-500/40 bg-red-500/[0.08] p-3.5 text-xs">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2 font-medium text-red-300">
                                                        <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
                                                        <span>Wrong wallet for @{handle.trim()}</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setRecipient(verification.registeredWallet)
                                                        }
                                                        className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#0d0d0f] hover:opacity-90"
                                                    >
                                                        Use Official Wallet
                                                    </button>
                                                </div>

                                                <div className="mt-2.5 space-y-1 rounded-xl border border-white/10 bg-[#0d0d0f] p-2.5 font-mono text-[11px]">
                                                    <div className="break-all text-emerald-400">
                                                        <span className="mr-2 text-[#71717a]">Real:</span>
                                                        {verification.registeredWallet}
                                                    </div>
                                                    <div className="break-all">
                                                        <span className="mr-2 text-[#71717a]">Fake:</span>
                                                        {recipient.split("").map((ch, idx) => {
                                                            const same =
                                                                verification.registeredWallet[
                                                                    idx
                                                                ]?.toLowerCase() === ch.toLowerCase();
                                                            return (
                                                                <span
                                                                    key={idx}
                                                                    className={
                                                                        same
                                                                            ? "bg-amber-500/20 text-amber-200"
                                                                            : "bg-red-500/40 font-semibold text-white"
                                                                    }
                                                                >
                                                                    {ch}
                                                                </span>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </>
                                ) : null}
                            </div>

                            {/* Step 3: Amount */}
                            <div className="mt-5">
                                <div className="flex items-center justify-between text-xs">
                                    <label className="font-medium text-[#d4d4d8]">
                                        3. Amount
                                    </label>
                                    <div className="flex gap-1.5">
                                        {["0.01", "0.10", "1.00"].map((preset) => (
                                            <button
                                                key={preset}
                                                type="button"
                                                onClick={() => setAmountStr(preset)}
                                                className="rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-[#b0b0b0] hover:bg-white/12 hover:text-white"
                                            >
                                                {preset}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="relative mt-2">
                                    <input
                                        value={amountStr}
                                        onChange={(e) => setAmountStr(e.target.value)}
                                        placeholder="0.10"
                                        className="w-full rounded-xl border border-white/10 bg-[#0d0d0f] py-3 pr-20 pl-3.5 font-mono text-lg text-white outline-none focus:border-[#21d2ed]/60"
                                    />
                                    <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 font-mono text-xs text-[#9ca3af]">
                                        tUSD8
                                    </span>
                                </div>
                            </div>

                            {/* Collapsible Payment Options */}
                            <div className="mt-4 rounded-xl border border-white/[0.07] bg-[#0d0d0f]">
                                <button
                                    type="button"
                                    onClick={() => setShowAdvanced((v) => !v)}
                                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs text-[#9ca3af] hover:text-white"
                                >
                                    <span className="inline-flex items-center gap-2">
                                        <Fuel className="h-3.5 w-3.5 text-[#21d2ed]" />
                                        <span>
                                            {gaslessMode
                                                ? "Free transfer (0 gas)"
                                                : "Standard transfer (uses tQDAY gas)"}
                                        </span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11px]">
                                        Options
                                        <ChevronDown
                                            className={`h-3.5 w-3.5 transition-transform ${showAdvanced ? "rotate-180" : ""
                                                }`}
                                        />
                                    </span>
                                </button>

                                {showAdvanced && (
                                    <div className="space-y-3 border-t border-white/[0.06] p-3.5 text-xs">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <div className="font-medium text-white">
                                                    Sponsor Gas (EIP-3009)
                                                </div>
                                                <div className="text-[11px] text-[#71717a]">
                                                    Sign off-chain; pay 0 tQDAY network fee
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setGaslessMode((v) => !v)}
                                                className={`relative h-5 w-10 rounded-full transition-colors ${gaslessMode ? "bg-[#21d2ed]" : "bg-white/15"
                                                    }`}
                                            >
                                                <span
                                                    className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-[#0d0d0f] transition-transform ${gaslessMode ? "translate-x-5" : "translate-x-0"
                                                        }`}
                                                />
                                            </button>
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between">
                                                <label className="text-[#9ca3af]">
                                                    Invoice Reference (prevents double-pay)
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setInvoiceStr(
                                                            `INV-${Date.now().toString().slice(-6)}`
                                                        )
                                                    }
                                                    className="text-[#21d2ed] hover:underline"
                                                >
                                                    New ID
                                                </button>
                                            </div>
                                            <input
                                                value={invoiceStr}
                                                onChange={(e) => setInvoiceStr(e.target.value)}
                                                className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#111113] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#21d2ed]/60"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Single Primary Action */}
                            <div className="mt-5">
                                {!account ? (
                                    <button
                                        type="button"
                                        onClick={connectWallet}
                                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3.5 text-sm font-medium text-[#0d0d0f] hover:opacity-90"
                                    >
                                        <Wallet className="h-4 w-4" />
                                        Connect Wallet to Send
                                    </button>
                                ) : isPoisonedMismatch ? (
                                    <button
                                        type="submit"
                                        disabled={busyAction !== null}
                                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 py-3.5 text-sm font-medium text-red-200 hover:bg-red-500/25 disabled:opacity-50"
                                    >
                                        <ShieldAlert className="h-4 w-4 text-red-400" />
                                        Try Sending Anyway (Blocked by Tessera)
                                    </button>
                                ) : (
                                    <button
                                        type="submit"
                                        disabled={busyAction !== null}
                                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3.5 text-sm font-medium text-[#0d0d0f] hover:opacity-90 disabled:opacity-50"
                                    >
                                        {busyAction === "send" ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                Sending...
                                            </>
                                        ) : (
                                            <>
                                                <ShieldCheck className="h-4 w-4" />
                                                Send {amountStr || "0"} tUSD8
                                            </>
                                        )}
                                    </button>
                                )}
                            </div>
                        </motion.form>
                    )}

                    {/* ==================== TAB 2: MY HANDLES ==================== */}
                    {activeTab === "handles" && (
                        <motion.div
                            key="tab-handles"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.2 }}
                            className="space-y-5"
                        >
                            {/* Claim a Handle */}
                            <form
                                onSubmit={handleRegisterPayee}
                                className="rounded-[24px] border border-white/[0.08] bg-[#111113] p-6"
                            >
                                <div className="flex items-center gap-2.5">
                                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#21d2ed]/25 bg-[#21d2ed]/10 text-[#21d2ed]">
                                        <UserPlus className="h-4 w-4" />
                                    </div>
                                    <div>
                                        <h2 className="font-display text-xl font-normal text-white">
                                            Claim a Handle
                                        </h2>
                                        <p className="text-xs text-[#9ca3af]">
                                            Link a readable @handle to your payout wallet once.
                                        </p>
                                    </div>
                                </div>

                                <div className="mt-5 space-y-4">
                                    <div>
                                        <div className="flex items-center justify-between text-xs">
                                            <label className="font-medium text-[#d4d4d8]">
                                                Handle
                                            </label>
                                            {handleStatus === "checking" && (
                                                <span className="text-[#9ca3af]">Checking...</span>
                                            )}
                                            {handleStatus === "available" && (
                                                <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                                                    <Check className="h-3 w-3" /> Available
                                                </span>
                                            )}
                                            {handleStatus === "taken" && (
                                                <span className="font-medium text-red-400">
                                                    Taken (#{takenByPayeeId.toString()})
                                                </span>
                                            )}
                                            {handleStatus === "invalid" && (
                                                <span className="text-amber-400">
                                                    Min 3 chars (a-z, 0-9, -, _, .)
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative mt-2">
                                            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm text-[#71717a]">
                                                @
                                            </span>
                                            <input
                                                required
                                                value={regHandle}
                                                onChange={(e) => setRegHandle(e.target.value)}
                                                placeholder="nova-studio"
                                                className="w-full rounded-xl border border-white/10 bg-[#0d0d0f] py-3 pr-4 pl-8 text-sm text-white placeholder-[#52525b] outline-none focus:border-[#21d2ed]/60"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-[#d4d4d8]">
                                            Display Name (optional)
                                        </label>
                                        <input
                                            value={regDisplayName}
                                            onChange={(e) => setRegDisplayName(e.target.value)}
                                            placeholder="Nova Design Studio"
                                            className="mt-2 w-full rounded-xl border border-white/10 bg-[#0d0d0f] px-3.5 py-3 text-sm text-white placeholder-[#52525b] outline-none focus:border-[#21d2ed]/60"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-[#d4d4d8]">
                                            Payout Wallet
                                        </label>
                                        <input
                                            required
                                            value={regWallet}
                                            onChange={(e) => setRegWallet(e.target.value)}
                                            placeholder="0x..."
                                            className="mt-2 w-full rounded-xl border border-white/10 bg-[#0d0d0f] px-3.5 py-3 font-mono text-xs text-white placeholder-[#52525b] outline-none focus:border-[#21d2ed]/60"
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={busyAction !== null || handleStatus === "taken"}
                                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-medium text-[#0d0d0f] hover:opacity-90 disabled:opacity-40"
                                    >
                                        {busyAction === "register" ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                Registering...
                                            </>
                                        ) : !account ? (
                                            "Connect Wallet to Claim"
                                        ) : (
                                            "Claim Handle"
                                        )}
                                    </button>
                                </div>
                            </form>

                            {/* Manage Handle (with Interactive Owned Handle Chips) */}
                            <div className="rounded-[24px] border border-white/[0.08] bg-[#111113] p-6">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <h2 className="font-display text-xl font-normal text-white">
                                            Manage Your Handle
                                        </h2>
                                        <p className="mt-1 text-xs text-[#9ca3af]">
                                            Click one of your minted handles below or search any
                                            handle to update its payout wallet or pause payments.
                                        </p>
                                    </div>
                                    {account && (
                                        <button
                                            type="button"
                                            onClick={refreshOwnedHandles}
                                            disabled={loadingOwned}
                                            title="Refresh my handles"
                                            className="rounded-lg border border-white/10 bg-white/[0.04] p-2 text-[#9ca3af] hover:text-white disabled:opacity-50"
                                        >
                                            <RefreshCw
                                                className={`h-3.5 w-3.5 ${loadingOwned ? "animate-spin text-[#21d2ed]" : ""
                                                    }`}
                                            />
                                        </button>
                                    )}
                                </div>

                                {/* Interactive Minted Handles List */}
                                {account && (
                                    <div className="mt-4 space-y-3">
                                        <div>
                                            <div className="mb-2 flex items-center justify-between text-[11px] text-[#9ca3af]">
                                                <span>Your Minted Handles ({ownedHandles.length})</span>
                                                <span className="font-mono text-[#71717a]">
                                                    Click to select
                                                </span>
                                            </div>

                                            {loadingOwned && ownedHandles.length === 0 ? (
                                                <div className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0d0d0f] px-3 py-2.5 text-xs text-[#9ca3af]">
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#21d2ed]" />
                                                    <span>
                                                        Loading handles owned by {shortAddr(account)}...
                                                    </span>
                                                </div>
                                            ) : ownedHandles.length === 0 ? (
                                                <div className="rounded-xl border border-dashed border-white/10 bg-[#0d0d0f]/60 px-3.5 py-2.5 text-xs text-[#71717a]">
                                                    No handles minted by {shortAddr(account)} yet. Claim
                                                    one above to get started.
                                                </div>
                                            ) : (
                                                <div className="flex flex-wrap gap-2">
                                                    {ownedHandles.map((item) => {
                                                        const isSelected =
                                                            manageHandle.trim().toLowerCase() ===
                                                            item.handle.toLowerCase();
                                                        return (
                                                            <button
                                                                key={item.payeeId.toString()}
                                                                type="button"
                                                                onClick={() => {
                                                                    setManageHandle(item.handle);
                                                                    setManagedInfo({
                                                                        payeeId: item.payeeId,
                                                                        wallet: item.wallet,
                                                                        isActive: item.isActive,
                                                                        name: item.name,
                                                                    });
                                                                }}
                                                                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition-colors ${isSelected
                                                                        ? "border-[#21d2ed]/60 bg-[#21d2ed]/15 text-white"
                                                                        : "border-white/10 bg-[#0d0d0f] text-[#d4d4d8] hover:border-white/25 hover:text-white"
                                                                    }`}
                                                            >
                                                                <span
                                                                    className={`h-1.5 w-1.5 rounded-full ${item.isActive
                                                                            ? "bg-emerald-400"
                                                                            : "bg-amber-400"
                                                                        }`}
                                                                />
                                                                <span className="font-medium">
                                                                    @{item.handle}
                                                                </span>
                                                                <span className="font-mono text-[10px] text-[#71717a]">
                                                                    #{item.payeeId.toString()}
                                                                </span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>

                                        {/* Show handles that route payouts to this wallet if owned by another address */}
                                        {payoutHandles.length > 0 && (
                                            <div>
                                                <div className="mb-2 flex items-center justify-between text-[11px] text-[#9ca3af]">
                                                    <span>
                                                        Routing Payouts to {shortAddr(account)} (
                                                        {payoutHandles.length})
                                                    </span>
                                                    <span className="font-mono text-[#71717a]">
                                                        View only
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    {payoutHandles.map((item) => (
                                                        <button
                                                            key={item.payeeId.toString()}
                                                            type="button"
                                                            onClick={() => {
                                                                setManageHandle(item.handle);
                                                                setManagedInfo({
                                                                    payeeId: item.payeeId,
                                                                    wallet: item.wallet,
                                                                    isActive: item.isActive,
                                                                    name: item.name,
                                                                });
                                                            }}
                                                            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0d0d0f] px-3 py-1.5 text-xs text-[#9ca3af] hover:border-white/25 hover:text-white"
                                                        >
                                                            <span
                                                                className={`h-1.5 w-1.5 rounded-full ${item.isActive
                                                                        ? "bg-emerald-400"
                                                                        : "bg-amber-400"
                                                                    }`}
                                                            />
                                                            <span>@{item.handle}</span>
                                                            <span className="font-mono text-[10px] text-[#71717a]">
                                                                #{item.payeeId.toString()}
                                                            </span>
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="mt-4 space-y-4">
                                    <div className="relative">
                                        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm text-[#71717a]">
                                            @
                                        </span>
                                        <input
                                            value={manageHandle}
                                            onChange={(e) => setManageHandle(e.target.value)}
                                            placeholder="acme-studio"
                                            className="w-full rounded-xl border border-white/10 bg-[#0d0d0f] py-2.5 pr-4 pl-8 text-sm text-white outline-none focus:border-[#21d2ed]/60"
                                        />
                                    </div>

                                    {checkingManaged && !managedInfo ? (
                                        <div className="flex items-center gap-2 text-xs text-[#9ca3af]">
                                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#21d2ed]" />
                                            <span>Looking up @{manageHandle.trim()}...</span>
                                        </div>
                                    ) : managedInfo ? (
                                        <div className="rounded-xl border border-white/[0.07] bg-[#0d0d0f] p-3.5 text-xs">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-medium text-white">
                                                    {managedInfo.name ? `${managedInfo.name} · ` : ""}@
                                                    {manageHandle.trim()} (#
                                                    {managedInfo.payeeId.toString()})
                                                </span>
                                                <span
                                                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${managedInfo.isActive
                                                            ? "bg-emerald-500/15 text-emerald-400"
                                                            : "bg-amber-500/15 text-amber-300"
                                                        }`}
                                                >
                                                    {managedInfo.isActive ? "ACTIVE" : "PAUSED"}
                                                </span>
                                            </div>
                                            <div className="mt-1.5 break-all font-mono text-[11px] text-[#9ca3af]">
                                                Current wallet: {managedInfo.wallet}
                                            </div>
                                        </div>
                                    ) : manageHandle.trim().length < 3 ? (
                                        <div className="text-xs text-[#71717a]">
                                            Select a handle above or type one to manage.
                                        </div>
                                    ) : (
                                        <div className="text-xs text-[#71717a]">
                                            Handle not found on-chain.
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-xs font-medium text-[#d4d4d8]">
                                            New Payout Wallet
                                        </label>
                                        <input
                                            value={newPayoutWallet}
                                            onChange={(e) => setNewPayoutWallet(e.target.value)}
                                            placeholder="0x..."
                                            className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#0d0d0f] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-[#21d2ed]/60"
                                        />
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            onClick={handleUpdateWallet}
                                            disabled={busyAction !== null || !managedInfo}
                                            className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-40"
                                        >
                                            Update Wallet
                                        </button>
                                        {managedInfo?.isActive ? (
                                            <button
                                                type="button"
                                                onClick={() => handleToggleActive(false)}
                                                disabled={busyAction !== null}
                                                className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-40"
                                            >
                                                Pause Payments
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => handleToggleActive(true)}
                                                disabled={busyAction !== null || !managedInfo}
                                                className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40"
                                            >
                                                Resume Payments
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {/* ==================== TAB 3: ACTIVITY ==================== */}
                    {activeTab === "activity" && (
                        <motion.div
                            key="tab-activity"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.2 }}
                            className="rounded-[24px] border border-white/[0.08] bg-[#111113] p-6"
                        >
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="font-display text-xl font-normal text-white">
                                        Recent Activity
                                    </h2>
                                    <p className="mt-1 text-xs text-[#9ca3af]">
                                        Verified on-chain receipts recorded by Tessera.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={refreshChainData}
                                    disabled={loadingChainData}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white hover:bg-white/[0.08] disabled:opacity-50"
                                >
                                    <RefreshCw
                                        className={`h-3.5 w-3.5 ${loadingChainData ? "animate-spin text-[#21d2ed]" : ""
                                            }`}
                                    />
                                    Refresh
                                </button>
                            </div>

                            {receipts.length === 0 ? (
                                <div className="mt-6 rounded-2xl border border-white/[0.06] bg-[#0d0d0f] p-8 text-center">
                                    <Sparkles className="mx-auto h-5 w-5 text-[#21d2ed]" />
                                    <p className="mt-2 text-sm text-white">No transfers yet</p>
                                </div>
                            ) : (
                                <div className="mt-5 space-y-3">
                                    {receipts.map((r) => {
                                        const displayName = handleNames[r.handle];
                                        const isYouPayer =
                                            account !== null &&
                                            r.payer.toLowerCase() === account.toLowerCase();
                                        const isYouRecipient =
                                            account !== null &&
                                            r.recipient.toLowerCase() === account.toLowerCase();

                                        return (
                                            <div
                                                key={r.receiptId.toString()}
                                                className="rounded-2xl border border-white/[0.07] bg-[#0d0d0f] p-4"
                                            >
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="font-mono text-[11px] text-[#71717a]">
                                                                #{r.receiptId.toString()}
                                                            </span>
                                                            <span className="text-sm font-medium text-white">
                                                                {displayName
                                                                    ? `${displayName} (@${r.handle})`
                                                                    : `@${r.handle}`}
                                                            </span>
                                                            <span
                                                                className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${r.gasless
                                                                        ? "bg-[#21d2ed]/15 text-[#21d2ed]"
                                                                        : "bg-white/10 text-[#b0b0b0]"
                                                                    }`}
                                                            >
                                                                {r.gasless ? "Gasless" : "Standard"}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="shrink-0 text-right">
                                                        <div className="font-mono text-sm font-medium text-emerald-400">
                                                            {formatTokenAmount(r.amount)} tUSD8
                                                        </div>
                                                        <div className="mt-0.5 text-[11px] text-[#71717a]">
                                                            {new Date(
                                                                Number(r.timestamp) * 1000
                                                            ).toLocaleString()}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Clear From / To Details with Blockscout links */}
                                                <div className="mt-3 grid gap-1.5 border-t border-white/[0.06] pt-2.5 font-mono text-[11px] sm:grid-cols-2">
                                                    <div className="flex items-center gap-1.5 text-[#9ca3af]">
                                                        <span className="text-[#71717a]">From:</span>
                                                        <a
                                                            href={`${EXPLORER_URL}/address/${r.payer}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1 text-white/85 hover:text-[#21d2ed]"
                                                        >
                                                            {shortAddr(r.payer)}
                                                            <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                                                        </a>
                                                        {isYouPayer && (
                                                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-white">
                                                                You
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center gap-1.5 text-[#9ca3af] sm:justify-end">
                                                        <span className="text-[#71717a]">To:</span>
                                                        <a
                                                            href={`${EXPLORER_URL}/address/${r.recipient}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1 text-white/85 hover:text-[#21d2ed]"
                                                        >
                                                            {shortAddr(r.recipient)}
                                                            <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                                                        </a>
                                                        {isYouRecipient && (
                                                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] text-emerald-300">
                                                                You
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            <div className="mt-5 border-t border-white/[0.07] pt-3.5 text-right">
                                <a
                                    href={`${EXPLORER_URL}/address/${CONTRACTS.guardRail}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-mono text-xs text-[#21d2ed] hover:underline"
                                >
                                    View Contract on Blockscout
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </a>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </main>
    );
}