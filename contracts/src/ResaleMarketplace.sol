// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {TicketNFT} from "./TicketNFT.sol";

/// @title ResaleMarketplace
/// @notice Non-escrow resale: the owner retains the NFT until a buyer settles the listing.
contract ResaleMarketplace is ReentrancyGuard {
    struct Listing {
        address seller;
        uint256 price;
        bool active;
    }

    TicketNFT public immutable ticket;
    mapping(uint256 tokenId => Listing listing) public listings;
    mapping(address account => uint256 amount) public pendingWithdrawal;

    error InvalidAddress();
    error NotTicketOwner();
    error NotApproved();
    error InvalidPrice();
    error PriceAboveCap(uint256 cap, uint256 requested);
    error TicketRedeemed();
    error NoActiveListing();
    error IncorrectPayment(uint256 expected, uint256 received);
    error StaleListing();
    error NothingToWithdraw();
    error WithdrawalFailed();

    event Listed(uint256 indexed tokenId, address indexed seller, uint256 price);
    event ListingCancelled(uint256 indexed tokenId, address indexed seller);
    event Sold(
        uint256 indexed tokenId,
        address indexed seller,
        address indexed buyer,
        uint256 price,
        uint256 commission
    );
    event Withdrawn(address indexed account, uint256 amount);

    constructor(address ticketAddress) {
        if (ticketAddress == address(0)) revert InvalidAddress();
        ticket = TicketNFT(ticketAddress);
    }

    function list(uint256 tokenId, uint256 price) external {
        if (ticket.ownerOf(tokenId) != msg.sender) revert NotTicketOwner();
        if (ticket.isRedeemed(tokenId)) revert TicketRedeemed();
        if (price == 0) revert InvalidPrice();
        if (
            ticket.getApproved(tokenId) != address(this)
                && !ticket.isApprovedForAll(msg.sender, address(this))
        ) revert NotApproved();

        TicketNFT.EventInfo memory eventInfo = ticket.getEvent(ticket.ticketEventId(tokenId));
        uint256 cap = eventInfo.price * eventInfo.resaleCapBps / ticket.BPS_DENOMINATOR();
        if (price > cap) revert PriceAboveCap(cap, price);

        listings[tokenId] = Listing({seller: msg.sender, price: price, active: true});
        emit Listed(tokenId, msg.sender, price);
    }

    function cancel(uint256 tokenId) external {
        Listing memory listing = listings[tokenId];
        if (!listing.active) revert NoActiveListing();
        if (ticket.ownerOf(tokenId) != msg.sender || listing.seller != msg.sender) {
            revert NotTicketOwner();
        }
        delete listings[tokenId];
        emit ListingCancelled(tokenId, msg.sender);
    }

    function buy(uint256 tokenId) external payable nonReentrant {
        Listing memory listing = listings[tokenId];
        if (!listing.active) revert NoActiveListing();
        if (msg.value != listing.price) revert IncorrectPayment(listing.price, msg.value);

        address currentOwner = ticket.ownerOf(tokenId);
        if (currentOwner != listing.seller) revert StaleListing();
        if (ticket.isRedeemed(tokenId)) revert TicketRedeemed();
        TicketNFT.EventInfo memory eventInfo = ticket.getEvent(ticket.ticketEventId(tokenId));
        uint256 cap = eventInfo.price * eventInfo.resaleCapBps / ticket.BPS_DENOMINATOR();
        if (listing.price > cap) revert PriceAboveCap(cap, listing.price);
        if (
            ticket.getApproved(tokenId) != address(this)
                && !ticket.isApprovedForAll(currentOwner, address(this))
        ) revert NotApproved();

        // Effects happen before the safe transfer callback. A revert rolls the effects back.
        delete listings[tokenId];
        uint256 commission = listing.price * eventInfo.commissionBps / ticket.BPS_DENOMINATOR();
        pendingWithdrawal[listing.seller] += listing.price - commission;
        pendingWithdrawal[eventInfo.organiser] += commission;
        emit Sold(tokenId, listing.seller, msg.sender, listing.price, commission);
        ticket.safeTransferFrom(currentOwner, msg.sender, tokenId);
    }

    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawal[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        pendingWithdrawal[msg.sender] = 0;
        emit Withdrawn(msg.sender, amount);
        (bool ok,) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert WithdrawalFailed();
    }
}
