// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {PayeeRegistry8004} from "../src/PayeeRegistry8004.sol";
import {PayeeGuardRail} from "../src/PayeeGuardRail.sol";

/// @notice Local mock mirroring QDay Aevum tUSD8 (6 decimals + EIP-3009 transferWithAuthorization)
contract MockTUSD8 is ERC20, EIP712 {
    bytes32 public constant TRANSFER_WITH_AUTHORIZATION_TYPEHASH =
        keccak256(
            "TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
        );

    mapping(address => mapping(bytes32 => bool)) public authorizationState;

    constructor() ERC20("tUSD8", "tUSD8") EIP712("tUSD8", "2") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function getTransferAuthDigest(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce
    ) external view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(TRANSFER_WITH_AUTHORIZATION_TYPEHASH, from, to, value, validAfter, validBefore, nonce)
        );
        return _hashTypedDataV4(structHash);
    }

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
    ) external {
        require(block.timestamp > validAfter, "Auth not yet valid");
        require(block.timestamp < validBefore, "Auth expired");
        require(!authorizationState[from][nonce], "Auth already used");

        bytes32 structHash = keccak256(
            abi.encode(TRANSFER_WITH_AUTHORIZATION_TYPEHASH, from, to, value, validAfter, validBefore, nonce)
        );
        address signer = ECDSA.recover(_hashTypedDataV4(structHash), v, r, s);
        require(signer == from, "Invalid signature");

        authorizationState[from][nonce] = true;
        _transfer(from, to, value);
    }
}

contract PayeeGuardTest is Test {
    MockTUSD8 private tusd8;
    PayeeRegistry8004 private registry;
    PayeeGuardRail private guardRail;

    uint256 private constant PAYER_PK = 0xA11CE;
    address private payer;
    address private vendor;
    address private attacker;
    address private relayer;

    uint256 private payeeId;

    function setUp() public {
        vm.warp(1_700_000_000);

        payer = vm.addr(PAYER_PK);
        vendor = vm.addr(0xB0B);
        attacker = vm.addr(0xBAD);
        relayer = vm.addr(0xBEEF);

        tusd8 = new MockTUSD8();
        registry = new PayeeRegistry8004();
        guardRail = new PayeeGuardRail(address(tusd8), address(registry));

        tusd8.mint(payer, 100_000_000); // 100.000000 tUSD8

        vm.prank(vendor);
        payeeId = registry.registerPayee(
            "AcMe-StUdIo",
            vendor,
            'data:application/json,{"name":"Acme Studio Ltd","verified":true}'
        );
    }

    function test_RegisterNormalizesHandleAndBlocksDuplicates() public {
        (bool isMatch, uint256 id, address wallet, bool active, ) = registry.verifyPayee("ACME-STUDIO", vendor);
        assertTrue(isMatch);
        assertEq(id, 1);
        assertEq(wallet, vendor);
        assertTrue(active);
        assertEq(registry.totalPayees(), 1);

        vm.prank(attacker);
        vm.expectRevert(PayeeRegistry8004.HandleAlreadyTaken.selector);
        registry.registerPayee("acme-studio", attacker, "ipfs://fake");
    }

    function test_UpdateWalletAndPauseEnforcesOwnership() public {
        address newWallet = vm.addr(0xCAFE);

        vm.prank(attacker);
        vm.expectRevert(PayeeRegistry8004.NotPayeeOwner.selector);
        registry.updatePayoutWallet(payeeId, attacker);

        vm.prank(vendor);
        registry.updatePayoutWallet(payeeId, newWallet);

        (bool oldMatch, , , , ) = registry.verifyPayee("acme-studio", vendor);
        (bool newMatch, , , , ) = registry.verifyPayee("acme-studio", newWallet);
        assertFalse(oldMatch);
        assertTrue(newMatch);

        vm.prank(vendor);
        registry.setPayeeActive(payeeId, false);
        (bool pausedMatch, , , bool active, ) = registry.verifyPayee("acme-studio", newWallet);
        assertFalse(pausedMatch);
        assertFalse(active);
    }

    function test_PayVerified_SuccessAndRecordsReceipt() public {
        uint256 amount = 5_000_000; // 5.00 tUSD8
        bytes32 invoiceRef = keccak256("INV-2026-001");

        vm.startPrank(payer);
        tusd8.approve(address(guardRail), amount);
        uint256 receiptId = guardRail.payVerified("acme-studio", vendor, amount, invoiceRef);
        vm.stopPrank();

        assertEq(receiptId, 1);
        assertEq(tusd8.balanceOf(vendor), amount);
        assertEq(tusd8.balanceOf(payer), 95_000_000);
        assertTrue(guardRail.usedInvoiceRefs(invoiceRef));

        PayeeGuardRail.PaymentReceipt memory r = guardRail.getReceipt(receiptId);
        assertEq(r.payeeId, payeeId);
        assertEq(r.payer, payer);
        assertEq(r.recipient, vendor);
        assertEq(r.amount, amount);
        assertFalse(r.gasless);

        PayeeGuardRail.PaymentReceipt[] memory recent = guardRail.getRecentReceipts(5);
        assertEq(recent.length, 1);
        assertEq(recent[0].receiptId, 1);
    }

    function test_PayVerified_BlocksAddressPoisoning() public {
        uint256 amount = 10_000_000;
        bytes32 invoiceRef = keccak256("INV-POISON-1");

        vm.startPrank(payer);
        tusd8.approve(address(guardRail), amount);

        vm.expectRevert(
            abi.encodeWithSelector(
                PayeeGuardRail.PayeeAddressMismatch.selector,
                "acme-studio",
                vendor,
                attacker
            )
        );
        guardRail.payVerified("acme-studio", attacker, amount, invoiceRef);
        vm.stopPrank();

        assertEq(tusd8.balanceOf(attacker), 0);
        assertEq(tusd8.balanceOf(payer), 100_000_000);
    }

    function test_PayVerified_RevertsOnUnregisteredInactiveDuplicateAndZero() public {
        bytes32 invoiceRef = keccak256("INV-DUP-1");

        vm.startPrank(payer);
        tusd8.approve(address(guardRail), 20_000_000);

        // Zero amount
        vm.expectRevert(PayeeGuardRail.ZeroAmount.selector);
        guardRail.payVerified("acme-studio", vendor, 0, invoiceRef);

        // Unregistered handle
        vm.expectRevert(
            abi.encodeWithSelector(PayeeGuardRail.PayeeUnregistered.selector, "ghost-vendor")
        );
        guardRail.payVerified("ghost-vendor", vendor, 1_000_000, invoiceRef);

        // First payment succeeds, duplicate invoiceRef reverts
        guardRail.payVerified("acme-studio", vendor, 1_000_000, invoiceRef);
        vm.expectRevert(
            abi.encodeWithSelector(PayeeGuardRail.InvoiceAlreadyPaid.selector, invoiceRef)
        );
        guardRail.payVerified("acme-studio", vendor, 1_000_000, invoiceRef);
        vm.stopPrank();

        // Inactive payee reverts
        vm.prank(vendor);
        registry.setPayeeActive(payeeId, false);

        vm.prank(payer);
        vm.expectRevert(
            abi.encodeWithSelector(PayeeGuardRail.PayeeInactive.selector, "acme-studio", payeeId)
        );
        guardRail.payVerified("acme-studio", vendor, 1_000_000, keccak256("INV-PAUSED"));
    }

    function test_PayVerifiedGasless_EIP3009_Success() public {
        uint256 amount = 2_500_000; // 2.50 tUSD8
        bytes32 invoiceRef = keccak256("INV-GASLESS-001");
        uint256 validAfter = block.timestamp - 60;
        uint256 validBefore = block.timestamp + 3600;
        bytes32 nonce = keccak256("nonce-001");

        bytes32 digest = tusd8.getTransferAuthDigest(
            payer,
            address(guardRail),
            amount,
            validAfter,
            validBefore,
            nonce
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(PAYER_PK, digest);

        // Relayer submits tx; payer pays zero gas
        vm.prank(relayer);
        uint256 receiptId = guardRail.payVerifiedGasless(
            "acme-studio",
            payer,
            vendor,
            amount,
            invoiceRef,
            validAfter,
            validBefore,
            nonce,
            v,
            r,
            s
        );

        assertEq(receiptId, 1);
        assertEq(tusd8.balanceOf(vendor), amount);
        assertEq(tusd8.balanceOf(address(guardRail)), 0);
        assertEq(tusd8.balanceOf(payer), 97_500_000);

        PayeeGuardRail.PaymentReceipt memory rec = guardRail.getReceipt(receiptId);
        assertTrue(rec.gasless);
        assertEq(rec.payer, payer);
    }

    function test_PayVerifiedGasless_BlocksAddressPoisoningBeforePull() public {
        uint256 amount = 2_500_000;
        bytes32 invoiceRef = keccak256("INV-GASLESS-POISON");
        uint256 validAfter = block.timestamp - 60;
        uint256 validBefore = block.timestamp + 3600;
        bytes32 nonce = keccak256("nonce-poison");

        bytes32 digest = tusd8.getTransferAuthDigest(
            payer,
            address(guardRail),
            amount,
            validAfter,
            validBefore,
            nonce
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(PAYER_PK, digest);

        vm.prank(relayer);
        vm.expectRevert(
            abi.encodeWithSelector(
                PayeeGuardRail.PayeeAddressMismatch.selector,
                "acme-studio",
                vendor,
                attacker
            )
        );
        guardRail.payVerifiedGasless(
            "acme-studio",
            payer,
            attacker,
            amount,
            invoiceRef,
            validAfter,
            validBefore,
            nonce,
            v,
            r,
            s
        );

        // Payer balance and EIP-3009 nonce remain untouched
        assertEq(tusd8.balanceOf(payer), 100_000_000);
        assertEq(tusd8.balanceOf(attacker), 0);
        assertFalse(tusd8.authorizationState(payer, nonce));
    }
}