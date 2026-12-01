// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {PayeeRegistry8004} from "./PayeeRegistry8004.sol";

interface IERC3009Token is IERC20 {
    function transferWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external;
}

/// @title PayeeGuardRail
/// @notice Enforces ERC-8004 Confirmation of Payee before settling tUSD8 payments (standard or EIP-3009 gasless)
contract PayeeGuardRail is ReentrancyGuard {
    using SafeERC20 for IERC3009Token;

    struct PaymentReceipt {
        uint256 receiptId;
        uint256 payeeId;
        string handle;
        address payer;
        address recipient;
        uint256 amount;
        bytes32 invoiceRef;
        uint64 timestamp;
        bool gasless;
    }

    IERC3009Token public immutable token;
    PayeeRegistry8004 public immutable registry;

    uint256 public totalReceipts;
    mapping(uint256 => PaymentReceipt) private _receipts;
    mapping(bytes32 => bool) public usedInvoiceRefs;

    event VerifiedPaymentExecuted(
        uint256 indexed receiptId,
        uint256 indexed payeeId,
        string handle,
        address indexed payer,
        address recipient,
        uint256 amount,
        bytes32 invoiceRef,
        bool gasless
    );

    error ZeroAmount();
    error PayeeUnregistered(string handle);
    error PayeeInactive(string handle, uint256 payeeId);
    error PayeeAddressMismatch(string handle, address registeredWallet, address providedRecipient);
    error InvoiceAlreadyPaid(bytes32 invoiceRef);

    constructor(address tokenAddress, address registryAddress) {
        token = IERC3009Token(tokenAddress);
        registry = PayeeRegistry8004(registryAddress);
    }

    function payVerified(
        string calldata handle,
        address recipient,
        uint256 amount,
        bytes32 invoiceRef
    ) external nonReentrant returns (uint256 receiptId) {
        uint256 payeeId = _enforceConfirmationOfPayee(handle, recipient, amount, invoiceRef);

        token.safeTransferFrom(msg.sender, recipient, amount);
        receiptId = _recordReceipt(payeeId, handle, msg.sender, recipient, amount, invoiceRef, false);
    }

    function payVerifiedGasless(
        string calldata handle,
        address payer,
        address recipient,
        uint256 amount,
        bytes32 invoiceRef,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant returns (uint256 receiptId) {
        uint256 payeeId = _enforceConfirmationOfPayee(handle, recipient, amount, invoiceRef);

        token.transferWithAuthorization(
            payer,
            address(this),
            amount,
            validAfter,
            validBefore,
            nonce,
            v,
            r,
            s
        );
        token.safeTransfer(recipient, amount);

        receiptId = _recordReceipt(payeeId, handle, payer, recipient, amount, invoiceRef, true);
    }

    function getReceipt(uint256 receiptId) external view returns (PaymentReceipt memory) {
        return _receipts[receiptId];
    }

    function getRecentReceipts(uint256 limit) external view returns (PaymentReceipt[] memory items) {
        uint256 total = totalReceipts;
        if (total == 0 || limit == 0) {
            return new PaymentReceipt[](0);
        }
        uint256 count = limit > total ? total : limit;
        items = new PaymentReceipt[](count);
        for (uint256 i = 0; i < count; i++) {
            items[i] = _receipts[total - i];
        }
    }

    function _enforceConfirmationOfPayee(
        string calldata handle,
        address recipient,
        uint256 amount,
        bytes32 invoiceRef
    ) internal view returns (uint256 payeeId) {
        if (amount == 0) revert ZeroAmount();
        if (invoiceRef != bytes32(0) && usedInvoiceRefs[invoiceRef]) {
            revert InvoiceAlreadyPaid(invoiceRef);
        }

        (bool isMatch, uint256 id, address registeredWallet, bool isActive, ) = registry.verifyPayee(
            handle,
            recipient
        );

        if (id == 0) revert PayeeUnregistered(handle);
        if (!isActive) revert PayeeInactive(handle, id);
        if (!isMatch) revert PayeeAddressMismatch(handle, registeredWallet, recipient);

        return id;
    }

    function _recordReceipt(
        uint256 payeeId,
        string calldata handle,
        address payer,
        address recipient,
        uint256 amount,
        bytes32 invoiceRef,
        bool gasless
    ) internal returns (uint256 receiptId) {
        if (invoiceRef != bytes32(0)) {
            usedInvoiceRefs[invoiceRef] = true;
        }
        receiptId = ++totalReceipts;
        _receipts[receiptId] = PaymentReceipt({
            receiptId: receiptId,
            payeeId: payeeId,
            handle: handle,
            payer: payer,
            recipient: recipient,
            amount: amount,
            invoiceRef: invoiceRef,
            timestamp: uint64(block.timestamp),
            gasless: gasless
        });

        emit VerifiedPaymentExecuted(
            receiptId,
            payeeId,
            handle,
            payer,
            recipient,
            amount,
            invoiceRef,
            gasless
        );
    }
}