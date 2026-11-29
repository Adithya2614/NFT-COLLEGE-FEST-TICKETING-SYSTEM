// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title TicketNFT
/// @notice Event tickets with restricted transfers and pull-payment proceeds.
contract TicketNFT is ERC721, ERC721Enumerable, ERC2981, AccessControl, EIP712, ReentrancyGuard {
    bytes32 public constant TICKET_TYPEHASH = keccak256("Ticket(uint256 eventId,uint256 tokenId,uint64 expiry,bytes32 nonce)");
    bytes32 public constant ORGANISER_ROLE = keccak256("ORGANISER_ROLE");
    bytes32 public constant GATE_OPERATOR_ROLE = keccak256("GATE_OPERATOR_ROLE");

    uint16 public constant BPS_DENOMINATOR = 10_000;
    uint8 public constant MAX_TICKETS_PER_WALLET = 4;

    struct EventInfo {
        string name;
        uint256 price;
        uint256 maxSupply;
        uint256 salesDeadline;
        uint16 resaleCapBps;
        uint16 commissionBps;
        address organiser;
        uint256 sold;
        uint256 redeemedCount;
        bool exists;
    }
    struct Ticket { uint256 eventId; uint256 tokenId; uint64 expiry; bytes32 nonce; }
    enum TicketStatus { VALID, INVALID_SIGNATURE, NOT_OWNER, WRONG_EVENT, EXPIRED, NONCE_USED, ALREADY_REDEEMED }

    uint256 public nextEventId = 1;
    uint256 public nextTokenId = 1;
    address public marketplace;

    mapping(uint256 eventId => EventInfo info) private _events;
    mapping(uint256 tokenId => uint256 eventId) public ticketEventId;
    mapping(uint256 eventId => mapping(address attendee => uint256 count)) public walletPurchases;
    mapping(uint256 tokenId => bool redeemed) public isRedeemed;
    mapping(address account => uint256 amount) public pendingWithdrawal;
    mapping(address signer => mapping(bytes32 nonce => bool used)) public usedNonce;

    error InvalidAddress();
    error InvalidEvent();
    error InvalidEventParameters();
    error SalesClosed();
    error SoldOut();
    error WalletLimitReached();
    error IncorrectPayment(uint256 expected, uint256 received);
    error DirectTransferDisabled();
    error RedeemedTicketLocked();
    error MarketplaceAlreadySet();
    error OnlyMarketplace();
    error NothingToWithdraw();
    error WithdrawalFailed();
    error InvalidTicket(TicketStatus status);

    event EventCreated(
        uint256 indexed eventId,
        string name,
        uint256 price,
        uint256 maxSupply,
        uint256 salesDeadline,
        address indexed organiser
    );
    event TicketPurchased(
        uint256 indexed eventId,
        uint256 indexed tokenId,
        address indexed buyer,
        uint256 price
    );
    event OperatorGranted(address indexed operator, address indexed organiser);
    event OperatorRevoked(address indexed operator, address indexed organiser);
    event Withdrawn(address indexed account, uint256 amount);
    event TicketRedeemed(uint256 indexed eventId, uint256 indexed tokenId, address indexed operator, uint256 timestamp);

    constructor(address initialOrganiser)
        ERC721("Afterglow Fest Ticket", "AFT")
        EIP712("Afterglow Fest Ticket", "1")
    {
        if (initialOrganiser == address(0)) revert InvalidAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, initialOrganiser);
        _grantRole(ORGANISER_ROLE, initialOrganiser);
    }

    function createEvent(
        string calldata name,
        uint256 price,
        uint256 maxSupply,
        uint256 salesDeadline,
        uint16 resaleCapBps,
        uint16 commissionBps,
        address organiser
    ) external onlyRole(ORGANISER_ROLE) returns (uint256 eventId) {
        if (organiser == address(0)) revert InvalidAddress();
        if (
            bytes(name).length == 0 || maxSupply == 0 || salesDeadline <= block.timestamp
                || resaleCapBps == 0 || commissionBps > BPS_DENOMINATOR
        ) revert InvalidEventParameters();

        eventId = nextEventId++;
        _events[eventId] = EventInfo({
            name: name,
            price: price,
            maxSupply: maxSupply,
            salesDeadline: salesDeadline,
            resaleCapBps: resaleCapBps,
            commissionBps: commissionBps,
            organiser: organiser,
            sold: 0,
            redeemedCount: 0,
            exists: true
        });

        emit EventCreated(eventId, name, price, maxSupply, salesDeadline, organiser);
    }

    /// @notice One-time wiring of the only contract allowed to transfer a ticket between wallets.
    function setMarketplace(address marketplace_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (marketplace_ == address(0)) revert InvalidAddress();
        if (marketplace != address(0)) revert MarketplaceAlreadySet();
        marketplace = marketplace_;
    }

    function buyTicket(uint256 eventId) external payable nonReentrant returns (uint256 tokenId) {
        EventInfo storage eventInfo = _events[eventId];
        if (!eventInfo.exists) revert InvalidEvent();
        if (block.timestamp > eventInfo.salesDeadline) revert SalesClosed();
        if (eventInfo.sold >= eventInfo.maxSupply) revert SoldOut();
        if (walletPurchases[eventId][msg.sender] >= MAX_TICKETS_PER_WALLET) {
            revert WalletLimitReached();
        }
        if (msg.value != eventInfo.price) revert IncorrectPayment(eventInfo.price, msg.value);

        tokenId = nextTokenId++;
        eventInfo.sold++;
        walletPurchases[eventId][msg.sender]++;
        ticketEventId[tokenId] = eventId;
        pendingWithdrawal[eventInfo.organiser] += msg.value;
        emit TicketPurchased(eventId, tokenId, msg.sender, msg.value);
        _safeMint(msg.sender, tokenId);
    }

    function getEvent(uint256 eventId) external view returns (EventInfo memory) {
        if (!_events[eventId].exists) revert InvalidEvent();
        return _events[eventId];
    }

    function eventStats(uint256 eventId) external view returns (uint256 sold, uint256 redeemed) {
        if (!_events[eventId].exists) revert InvalidEvent();
        EventInfo storage eventInfo = _events[eventId];
        return (eventInfo.sold, eventInfo.redeemedCount);
    }

    function ticketStatus(uint256 tokenId)
        external
        view
        returns (address owner, uint256 eventId, bool redeemed)
    {
        owner = ownerOf(tokenId);
        return (owner, ticketEventId[tokenId], isRedeemed[tokenId]);
    }

    /// @notice A QR screenshot remains usable until expiry; redeemed state is the primary replay barrier.
    ///         Nonce tracking and expiry are additional layers, not screenshot prevention.
    function verifyTicket(Ticket calldata t, bytes calldata signature) external view returns (TicketStatus) {
        return _verifyTicket(t, signature);
    }

    function redeem(Ticket calldata t, bytes calldata signature) external onlyRole(GATE_OPERATOR_ROLE) {
        TicketStatus status = _verifyTicket(t, signature);
        if (status != TicketStatus.VALID) revert InvalidTicket(status);
        address signer = ownerOf(t.tokenId);
        // Effects precede event emission; no external calls occur during redemption.
        usedNonce[signer][t.nonce] = true;
        isRedeemed[t.tokenId] = true;
        _events[t.eventId].redeemedCount++;
        emit TicketRedeemed(t.eventId, t.tokenId, msg.sender, block.timestamp);
    }

    function _verifyTicket(Ticket calldata t, bytes calldata signature) internal view returns (TicketStatus) {
        bytes32 structHash = keccak256(abi.encode(TICKET_TYPEHASH, t.eventId, t.tokenId, t.expiry, t.nonce));
        (address signer, ECDSA.RecoverError recoverError,) = ECDSA.tryRecover(_hashTypedDataV4(structHash), signature);
        if (recoverError != ECDSA.RecoverError.NoError) return TicketStatus.INVALID_SIGNATURE;
        address owner = _ownerOf(t.tokenId);
        if (owner == address(0)) return TicketStatus.NOT_OWNER;
        if (signer != owner) return TicketStatus.INVALID_SIGNATURE;
        if (ticketEventId[t.tokenId] != t.eventId) return TicketStatus.WRONG_EVENT;
        if (block.timestamp > t.expiry) return TicketStatus.EXPIRED;
        if (usedNonce[signer][t.nonce]) return TicketStatus.NONCE_USED;
        if (isRedeemed[t.tokenId]) return TicketStatus.ALREADY_REDEEMED;
        return TicketStatus.VALID;
    }


    function grantGateOperator(address operator) external onlyRole(ORGANISER_ROLE) {
        if (operator == address(0)) revert InvalidAddress();
        _grantRole(GATE_OPERATOR_ROLE, operator);
        emit OperatorGranted(operator, msg.sender);
    }

    function revokeGateOperator(address operator) external onlyRole(ORGANISER_ROLE) {
        _revokeRole(GATE_OPERATOR_ROLE, operator);
        emit OperatorRevoked(operator, msg.sender);
    }

    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawal[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        pendingWithdrawal[msg.sender] = 0;
        emit Withdrawn(msg.sender, amount);
        (bool ok,) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert WithdrawalFailed();
    }

    function _update(address to, uint256 tokenId, address auth)
        internal
        override(ERC721, ERC721Enumerable)
        returns (address from)
    {
        from = _ownerOf(tokenId);
        // Mints are allowed; all wallet-to-wallet movement must pass through the marketplace.
        if (from != address(0)) {
            if (isRedeemed[tokenId]) revert RedeemedTicketLocked();
            if (to != address(0) && msg.sender != marketplace) revert DirectTransferDisabled();
        }
        return super._update(to, tokenId, auth);
    }

    function _increaseBalance(address account, uint128 amount)
        internal
        override(ERC721, ERC721Enumerable)
    {
        super._increaseBalance(account, amount);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC721Enumerable, ERC2981, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }

    /// @dev ERC-2981 signals royalty information to compatible marketplaces; our marketplace
    ///      separately enforces the event commission when a resale actually settles.
    function royaltyInfo(uint256 tokenId, uint256 salePrice)
        public
        view
        override
        returns (address receiver, uint256 royaltyAmount)
    {
        uint256 eventId = ticketEventId[tokenId];
        EventInfo storage eventInfo = _events[eventId];
        if (!eventInfo.exists) return (address(0), 0);
        royaltyAmount = salePrice * eventInfo.commissionBps / BPS_DENOMINATOR;
        return (eventInfo.organiser, royaltyAmount);
    }
}
