import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
    BaseError,
    ContractFunctionRevertedError,
    createWalletClient,
    http,
    keccak256,
    parseSignature,
    parseUnits,
    toBytes,
    toHex,
    zeroAddress,
    type Address,
    type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
    CONTRACTS,
    DEMO_HANDLE,
    DEMO_POISON_ADDRESS,
    PAYEE_GUARD_RAIL_ABI,
    PAYEE_REGISTRY_ABI,
    publicClient,
    qdayAevum,
    TUSD8_EIP712_DOMAIN,
    TUSD8_EIP712_TYPES,
} from "@/lib/contracts";

function decodeRevert(err: unknown): {
    errorName: string | null;
    args: string[];
    message: string;
} {
    if (err instanceof BaseError) {
        const revertErr = err.walk(
            (e) => e instanceof ContractFunctionRevertedError
        ) as ContractFunctionRevertedError | null;

        if (revertErr?.data) {
            const args = revertErr.data.args?.map((a) => String(a)) ?? [];
            return {
                errorName: revertErr.data.errorName,
                args,
                message: `${revertErr.data.errorName}(${args.join(", ")})`,
            };
        }

        return {
            errorName: null,
            args: [],
            message: err.shortMessage || err.message,
        };
    }

    if (err instanceof Error) {
        return { errorName: null, args: [], message: err.message };
    }

    return { errorName: null, args: [], message: String(err) };
}

function getRelayerClients() {
    const rawKey = process.env.RELAYER_PRIVATE_KEY?.trim();
    if (!rawKey) {
        throw new Error(
            "RELAYER_PRIVATE_KEY is missing. Configure it in web/.env.local or Vercel Environment Variables."
        );
    }

    const privateKey = (rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`) as Hex;
    const relayerAccount = privateKeyToAccount(privateKey);
    const walletClient = createWalletClient({
        account: relayerAccount,
        chain: qdayAevum,
        transport: http(qdayAevum.rpcUrls.default.http[0]),
    });

    return { relayerAccount, walletClient };
}

async function signRelayerAuthorization(
    walletClient: ReturnType<typeof getRelayerClients>["walletClient"],
    relayerAccount: ReturnType<typeof getRelayerClients>["relayerAccount"],
    amount: bigint
) {
    const now = Math.floor(Date.now() / 1000);
    const validAfter = BigInt(now - 300);
    const validBefore = BigInt(now + 3600);
    const nonce = toHex(randomBytes(32));

    const signature = await walletClient.signTypedData({
        account: relayerAccount,
        domain: TUSD8_EIP712_DOMAIN,
        types: TUSD8_EIP712_TYPES,
        primaryType: "TransferWithAuthorization",
        message: {
            from: relayerAccount.address,
            to: CONTRACTS.guardRail,
            value: amount,
            validAfter,
            validBefore,
            nonce,
        },
    });

    const sig = parseSignature(signature);
    const v = sig.v !== undefined ? Number(sig.v) : sig.yParity + 27;

    return {
        validAfter,
        validBefore,
        nonce,
        v,
        r: sig.r,
        s: sig.s,
    };
}

function normalizeAddress(value: string): Address | null {
    const cleaned = value.trim().toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(cleaned)) return null;
    return cleaned as Address;
}

export async function POST(req: Request) {
    try {
        const body = (await req.json()) as Record<string, unknown>;
        const mode = typeof body.mode === "string" ? body.mode : "relay";

        const { relayerAccount, walletClient } = getRelayerClients();

        // =========================================================================
        // MODE 1: ZERO-WALLET LIVE DEMO PAYMENT (VEC-01)
        // =========================================================================
        if (mode === "demo-pay") {
            const targetHandle =
                typeof body.handle === "string" && body.handle.trim().length > 0
                    ? body.handle.trim()
                    : DEMO_HANDLE;

            // Always resolve the current active wallet from on-chain registry
            const [, demoPayeeId, liveRegisteredWallet, demoIsActive] =
                await publicClient.readContract({
                    address: CONTRACTS.registry,
                    abi: PAYEE_REGISTRY_ABI,
                    functionName: "verifyPayee",
                    args: [targetHandle, zeroAddress],
                });

            if (
                demoPayeeId === BigInt(0) ||
                !demoIsActive ||
                liveRegisteredWallet === zeroAddress
            ) {
                return NextResponse.json(
                    {
                        ok: false,
                        error: `Demo handle @${targetHandle} is unregistered or paused on-chain.`,
                    },
                    { status: 400 }
                );
            }

            const amount = parseUnits("0.01", 6);
            const invoiceLabel = `DEMO-${Date.now()}`;
            const invoiceRef = keccak256(toBytes(invoiceLabel));
            const auth = await signRelayerAuthorization(
                walletClient,
                relayerAccount,
                amount
            );

            const { request } = await publicClient.simulateContract({
                account: relayerAccount,
                address: CONTRACTS.guardRail,
                abi: PAYEE_GUARD_RAIL_ABI,
                functionName: "payVerifiedGasless",
                args: [
                    targetHandle,
                    relayerAccount.address,
                    liveRegisteredWallet,
                    amount,
                    invoiceRef,
                    auth.validAfter,
                    auth.validBefore,
                    auth.nonce,
                    auth.v,
                    auth.r,
                    auth.s,
                ],
            });

            const hash = await walletClient.writeContract(request);
            const receipt = await publicClient.waitForTransactionReceipt({ hash });

            return NextResponse.json({
                ok: true,
                hash,
                status: receipt.status,
                invoiceLabel,
                recipient: liveRegisteredWallet,
            });
        }

        // =========================================================================
        // MODE 2: ZERO-WALLET ADDRESS POISONING REVERT PROOF (VEC-02)
        // =========================================================================
        if (mode === "demo-poison") {
            const targetHandle =
                typeof body.handle === "string" && body.handle.trim().length > 0
                    ? body.handle.trim()
                    : DEMO_HANDLE;
            const rawPoison =
                typeof body.poisonedRecipient === "string"
                    ? body.poisonedRecipient
                    : DEMO_POISON_ADDRESS;
            const poisonedRecipient = normalizeAddress(rawPoison);

            if (!poisonedRecipient) {
                return NextResponse.json(
                    { ok: false, error: "Invalid poisonedRecipient address format." },
                    { status: 400 }
                );
            }

            const amount = parseUnits("0.01", 6);
            const invoiceRef = keccak256(toBytes(`POISON-${Date.now()}`));
            const auth = await signRelayerAuthorization(
                walletClient,
                relayerAccount,
                amount
            );

            try {
                await publicClient.simulateContract({
                    account: relayerAccount,
                    address: CONTRACTS.guardRail,
                    abi: PAYEE_GUARD_RAIL_ABI,
                    functionName: "payVerifiedGasless",
                    args: [
                        targetHandle,
                        relayerAccount.address,
                        poisonedRecipient,
                        amount,
                        invoiceRef,
                        auth.validAfter,
                        auth.validBefore,
                        auth.nonce,
                        auth.v,
                        auth.r,
                        auth.s,
                    ],
                });

                return NextResponse.json(
                    {
                        ok: false,
                        blocked: false,
                        error: "Unexpectedly succeeded: poisoned address was not blocked.",
                    },
                    { status: 400 }
                );
            } catch (simErr) {
                const decoded = decodeRevert(simErr);
                return NextResponse.json({
                    ok: true,
                    blocked: true,
                    errorName: decoded.errorName ?? "Reverted",
                    args: decoded.args,
                    message: decoded.message,
                });
            }
        }

        // =========================================================================
        // MODE 3: USER-SIGNED GASLESS RELAY (/app)
        // =========================================================================
        if (mode === "relay") {
            const handle = typeof body.handle === "string" ? body.handle.trim() : "";
            const payer =
                typeof body.payer === "string" ? normalizeAddress(body.payer) : null;
            const recipient =
                typeof body.recipient === "string"
                    ? normalizeAddress(body.recipient)
                    : null;

            if (!handle || !payer || !recipient) {
                return NextResponse.json(
                    { ok: false, error: "Missing or invalid handle, payer, or recipient." },
                    { status: 400 }
                );
            }

            const amount = BigInt(String(body.amount ?? "0"));
            const invoiceRef = String(body.invoiceRef ?? "") as Hex;
            const validAfter = BigInt(String(body.validAfter ?? "0"));
            const validBefore = BigInt(String(body.validBefore ?? "0"));
            const nonce = String(body.nonce ?? "") as Hex;
            const v = Number(body.v ?? 0);
            const r = String(body.r ?? "") as Hex;
            const s = String(body.s ?? "") as Hex;

            const { request } = await publicClient.simulateContract({
                account: relayerAccount,
                address: CONTRACTS.guardRail,
                abi: PAYEE_GUARD_RAIL_ABI,
                functionName: "payVerifiedGasless",
                args: [
                    handle,
                    payer,
                    recipient,
                    amount,
                    invoiceRef,
                    validAfter,
                    validBefore,
                    nonce,
                    v,
                    r,
                    s,
                ],
            });

            const hash = await walletClient.writeContract(request);
            const receipt = await publicClient.waitForTransactionReceipt({ hash });

            return NextResponse.json({
                ok: true,
                hash,
                status: receipt.status,
            });
        }

        return NextResponse.json(
            { ok: false, error: `Unsupported relay mode: ${mode}` },
            { status: 400 }
        );
    } catch (err) {
        const decoded = decodeRevert(err);
        return NextResponse.json(
            {
                ok: false,
                errorName: decoded.errorName,
                args: decoded.args,
                error: decoded.message,
            },
            { status: 400 }
        );
    }
}