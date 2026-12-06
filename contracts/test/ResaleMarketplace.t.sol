// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import {TicketNFT} from "../src/TicketNFT.sol";
import {ResaleMarketplace} from "../src/ResaleMarketplace.sol";

contract ReentrantBuyer is IERC721Receiver {
    ResaleMarketplace public immutable market;
    uint256 public tokenId;
    uint256 public price;
    bool public reentryBlocked;

    constructor(ResaleMarketplace market_) { market = market_; }

    function buyTicket(uint256 tokenId_, uint256 price_) external payable {
        tokenId = tokenId_;
        price = price_;
        market.buy{value: msg.value}(tokenId_);
    }

    function onERC721Received(address, address, uint256, bytes calldata)
        external
        returns (bytes4)
    {
        (bool ok,) = address(market).call{value: price}(abi.encodeCall(market.buy, (tokenId)));
        reentryBlocked = !ok;
        return IERC721Receiver.onERC721Received.selector;
    }

    receive() external payable {}
}

contract ReentrantMarketWithdrawer is IERC721Receiver {
    ResaleMarketplace immutable market;
    TicketNFT immutable ticket;
    bool public nestedWithdrawBlocked;
    constructor(ResaleMarketplace market_) { market = market_; ticket = market_.ticket(); }
    function withdraw() external { market.withdraw(); }
    function list(uint256 tokenId, uint256 price) external { ticket.approve(address(market), tokenId); market.list(tokenId, price); }
    function buy(uint256 tokenId) external payable { market.buy{value: msg.value}(tokenId); }
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) { return IERC721Receiver.onERC721Received.selector; }
    receive() external payable { (bool ok,) = address(market).call(abi.encodeCall(market.withdraw, ())); nestedWithdrawBlocked = !ok; }
}

contract ResaleMarketplaceTest is Test {
    TicketNFT internal ticket;
    ResaleMarketplace internal market;
    address internal organiser = address(this);
    address internal seller = makeAddr("seller");
    address internal buyer = makeAddr("buyer");
    uint256 internal constant FACE = 1 ether;
    uint256 internal constant PRICE = 1.4 ether;
    uint256 internal eventId;
    uint256 internal tokenId;

    function setUp() public {
        ticket = new TicketNFT(organiser);
        market = new ResaleMarketplace(address(ticket));
        ticket.setMarketplace(address(market));
        eventId = ticket.createEvent("Moonlight", FACE, 10, block.timestamp + 1 days, 15_000, 1_000, organiser);
        vm.deal(seller, 10 ether);
        vm.deal(buyer, 10 ether);
        vm.prank(seller);
        tokenId = ticket.buyTicket{value: FACE}(eventId);
    }

    function _approveSeller() internal {
        vm.prank(seller);
        ticket.approve(address(market), tokenId);
    }

    function testListingRequiresOwnerApprovalAndPriceWithinCap() public {
        vm.prank(seller);
        vm.expectRevert(ResaleMarketplace.NotApproved.selector);
        market.list(tokenId, PRICE);

        _approveSeller();
        vm.prank(seller);
        vm.expectRevert(abi.encodeWithSelector(ResaleMarketplace.PriceAboveCap.selector, 1.5 ether, 1.6 ether));
        market.list(tokenId, 1.6 ether);
    }

    function testNonOwnerCannotList() public {
        vm.prank(buyer);
        vm.expectRevert(ResaleMarketplace.NotTicketOwner.selector);
        market.list(tokenId, PRICE);
    }

    function testBuyResaleSplitsCommissionAndTransfersTicket() public {
        _approveSeller();
        vm.prank(seller);
        market.list(tokenId, PRICE);

        vm.prank(buyer);
        market.buy{value: PRICE}(tokenId);

        assertEq(ticket.ownerOf(tokenId), buyer);
        assertEq(market.pendingWithdrawal(seller), 1.26 ether);
        assertEq(market.pendingWithdrawal(organiser), 0.14 ether);
        (address listingSeller,, bool active) = market.listings(tokenId);
        assertEq(listingSeller, address(0));
        assertFalse(active);
    }

    function testRejectsIncorrectPaymentAndAllowsCancel() public {
        _approveSeller();
        vm.prank(seller);
        market.list(tokenId, PRICE);

        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(ResaleMarketplace.IncorrectPayment.selector, PRICE, PRICE - 1));
        market.buy{value: PRICE - 1}(tokenId);

        vm.prank(seller);
        market.cancel(tokenId);
        (, , bool active) = market.listings(tokenId);
        assertFalse(active);
    }

    function testCancelOnlyOwner() public {
        _approveSeller();
        vm.prank(seller);
        market.list(tokenId, PRICE);
        vm.prank(buyer);
        vm.expectRevert(ResaleMarketplace.NotTicketOwner.selector);
        market.cancel(tokenId);
    }

    function testResaleCommissionAndSellerProceedsAlwaysEqualPrice(uint256 rawPrice) public {
        uint256 price = bound(rawPrice, 1, 1.5 ether);
        _approveSeller();
        vm.prank(seller);
        market.list(tokenId, price);
        vm.deal(buyer, price);
        vm.prank(buyer);
        market.buy{value: price}(tokenId);

        uint256 commission = market.pendingWithdrawal(organiser);
        uint256 sellerProceeds = market.pendingWithdrawal(seller);
        assertEq(commission + sellerProceeds, price);
        assertEq(commission, price / 10);
    }

    function testReentrantBuyDuringSafeTransferIsRejected() public {
        _approveSeller();
        vm.prank(seller);
        market.list(tokenId, PRICE);
        ReentrantBuyer attacker = new ReentrantBuyer(market);
        vm.deal(address(attacker), PRICE * 2);
        attacker.buyTicket{value: PRICE}(tokenId, PRICE);

        assertTrue(attacker.reentryBlocked());
        assertEq(ticket.ownerOf(tokenId), address(attacker));
    }

    function testStaleListingAfterOwnerChangesCannotBeBought() public {
        _approveSeller(); vm.prank(seller); market.list(tokenId, PRICE);
        vm.expectRevert(TicketNFT.DirectTransferDisabled.selector); vm.prank(seller); ticket.transferFrom(seller, buyer, tokenId);
        vm.prank(seller); ticket.approve(address(0), tokenId);
        vm.prank(buyer); vm.expectRevert(ResaleMarketplace.NotApproved.selector); market.buy{value: PRICE}(tokenId);
        assertEq(ticket.ownerOf(tokenId), seller);
    }

    function testSetApprovalForAllStillCannotTransferDirectly() public {
        vm.prank(seller); ticket.setApprovalForAll(buyer, true);
        vm.prank(buyer); vm.expectRevert(TicketNFT.DirectTransferDisabled.selector); ticket.transferFrom(seller, buyer, tokenId);
    }

    function testSellerCanWithdrawResaleProceeds() public {
        _approveSeller();
        vm.prank(seller);
        market.list(tokenId, PRICE);
        vm.prank(buyer);
        market.buy{value: PRICE}(tokenId);
        uint256 beforeBalance = seller.balance;
        vm.prank(seller);
        market.withdraw();
        assertEq(seller.balance, beforeBalance + 1.26 ether);
        assertEq(market.pendingWithdrawal(seller), 0);
        vm.prank(seller);
        vm.expectRevert(ResaleMarketplace.NothingToWithdraw.selector);
        market.withdraw();
    }

    function testResaleWithdrawalBlocksReentrancy() public {
        ReentrantMarketWithdrawer sellerReceiver = new ReentrantMarketWithdrawer(market);
        _approveSeller(); vm.prank(seller); market.list(tokenId, PRICE);
        vm.deal(address(sellerReceiver), PRICE + FACE);
        sellerReceiver.buy{value: PRICE}(tokenId);
        sellerReceiver.list(tokenId, PRICE);
        vm.prank(buyer); market.buy{value: PRICE}(tokenId);
        sellerReceiver.withdraw();
        assertTrue(sellerReceiver.nestedWithdrawBlocked());
        assertEq(market.pendingWithdrawal(address(sellerReceiver)), 0);
    }
}
