"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
    AlertTriangle,
    CheckCircle2,
    ExternalLink,
    Loader2,
    ShieldAlert,
    X,
} from "lucide-react";
import {
    BaseError,
    ContractFunctionRevertedError,
    createWalletClient,
    custom,
    formatEther,
    formatUnits,
    type Address,
    type Hex,
} from "viem";
import {
    CONTRACTS,
    EXPLORER_URL,
    PAYEE_GUARD_RAIL_ABI,
    PAYEE_REGISTRY_ABI,
    publicClient,
    qdayAevum,
    TUSD8_ABI,
} from "@/lib/contracts";

export interface Eip1193Provider {
    request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    on?: (event: string, listener: (...args: unknown[]) => void) => void;
    removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

export interface ReceiptItem {
    receiptId: bigint;
    payeeId: bigint;
    handle: string;
    payer: Address;
    recipient: Address;
    amount: bigint;
    invoiceRef: Hex;
    timestamp: bigint;
    gasless: boolean;
}

export interface ToastItem {
    id: string;
    type: "success" | "error" | "info" | "loading";
    title: string;
    detail?: string;
    txHash?: string;
}

const DISCONNECT_KEY = "tessera_disconnected";

export function shortAddr(addr: string): string {
    if (!addr || addr.length < 10) return addr;
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function parseMetadataName(uri: string): string | undefined {
    try {
        const prefix = "data:application/json,";
        if (!uri.startsWith(prefix)) return undefined;
        const json = JSON.parse(uri.slice(prefix.length)) as { name?: string };
        return json.name;
    } catch {
        return undefined;
    }
}

export function extractRevertDetails(err: unknown): {
    errorName: string | null;
    message: string;
} {
    if (err instanceof BaseError) {
        const revertErr = err.walk(
            (e) => e instanceof ContractFunctionRevertedError
        ) as ContractFunctionRevertedError | null;
        if (revertErr?.data) {
            const args = revertErr.data.args?.map((a) => String(a)).join(", ") || "";
            return {
                errorName: revertErr.data.errorName,
                message: `${revertErr.data.errorName}(${args})`,
            };
        }
        return {
            errorName: null,
            message: err.shortMessage || err.message,
        };
    }
    if (err instanceof Error) {
        return { errorName: null, message: err.message };
    }
    if (typeof err === "object" && err !== null) {
        const obj = err as {
            shortMessage?: string;
            message?: string;
            reason?: string;
            code?: number | string;
        };
        const msg = obj.shortMessage || obj.message || obj.reason;
        if (msg) {
            return {
                errorName: obj.code !== undefined ? `Error ${obj.code}` : null,
                message: obj.code !== undefined ? `[${obj.code}] ${msg}` : msg,
            };
        }
        try {
            return { errorName: null, message: JSON.stringify(err) };
        } catch {
            return { errorName: null, message: String(err) };
        }
    }
    return { errorName: null, message: String(err) };
}

function getProvider(): Eip1193Provider | null {
    if (typeof window === "undefined") return null;
    const win = window as unknown as { ethereum?: Eip1193Provider };
    return win.ethereum ?? null;
}

function isDisconnectedFlagSet(): boolean {
    try {
        return sessionStorage.getItem(DISCONNECT_KEY) === "1";
    } catch {
        return false;
    }
}

interface PayeeGuardContextValue {
    account: Address | null;
    chainId: number | null;
    qdayBal: string;
    tusd8Bal: string;
    totalPayees: bigint;
    totalReceipts: bigint;
    receipts: ReceiptItem[];
    loadingChainData: boolean;
    isConnecting: boolean;
    connectWallet: () => Promise<Address | null>;
    disconnectWallet: () => void;
    switchNetwork: () => Promise<void>;
    getReadyWalletClient: () => Promise<ReturnType<typeof createWalletClient>>;
    refreshChainData: () => Promise<void>;
    refreshBalances: (addr?: Address) => Promise<void>;
    pushToast: (toast: Omit<ToastItem, "id">) => string;
    updateToast: (id: string, patch: Partial<Omit<ToastItem, "id">>) => void;
    dismissToast: (id: string) => void;
}

const PayeeGuardContext = createContext<PayeeGuardContextValue | null>(null);

export function PayeeGuardProvider({ children }: { children: ReactNode }) {
    const [account, setAccount] = useState<Address | null>(null);
    const [chainId, setChainId] = useState<number | null>(null);
    const [qdayBal, setQdayBal] = useState<string>("0.00");
    const [tusd8Bal, setTusd8Bal] = useState<string>("0.00");
    const [isConnecting, setIsConnecting] = useState<boolean>(false);

    const [totalPayees, setTotalPayees] = useState<bigint>(BigInt(0));
    const [totalReceipts, setTotalReceipts] = useState<bigint>(BigInt(0));
    const [receipts, setReceipts] = useState<ReceiptItem[]>([]);
    const [loadingChainData, setLoadingChainData] = useState<boolean>(false);

    const [toasts, setToasts] = useState<ToastItem[]>([]);
    type TimerHandle = ReturnType<typeof setTimeout>;
    type TimerMap = Map<string, TimerHandle>;
    const timersRef = useRef(new Map() as TimerMap);

    const dismissToast = useCallback((id: string) => {
        const existing = timersRef.current.get(id);
        if (existing) {
            clearTimeout(existing);
            timersRef.current.delete(id);
        }
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const scheduleDismiss = useCallback(
        (id: string, type: ToastItem["type"]) => {
            const existing = timersRef.current.get(id);
            if (existing) clearTimeout(existing);
            if (type === "loading") return;
            const timer = setTimeout(
                () => {
                    dismissToast(id);
                },
                type === "error" ? 9000 : 7000
            );
            timersRef.current.set(id, timer);
        },
        [dismissToast]
    );

    const pushToast = useCallback(
        (toast: Omit<ToastItem, "id">) => {
            const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
            scheduleDismiss(id, toast.type);
            return id;
        },
        [scheduleDismiss]
    );

    const updateToast = useCallback(
        (id: string, patch: Partial<Omit<ToastItem, "id">>) => {
            setToasts((prev) =>
                prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
            );
            if (patch.type) {
                scheduleDismiss(id, patch.type);
            }
        },
        [scheduleDismiss]
    );

    const refreshChainData = useCallback(async () => {
        setLoadingChainData(true);
        try {
            const [payeesCount, receiptsCount, recent] = await Promise.all([
                publicClient.readContract({
                    address: CONTRACTS.registry,
                    abi: PAYEE_REGISTRY_ABI,
                    functionName: "totalPayees",
                }),
                publicClient.readContract({
                    address: CONTRACTS.guardRail,
                    abi: PAYEE_GUARD_RAIL_ABI,
                    functionName: "totalReceipts",
                }),
                publicClient.readContract({
                    address: CONTRACTS.guardRail,
                    abi: PAYEE_GUARD_RAIL_ABI,
                    functionName: "getRecentReceipts",
                    args: [BigInt(15)],
                }),
            ]);

            setTotalPayees(payeesCount);
            setTotalReceipts(receiptsCount);
            setReceipts([...recent]);
        } catch (err) {
            console.error("Failed to load chain data:", err);
        } finally {
            setLoadingChainData(false);
        }
    }, []);

    const refreshBalances = useCallback(
        async (addr?: Address) => {
            const target = addr ?? account;
            if (!target) return;
            try {
                const [nativeBal, tokenBal] = await Promise.all([
                    publicClient.getBalance({ address: target }),
                    publicClient.readContract({
                        address: CONTRACTS.tusd8,
                        abi: TUSD8_ABI,
                        functionName: "balanceOf",
                        args: [target],
                    }),
                ]);
                setQdayBal(Number(formatEther(nativeBal)).toFixed(4));
                setTusd8Bal(Number(formatUnits(tokenBal, 6)).toFixed(2));
            } catch (err) {
                console.error("Failed to load balances:", err);
            }
        },
        [account]
    );

    useEffect(() => {
        refreshChainData();
    }, [refreshChainData]);

    useEffect(() => {
        if (account) refreshBalances(account);
    }, [account, refreshBalances]);

    // Passive check for already-authorized wallet + account/chain listeners
    useEffect(() => {
        const provider = getProvider();
        if (!provider) return;

        if (!isDisconnectedFlagSet()) {
            provider
                .request({ method: "eth_accounts" })
                .then(async (res) => {
                    const list = res as Address[];
                    if (list[0]) {
                        setAccount(list[0]);
                        const hexChain = (await provider.request({
                            method: "eth_chainId",
                        })) as string;
                        setChainId(parseInt(hexChain, 16));
                    }
                })
                .catch(() => { });
        }

        if (!provider.on) return;
        const onAccounts = (accounts: unknown) => {
            if (isDisconnectedFlagSet()) return;
            const list = accounts as Address[];
            setAccount(list[0] ?? null);
        };
        const onChain = (hexId: unknown) => {
            if (typeof hexId === "string") setChainId(parseInt(hexId, 16));
        };

        provider.on("accountsChanged", onAccounts);
        provider.on("chainChanged", onChain);
        return () => {
            provider.removeListener?.("accountsChanged", onAccounts);
            provider.removeListener?.("chainChanged", onChain);
        };
    }, []);

    const ensureAevumNetwork = useCallback(async (provider: Eip1193Provider) => {
        const chainHex = "0x" + qdayAevum.id.toString(16);
        try {
            await provider.request({
                method: "wallet_switchEthereumChain",
                params: [{ chainId: chainHex }],
            });
        } catch (switchErr) {
            const errObj = switchErr as {
                code?: number;
                message?: string;
                data?: { originalError?: { code?: number } };
            };
            const code = errObj?.code ?? errObj?.data?.originalError?.code;
            const msg = (errObj?.message || "").toLowerCase();

            if (
                code === 4902 ||
                code === -32603 ||
                msg.includes("unrecognized") ||
                msg.includes("not added") ||
                msg.includes("unknown chain") ||
                msg.includes("doesn't exist")
            ) {
                await provider.request({
                    method: "wallet_addEthereumChain",
                    params: [
                        {
                            chainId: chainHex,
                            chainName: qdayAevum.name,
                            nativeCurrency: qdayAevum.nativeCurrency,
                            rpcUrls: [qdayAevum.rpcUrls.default.http[0]],
                            blockExplorerUrls: [EXPLORER_URL],
                        },
                    ],
                });
            } else {
                throw switchErr;
            }
        }
        setChainId(qdayAevum.id);
    }, []);

    const switchNetwork = useCallback(async () => {
        const provider = getProvider();
        if (!provider) return;
        try {
            await ensureAevumNetwork(provider);
            pushToast({
                type: "success",
                title: "Switched to QDay Aevum",
                detail: "Chain ID 44005 is active.",
            });
        } catch (err) {
            pushToast({
                type: "error",
                title: "Could not switch network",
                detail: `${extractRevertDetails(err).message} — Add RPC ${qdayAevum.rpcUrls.default.http[0]} (Chain 44005).`,
            });
        }
    }, [ensureAevumNetwork, pushToast]);

    const connectWallet = useCallback(async (): Promise<Address | null> => {
        const provider = getProvider();
        if (!provider) {
            pushToast({
                type: "error",
                title: "No EVM wallet detected",
                detail: "Install Rabby or MetaMask, or use the zero-wallet Judge Lab.",
            });
            return null;
        }

        try {
            setIsConnecting(true);
            const accounts = (await provider.request({
                method: "eth_requestAccounts",
            })) as Address[];

            const connected = accounts[0] ?? null;
            if (!connected) return null;

            try {
                sessionStorage.removeItem(DISCONNECT_KEY);
            } catch { }

            setAccount(connected);
            const initialChainHex = (await provider.request({
                method: "eth_chainId",
            })) as string;
            const parsedChain = parseInt(initialChainHex, 16);
            setChainId(parsedChain);

            if (parsedChain !== qdayAevum.id) {
                try {
                    await ensureAevumNetwork(provider);
                } catch (netErr) {
                    pushToast({
                        type: "info",
                        title: "Wallet connected — Switch to Aevum (44005)",
                        detail: extractRevertDetails(netErr).message,
                    });
                }
            } else {
                pushToast({
                    type: "success",
                    title: "Wallet connected",
                    detail: `${shortAddr(connected)} on QDay Aevum`,
                });
            }

            return connected;
        } catch (err) {
            pushToast({
                type: "error",
                title: "Wallet connection failed",
                detail: extractRevertDetails(err).message,
            });
            return null;
        } finally {
            setIsConnecting(false);
        }
    }, [ensureAevumNetwork, pushToast]);

    const disconnectWallet = useCallback(() => {
        try {
            sessionStorage.setItem(DISCONNECT_KEY, "1");
        } catch { }
        const provider = getProvider();
        if (provider) {
            provider
                .request({
                    method: "wallet_revokePermissions",
                    params: [{ eth_accounts: {} }],
                })
                .catch(() => { });
        }
        setAccount(null);
        setChainId(null);
        setQdayBal("0.00");
        setTusd8Bal("0.00");
        pushToast({
            type: "info",
            title: "Wallet disconnected",
        });
    }, [pushToast]);

    const getReadyWalletClient = useCallback(async () => {
        const provider = getProvider();
        if (!provider || !account) {
            throw new Error("Please connect a wallet first.");
        }
        if (chainId !== qdayAevum.id) {
            await ensureAevumNetwork(provider);
        }
        return createWalletClient({
            account,
            chain: qdayAevum,
            transport: custom(provider),
        });
    }, [account, chainId, ensureAevumNetwork]);

    return (
        <PayeeGuardContext.Provider
            value={{
                account,
                chainId,
                qdayBal,
                tusd8Bal,
                totalPayees,
                totalReceipts,
                receipts,
                loadingChainData,
                isConnecting,
                connectWallet,
                disconnectWallet,
                switchNetwork,
                getReadyWalletClient,
                refreshChainData,
                refreshBalances,
                pushToast,
                updateToast,
                dismissToast,
            }}
        >
            {children}

            {/* Floating Toast Stack (Bottom-Right) */}
            <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5 sm:right-6 sm:bottom-6">
                <AnimatePresence mode="popLayout">
                    {toasts.map((toast) => (
                        <motion.div
                            key={toast.id}
                            layout
                            initial={{ opacity: 0, y: 20, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 12, scale: 0.96 }}
                            transition={{ type: "spring", stiffness: 360, damping: 28 }}
                            className={`pointer-events-auto relative overflow-hidden rounded-2xl border p-4 shadow-2xl backdrop-blur-xl ${toast.type === "success"
                                    ? "border-emerald-500/30 bg-[#111113]/95 text-white"
                                    : toast.type === "error"
                                        ? "border-red-500/35 bg-[#161012]/95 text-white"
                                        : "border-white/12 bg-[#111113]/95 text-white"
                                }`}
                        >
                            <div className="flex items-start gap-3">
                                <div className="mt-0.5 shrink-0">
                                    {toast.type === "loading" && (
                                        <Loader2 className="h-4 w-4 animate-spin text-[#21d2ed]" />
                                    )}
                                    {toast.type === "success" && (
                                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                                    )}
                                    {toast.type === "error" && (
                                        <ShieldAlert className="h-4 w-4 text-red-400" />
                                    )}
                                    {toast.type === "info" && (
                                        <AlertTriangle className="h-4 w-4 text-[#21d2ed]" />
                                    )}
                                </div>

                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-medium text-white">
                                        {toast.title}
                                    </div>
                                    {toast.detail && (
                                        <div className="mt-1 break-words font-mono text-[11px] leading-relaxed text-[#b0b0b0]">
                                            {toast.detail}
                                        </div>
                                    )}
                                    {toast.txHash && (
                                        <a
                                            href={`${EXPLORER_URL}/tx/${toast.txHash}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#21d2ed] hover:underline"
                                        >
                                            View on Blockscout ({shortAddr(toast.txHash)})
                                            <ExternalLink className="h-3 w-3" />
                                        </a>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => dismissToast(toast.id)}
                                    className="shrink-0 rounded-lg p-1 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
                                    aria-label="Dismiss notification"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>
        </PayeeGuardContext.Provider>
    );
}

export function usePayeeGuard() {
    const ctx = useContext(PayeeGuardContext);
    if (!ctx) {
        throw new Error("usePayeeGuard must be used inside PayeeGuardProvider");
    }
    return ctx;
}