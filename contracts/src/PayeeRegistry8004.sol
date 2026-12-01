// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";

/// @title PayeeRegistry8004
/// @notice Lightweight ERC-8004 style on-chain identity registry for Confirmation of Payee on QDay Aevum
contract PayeeRegistry8004 is ERC721URIStorage {
    struct PayeeProfile {
        string handle;
        address payoutWallet;
        bool active;
        uint64 registeredAt;
        uint64 updatedAt;
    }

    uint256 private _nextPayeeId = 1;

    mapping(uint256 => PayeeProfile) private _profiles;
    mapping(bytes32 => uint256) private _handleHashToId;
    mapping(address => uint256) public primaryPayeeOf;

    event PayeeRegistered(
        uint256 indexed payeeId,
        string handle,
        address indexed payoutWallet,
        string metadataURI
    );
    event PayeeWalletUpdated(uint256 indexed payeeId, address indexed oldWallet, address indexed newWallet);
    event PayeeStatusUpdated(uint256 indexed payeeId, bool active);

    error InvalidHandle();
    error HandleAlreadyTaken();
    error InvalidWallet();
    error NotPayeeOwner();
    error PayeeNotFound();

    constructor() ERC721("Aevum Payee Identity (ERC-8004)", "PAYEE8004") {}

    function registerPayee(
        string calldata handle,
        address payoutWallet,
        string calldata metadataURI
    ) external returns (uint256 payeeId) {
        if (payoutWallet == address(0)) revert InvalidWallet();
        string memory normalized = _normalizeHandle(handle);
        bytes32 hHash = keccak256(bytes(normalized));
        if (_handleHashToId[hHash] != 0) revert HandleAlreadyTaken();

        payeeId = _nextPayeeId++;

        _profiles[payeeId] = PayeeProfile({
            handle: normalized,
            payoutWallet: payoutWallet,
            active: true,
            registeredAt: uint64(block.timestamp),
            updatedAt: uint64(block.timestamp)
        });

        _handleHashToId[hHash] = payeeId;
        if (primaryPayeeOf[payoutWallet] == 0) {
            primaryPayeeOf[payoutWallet] = payeeId;
        }

        emit PayeeRegistered(payeeId, normalized, payoutWallet, metadataURI);
        
        _setTokenURI(payeeId, metadataURI);
        _safeMint(msg.sender, payeeId);
        
    }

    function updatePayoutWallet(uint256 payeeId, address newWallet) external {
        if (ownerOf(payeeId) != msg.sender) revert NotPayeeOwner();
        if (newWallet == address(0)) revert InvalidWallet();

        address oldWallet = _profiles[payeeId].payoutWallet;
        _profiles[payeeId].payoutWallet = newWallet;
        _profiles[payeeId].updatedAt = uint64(block.timestamp);

        if (primaryPayeeOf[oldWallet] == payeeId) {
            primaryPayeeOf[oldWallet] = 0;
        }
        if (primaryPayeeOf[newWallet] == 0) {
            primaryPayeeOf[newWallet] = payeeId;
        }

        emit PayeeWalletUpdated(payeeId, oldWallet, newWallet);
    }

    function setPayeeActive(uint256 payeeId, bool active) external {
        if (ownerOf(payeeId) != msg.sender) revert NotPayeeOwner();
        _profiles[payeeId].active = active;
        _profiles[payeeId].updatedAt = uint64(block.timestamp);
        emit PayeeStatusUpdated(payeeId, active);
    }

    function verifyPayee(
        string calldata handle,
        address expectedWallet
    )
        external
        view
        returns (
            bool isMatch,
            uint256 payeeId,
            address registeredWallet,
            bool isActive,
            string memory metadataURI
        )
    {
        string memory normalized = _normalizeHandle(handle);
        payeeId = _handleHashToId[keccak256(bytes(normalized))];
        if (payeeId == 0) {
            return (false, 0, address(0), false, "");
        }

        PayeeProfile memory profile = _profiles[payeeId];
        registeredWallet = profile.payoutWallet;
        isActive = profile.active;
        metadataURI = tokenURI(payeeId);
        isMatch = (profile.active && registeredWallet == expectedWallet && expectedWallet != address(0));
    }

    function getPayeeByHandle(string calldata handle) external view returns (uint256 payeeId, PayeeProfile memory profile) {
        string memory normalized = _normalizeHandle(handle);
        payeeId = _handleHashToId[keccak256(bytes(normalized))];
        if (payeeId == 0) revert PayeeNotFound();
        profile = _profiles[payeeId];
    }

    function totalPayees() external view returns (uint256) {
        return _nextPayeeId - 1;
    }

    function _normalizeHandle(string calldata raw) internal pure returns (string memory) {
        bytes memory src = bytes(raw);
        if (src.length < 3 || src.length > 32) revert InvalidHandle();
        bytes memory out = new bytes(src.length);

        for (uint256 i = 0; i < src.length; i++) {
            bytes1 c = src[i];
            if (c >= 0x41 && c <= 0x5A) {
                out[i] = bytes1(uint8(c) + 32);
            } else if (
                (c >= 0x61 && c <= 0x7A) ||
                (c >= 0x30 && c <= 0x39) ||
                c == 0x2D ||
                c == 0x5F ||
                c == 0x2E
            ) {
                out[i] = c;
            } else {
                revert InvalidHandle();
            }
        }
        return string(out);
    }
}