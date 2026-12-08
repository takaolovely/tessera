import { createPublicClient, defineChain, http, type Address } from "viem";

export const qdayAevum = defineChain({
    id: 44005,
    name: "QDay Aevum Testnet",
    nativeCurrency: {
        name: "tQDAY",
        symbol: "tQDAY",
        decimals: 18,
    },
    rpcUrls: {
        default: {
            http: [process.env.NEXT_PUBLIC_RPC_URL || "https://rpc-test.qday.info"],
        },
    },
    blockExplorers: {
        default: {
            name: "Blockscout",
            url: process.env.NEXT_PUBLIC_EXPLORER_URL || "https://explorer-test.qday.info",
        },
    },
    testnet: true,
});

export const EXPLORER_URL =
    process.env.NEXT_PUBLIC_EXPLORER_URL || "https://explorer-test.qday.info";

export const CONTRACTS = {
    registry: (process.env.NEXT_PUBLIC_REGISTRY_ADDRESS ||
        "0xFb70b24f1622fe1f4e5b9b1DD8f9ba49f0a60543") as Address,
    guardRail: (process.env.NEXT_PUBLIC_GUARDRAIL_ADDRESS ||
        "0x9ae827ED2f037224a25Aebb0dF30a933aa61264D") as Address,
    tusd8: (process.env.NEXT_PUBLIC_TUSD8_ADDRESS ||
        "0x456569838f1d43009A91ebA4263147Afd7233483") as Address,
} as const;

export const DEMO_HANDLE = "acme-studio";
export const DEMO_VALID_ADDRESS =
    "0xB588dE48D25FcFC0784a263517d00ecb2710fd36" as Address;
export const DEMO_POISON_ADDRESS =
    "0xb5889a12c34de56f78901234567890abcdeffd36" as Address;

export const publicClient = createPublicClient({
    chain: qdayAevum,
    transport: http(qdayAevum.rpcUrls.default.http[0]),
});

export const TUSD8_EIP712_DOMAIN = {
    name: "tUSD8",
    version: "2",
    chainId: 44005,
    verifyingContract: CONTRACTS.tusd8,
} as const;

export const TUSD8_EIP712_TYPES = {
    TransferWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
    ],
} as const;

export const PAYEE_REGISTRY_ABI = [
    {
        type: "function",
        name: "registerPayee",
        stateMutability: "nonpayable",
        inputs: [
            { name: "handle", type: "string" },
            { name: "payoutWallet", type: "address" },
            { name: "metadataURI", type: "string" },
        ],
        outputs: [{ name: "payeeId", type: "uint256" }],
    },
    {
        type: "function",
        name: "updatePayoutWallet",
        stateMutability: "nonpayable",
        inputs: [
            { name: "payeeId", type: "uint256" },
            { name: "newWallet", type: "address" },
        ],
        outputs: [],
    },
    {
        type: "function",
        name: "setPayeeActive",
        stateMutability: "nonpayable",
        inputs: [
            { name: "payeeId", type: "uint256" },
            { name: "active", type: "bool" },
        ],
        outputs: [],
    },
    {
        type: "function",
        name: "verifyPayee",
        stateMutability: "view",
        inputs: [
            { name: "handle", type: "string" },
            { name: "expectedWallet", type: "address" },
        ],
        outputs: [
            { name: "isMatch", type: "bool" },
            { name: "payeeId", type: "uint256" },
            { name: "registeredWallet", type: "address" },
            { name: "isActive", type: "bool" },
            { name: "metadataURI", type: "string" },
        ],
    },
    {
        type: "function",
        name: "totalPayees",
        stateMutability: "view",
        inputs: [],
        outputs: [{ name: "", type: "uint256" }],
    },
    { type: "error", name: "InvalidHandle", inputs: [] },
    { type: "error", name: "HandleAlreadyTaken", inputs: [] },
    { type: "error", name: "InvalidWallet", inputs: [] },
    { type: "error", name: "NotPayeeOwner", inputs: [] },
    { type: "error", name: "PayeeNotFound", inputs: [] },
] as const;

export const PAYEE_GUARD_RAIL_ABI = [
    {
        type: "function",
        name: "payVerified",
        stateMutability: "nonpayable",
        inputs: [
            { name: "handle", type: "string" },
            { name: "recipient", type: "address" },
            { name: "amount", type: "uint256" },
            { name: "invoiceRef", type: "bytes32" },
        ],
        outputs: [{ name: "receiptId", type: "uint256" }],
    },
    {
        type: "function",
        name: "payVerifiedGasless",
        stateMutability: "nonpayable",
        inputs: [
            { name: "handle", type: "string" },
            { name: "payer", type: "address" },
            { name: "recipient", type: "address" },
            { name: "amount", type: "uint256" },
            { name: "invoiceRef", type: "bytes32" },
            { name: "validAfter", type: "uint256" },
            { name: "validBefore", type: "uint256" },
            { name: "nonce", type: "bytes32" },
            { name: "v", type: "uint8" },
            { name: "r", type: "bytes32" },
            { name: "s", type: "bytes32" },
        ],
        outputs: [{ name: "receiptId", type: "uint256" }],
    },
    {
        type: "function",
        name: "totalReceipts",
        stateMutability: "view",
        inputs: [],
        outputs: [{ name: "", type: "uint256" }],
    },
    {
        type: "function",
        name: "getRecentReceipts",
        stateMutability: "view",
        inputs: [{ name: "limit", type: "uint256" }],
        outputs: [
            {
                name: "items",
                type: "tuple[]",
                components: [
                    { name: "receiptId", type: "uint256" },
                    { name: "payeeId", type: "uint256" },
                    { name: "handle", type: "string" },
                    { name: "payer", type: "address" },
                    { name: "recipient", type: "address" },
                    { name: "amount", type: "uint256" },
                    { name: "invoiceRef", type: "bytes32" },
                    { name: "timestamp", type: "uint64" },
                    { name: "gasless", type: "bool" },
                ],
            },
        ],
    },
    { type: "error", name: "ZeroAmount", inputs: [] },
    {
        type: "error",
        name: "PayeeUnregistered",
        inputs: [{ name: "handle", type: "string" }],
    },
    {
        type: "error",
        name: "PayeeInactive",
        inputs: [
            { name: "handle", type: "string" },
            { name: "payeeId", type: "uint256" },
        ],
    },
    {
        type: "error",
        name: "PayeeAddressMismatch",
        inputs: [
            { name: "handle", type: "string" },
            { name: "registeredWallet", type: "address" },
            { name: "providedRecipient", type: "address" },
        ],
    },
    {
        type: "error",
        name: "InvoiceAlreadyPaid",
        inputs: [{ name: "invoiceRef", type: "bytes32" }],
    },
] as const;

export const TUSD8_ABI = [
    {
        type: "function",
        name: "balanceOf",
        stateMutability: "view",
        inputs: [{ name: "account", type: "address" }],
        outputs: [{ name: "", type: "uint256" }],
    },
    {
        type: "function",
        name: "allowance",
        stateMutability: "view",
        inputs: [
            { name: "owner", type: "address" },
            { name: "spender", type: "address" },
        ],
        outputs: [{ name: "", type: "uint256" }],
    },
    {
        type: "function",
        name: "approve",
        stateMutability: "nonpayable",
        inputs: [
            { name: "spender", type: "address" },
            { name: "value", type: "uint256" },
        ],
        outputs: [{ name: "", type: "bool" }],
    },
] as const;