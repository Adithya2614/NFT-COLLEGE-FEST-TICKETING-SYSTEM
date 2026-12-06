// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {TicketNFT} from "../src/TicketNFT.sol";
import {ResaleMarketplace} from "../src/ResaleMarketplace.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";

contract ReentrantMinter is IERC721Receiver {
    TicketNFT immutable ticket;
    uint256 immutable eventId;
    uint256 immutable price;
    bool public reentryBlocked;

    constructor(TicketNFT ticket_, uint256 eventId_, uint256 price_) {
        ticket = ticket_; eventId = eventId_; price = price_;
    }

    function buy() external payable { ticket.buyTicket{value: msg.value}(eventId); }

    function onERC721Received(address, address, uint256, bytes calldata) external returns (bytes4) {
        (bool ok,) = address(ticket).call{value: price}(abi.encodeCall(ticket.buyTicket, (eventId)));
        reentryBlocked = !ok;
        return IERC721Receiver.onERC721Received.selector;
    }

    receive() external payable {}
}

contract ReentrantWithdrawer {
    TicketNFT immutable ticket;
    bool public nestedWithdrawBlocked;
    constructor(TicketNFT ticket_) { ticket = ticket_; }
    function withdraw() external { ticket.withdraw(); }
    receive() external payable { (bool ok,) = address(ticket).call(abi.encodeCall(ticket.withdraw, ())); nestedWithdrawBlocked = !ok; }
}

contract TicketNFTTest is Test {
    TicketNFT internal ticket;
    ResaleMarketplace internal marketplace;
    address internal organiser = address(this);
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    uint256 internal constant PRICE = 0.01 ether;
    uint256 internal constant ALICE_KEY = 0xA11CE;
    address internal gate = makeAddr("gate");
    uint256 internal eventId;

    receive() external payable {}

    function setUp() public {
        ticket = new TicketNFT(organiser);
        marketplace = new ResaleMarketplace(address(ticket));
        ticket.setMarketplace(address(marketplace));
        ticket.grantGateOperator(gate);
        eventId = ticket.createEvent("Aurora Fest", PRICE, 3, block.timestamp + 1 days, 15_000, 1_000, organiser);
        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);
    }

    function _signed(uint256 key, uint256 id, uint256 tokenId, uint64 expiry, bytes32 nonce)
        internal returns (TicketNFT.Ticket memory t, bytes memory sig)
    {
        t = TicketNFT.Ticket(id, tokenId, expiry, nonce);
        bytes32 domain = keccak256(abi.encode(
            keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
            keccak256("Afterglow Fest Ticket"), keccak256("1"), block.chainid, address(ticket)
        ));
        bytes32 sh = keccak256(abi.encode(ticket.TICKET_TYPEHASH(), id, tokenId, expiry, nonce));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", domain, sh)));
        sig = abi.encodePacked(r, s, v);
    }

    function testValidRedeemAndSecondCallReverts() public {
        vm.addr(ALICE_KEY);
        vm.deal(vm.addr(ALICE_KEY), 1 ether);
        vm.prank(vm.addr(ALICE_KEY));
        uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(ALICE_KEY, eventId, id, uint64(block.timestamp + 1 hours), keccak256("n1"));
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.VALID));
        vm.prank(gate); ticket.redeem(t, sig);
        assertTrue(ticket.isRedeemed(id));
        (uint256 sold, uint256 redeemed) = ticket.eventStats(eventId);
        assertEq(sold, 1); assertEq(redeemed, 1);
        (TicketNFT.Ticket memory fresh, bytes memory freshSig) = _signed(ALICE_KEY, eventId, id, uint64(block.timestamp + 1 hours), keccak256("different"));
        assertEq(uint256(ticket.verifyTicket(fresh, freshSig)), uint256(TicketNFT.TicketStatus.ALREADY_REDEEMED));
        vm.prank(gate); vm.expectRevert(abi.encodeWithSelector(TicketNFT.InvalidTicket.selector, TicketNFT.TicketStatus.NONCE_USED)); ticket.redeem(t, sig);
    }

    function testRedeemRejectsNonOperatorAndInvalidSignerAndExpiry() public {
        uint256 key = 0xB0B;
        address owner = vm.addr(key); vm.deal(owner, 1 ether);
        vm.prank(owner); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(key, eventId, id, uint64(block.timestamp), bytes32(uint256(1)));
        vm.prank(alice); vm.expectRevert(); ticket.redeem(t, sig);
        (TicketNFT.Ticket memory wrongSigner, bytes memory wrongSignerSig) = _signed(key + 1, eventId, id, uint64(block.timestamp), bytes32(uint256(2)));
        assertEq(uint256(ticket.verifyTicket(wrongSigner, wrongSignerSig)), uint256(TicketNFT.TicketStatus.INVALID_SIGNATURE));
        vm.warp(block.timestamp + 1);
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.EXPIRED));
        bytes memory bad = new bytes(65);
        assertEq(uint256(ticket.verifyTicket(t, bad)), uint256(TicketNFT.TicketStatus.INVALID_SIGNATURE));
        vm.prank(gate);
        vm.expectRevert(abi.encodeWithSelector(TicketNFT.InvalidTicket.selector, TicketNFT.TicketStatus.INVALID_SIGNATURE));
        ticket.redeem(t, bad);
    }

    function testNonOwnerSignatureIsRejected() public {
        uint256 ownerKey = 0x5151;
        address owner = vm.addr(ownerKey); vm.deal(owner, 1 ether);
        vm.prank(owner); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(ownerKey + 1, eventId, id, uint64(block.timestamp + 1 hours), bytes32(uint256(51)));
        vm.prank(gate);
        vm.expectRevert(abi.encodeWithSelector(TicketNFT.InvalidTicket.selector, TicketNFT.TicketStatus.INVALID_SIGNATURE));
        ticket.redeem(t, sig);
    }

    function testVerifyTicketReturnsEveryStatus() public {
        uint256 key = 0x6161;
        uint256 caseEvent = ticket.createEvent("Status coverage", PRICE, 10, block.timestamp + 1 days, 15_000, 1_000, organiser);
        address owner = vm.addr(key); vm.deal(owner, 10 ether);
        vm.startPrank(owner);
        uint256 validId = ticket.buyTicket{value: PRICE}(caseEvent);
        uint256 expiredId = ticket.buyTicket{value: PRICE}(caseEvent);
        uint256 replayId = ticket.buyTicket{value: PRICE}(caseEvent);
        uint256 redeemedId = ticket.buyTicket{value: PRICE}(caseEvent);
        vm.stopPrank();
        uint64 expiry = uint64(block.timestamp + 1 hours);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(key, caseEvent, validId, expiry, bytes32(uint256(61)));
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.VALID));
        (t, sig) = _signed(key + 1, caseEvent, validId, expiry, bytes32(uint256(62)));
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.INVALID_SIGNATURE));
        (t, sig) = _signed(key, caseEvent, validId + 100, expiry, bytes32(uint256(63)));
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.NOT_OWNER));
        (t, sig) = _signed(key, caseEvent + 100, validId, expiry, bytes32(uint256(64)));
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.WRONG_EVENT));
        (t, sig) = _signed(key, caseEvent, expiredId, uint64(block.timestamp), bytes32(uint256(65)));
        vm.warp(block.timestamp + 1);
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.EXPIRED));
        (t, sig) = _signed(key, caseEvent, replayId, uint64(block.timestamp + 1 hours), bytes32(uint256(66)));
        vm.prank(gate); ticket.redeem(t, sig);
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.NONCE_USED));
        (t, sig) = _signed(key, caseEvent, redeemedId, uint64(block.timestamp + 1 hours), bytes32(uint256(67)));
        vm.prank(gate); ticket.redeem(t, sig);
        (t, sig) = _signed(key, caseEvent, redeemedId, uint64(block.timestamp + 1 hours), bytes32(uint256(68)));
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.ALREADY_REDEEMED));
    }

    function testRedeemedTicketCannotBeTransferredDirectly() public {
        uint256 key = 0x7171; address owner = vm.addr(key); vm.deal(owner, 1 ether);
        vm.prank(owner); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(key, eventId, id, uint64(block.timestamp + 1 hours), bytes32(uint256(71)));
        vm.prank(gate); ticket.redeem(t, sig);
        vm.prank(owner); vm.expectRevert(TicketNFT.RedeemedTicketLocked.selector); ticket.transferFrom(owner, bob, id);
    }

    function testReentrantMintReceiverIsBlocked() public {
        ReentrantMinter receiver = new ReentrantMinter(ticket, eventId, PRICE);
        vm.deal(address(receiver), 2 * PRICE);
        receiver.buy{value: PRICE}();
        assertTrue(receiver.reentryBlocked());
        assertEq(ticket.balanceOf(address(receiver)), 1);
    }

    function testTicketWithdrawTwiceReverts() public {
        vm.prank(alice); ticket.buyTicket{value: PRICE}(eventId);
        ticket.withdraw();
        vm.expectRevert(TicketNFT.NothingToWithdraw.selector); ticket.withdraw();
    }

    function testTicketStatusAndRoyaltyAndInterfaceViews() public {
        vm.prank(alice); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        (address owner, uint256 actualEvent, bool redeemed) = ticket.ticketStatus(id);
        assertEq(owner, alice); assertEq(actualEvent, eventId); assertFalse(redeemed);
        (address receiver, uint256 royalty) = ticket.royaltyInfo(id, 1 ether);
        assertEq(receiver, organiser); assertEq(royalty, 0.1 ether);
        assertTrue(ticket.supportsInterface(0x80ac58cd));
        assertTrue(ticket.supportsInterface(0x2a55205a));
        assertFalse(ticket.supportsInterface(0xffffffff));
    }

    function testInvalidEventConfigurationReverts() public {
        vm.expectRevert(TicketNFT.InvalidEventParameters.selector);
        ticket.createEvent("", PRICE, 1, block.timestamp + 1 days, 10_000, 0, organiser);
    }

    function testRedemptionLocksExistingListingAndResale() public {
        vm.deal(alice, 1 ether);
        vm.prank(alice); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        vm.prank(alice); ticket.approve(address(marketplace), id);
        vm.prank(alice); marketplace.list(id, PRICE);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(0xA11CE, eventId, id, uint64(block.timestamp + 1 hours), bytes32(uint256(7)));
        // Key/address pairing is asserted by signature validation; mint to the matching key for this case.
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.INVALID_SIGNATURE));
        uint256 key = 0xCAFE; address owner = vm.addr(key); vm.deal(owner, 1 ether);
        vm.prank(owner); uint256 id2 = ticket.buyTicket{value: PRICE}(eventId);
        vm.prank(owner); ticket.approve(address(marketplace), id2);
        vm.prank(owner); marketplace.list(id2, PRICE);
        (t, sig) = _signed(key, eventId, id2, uint64(block.timestamp + 1 hours), bytes32(uint256(8)));
        vm.prank(gate); ticket.redeem(t, sig);
        vm.prank(bob); vm.expectRevert(ResaleMarketplace.TicketRedeemed.selector); marketplace.buy{value: PRICE}(id2);
    }

    function testRedeemGasSnapshot() public {
        uint256 key = 0x1234; address owner = vm.addr(key); vm.deal(owner, 1 ether);
        vm.prank(owner); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(key, eventId, id, uint64(block.timestamp + 1 hours), bytes32(uint256(9)));
        vm.prank(gate); ticket.redeem(t, sig);
        vm.snapshotGasLastCall("TicketNFT.redeem");
    }

    function testWrongEventAndWrongTokenAndRevokedOperatorAndNonceReuse() public {
        uint256 key = 0x777; address owner = vm.addr(key); vm.deal(owner, 2 ether);
        vm.prank(owner); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(key, eventId + 1, id, uint64(block.timestamp + 1 hours), bytes32(uint256(10)));
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.WRONG_EVENT));
        t.tokenId = id + 99;
        (t, sig) = _signed(key, eventId, id + 99, uint64(block.timestamp + 1 hours), bytes32(uint256(10)));
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.NOT_OWNER));
        (t, sig) = _signed(key, eventId, id, uint64(block.timestamp + 1 hours), bytes32(uint256(11)));
        ticket.revokeGateOperator(gate);
        vm.prank(gate); vm.expectRevert(); ticket.redeem(t, sig);
        ticket.grantGateOperator(gate);
        vm.prank(gate); ticket.redeem(t, sig);
        vm.prank(owner); ticket.approve(address(marketplace), id);
        vm.prank(owner); vm.expectRevert(ResaleMarketplace.TicketRedeemed.selector); marketplace.list(id, PRICE);
    }

    function testOldOwnersSignatureInvalidAfterResale() public {
        uint256 oldKey = 0x888; address oldOwner = vm.addr(oldKey); vm.deal(oldOwner, 1 ether);
        vm.prank(oldOwner); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(oldKey, eventId, id, uint64(block.timestamp + 1 hours), bytes32(uint256(12)));
        vm.prank(oldOwner); ticket.approve(address(marketplace), id);
        vm.prank(oldOwner); marketplace.list(id, PRICE);
        vm.prank(bob); marketplace.buy{value: PRICE}(id);
        assertEq(uint256(ticket.verifyTicket(t, sig)), uint256(TicketNFT.TicketStatus.INVALID_SIGNATURE));
    }

    function testCreateEventStoresConfiguration() public view {
        TicketNFT.EventInfo memory info = ticket.getEvent(eventId);
        assertEq(info.name, "Aurora Fest");
        assertEq(info.price, PRICE);
        assertEq(info.maxSupply, 3);
        assertEq(info.resaleCapBps, 15_000);
        assertEq(info.commissionBps, 1_000);
        assertEq(info.organiser, organiser);
    }

    function testOnlyOrganiserCanCreateEvent() public {
        vm.prank(alice);
        vm.expectRevert();
        ticket.createEvent("Nope", PRICE, 1, block.timestamp + 1 days, 15_000, 0, alice);
    }

    function testBuyMintsAndCreditsOrganiser() public {
        vm.prank(alice);
        uint256 tokenId = ticket.buyTicket{value: PRICE}(eventId);

        assertEq(ticket.ownerOf(tokenId), alice);
        assertEq(ticket.ticketEventId(tokenId), eventId);
        assertEq(ticket.pendingWithdrawal(organiser), PRICE);
        (uint256 sold, uint256 redeemed) = ticket.eventStats(eventId);
        assertEq(sold, 1);
        assertEq(redeemed, 0);
    }

    function testRejectsWrongPayment() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(TicketNFT.IncorrectPayment.selector, PRICE, PRICE - 1));
        ticket.buyTicket{value: PRICE - 1}(eventId);
    }

    function testRejectsUnknownEvent() public {
        vm.prank(alice);
        vm.expectRevert(TicketNFT.InvalidEvent.selector);
        ticket.buyTicket{value: PRICE}(999);
    }

    function testEnforcesMaxSupply() public {
        uint256 oneTicketEvent = ticket.createEvent(
            "Small room", PRICE, 1, block.timestamp + 1 days, 10_000, 0, organiser
        );
        vm.prank(alice);
        ticket.buyTicket{value: PRICE}(oneTicketEvent);
        vm.prank(bob);
        vm.expectRevert(TicketNFT.SoldOut.selector);
        ticket.buyTicket{value: PRICE}(oneTicketEvent);
    }

    function testRejectsAfterSalesDeadline() public {
        vm.warp(block.timestamp + 1 days + 1);
        vm.prank(alice);
        vm.expectRevert(TicketNFT.SalesClosed.selector);
        ticket.buyTicket{value: PRICE}(eventId);
    }

    function testEnforcesWalletLimit() public {
        uint256 manyTickets = ticket.createEvent(
            "Open floor", PRICE, 10, block.timestamp + 1 days, 10_000, 0, organiser
        );
        vm.startPrank(alice);
        for (uint256 i; i < ticket.MAX_TICKETS_PER_WALLET(); i++) {
            ticket.buyTicket{value: PRICE}(manyTickets);
        }
        vm.expectRevert(TicketNFT.WalletLimitReached.selector);
        ticket.buyTicket{value: PRICE}(manyTickets);
        vm.stopPrank();
    }

    function testWalletTransfersAreBlockedEvenWithApproval() public {
        vm.prank(alice);
        uint256 tokenId = ticket.buyTicket{value: PRICE}(eventId);
        vm.prank(alice);
        ticket.approve(bob, tokenId);
        vm.prank(bob);
        vm.expectRevert(TicketNFT.DirectTransferDisabled.selector);
        ticket.transferFrom(alice, bob, tokenId);
    }

    function testSetApprovalForAllCannotBypassTransferRestriction() public {
        vm.prank(alice); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        vm.prank(alice); ticket.setApprovalForAll(bob, true);
        vm.prank(bob); vm.expectRevert(TicketNFT.DirectTransferDisabled.selector); ticket.safeTransferFrom(alice, bob, id);
    }

    function testZeroPriceAndZeroSupplyBoundaries() public {
        uint256 freeEvent = ticket.createEvent("Free entry", 0, 1, block.timestamp + 1 days, 10_000, 0, organiser);
        vm.prank(alice); uint256 id = ticket.buyTicket{value: 0}(freeEvent);
        assertEq(ticket.ownerOf(id), alice);
        vm.expectRevert(TicketNFT.InvalidEventParameters.selector);
        ticket.createEvent("No tickets", 0, 0, block.timestamp + 1 days, 10_000, 0, organiser);
    }

    function testSignatureDomainRejectsAnotherChainAndContract() public {
        uint256 key = 0xAD0; address owner = vm.addr(key); vm.deal(owner, 1 ether);
        vm.prank(owner); uint256 id = ticket.buyTicket{value: PRICE}(eventId);
        (TicketNFT.Ticket memory t, bytes memory sig) = _signed(key, eventId, id, uint64(block.timestamp + 1 hours), bytes32(uint256(0xAD0)));
        uint256 originalChainId = block.chainid;
        vm.chainId(originalChainId + 1);
        assertTrue(uint256(ticket.verifyTicket(t, sig)) != uint256(TicketNFT.TicketStatus.VALID));
        vm.chainId(originalChainId);
        TicketNFT other = new TicketNFT(organiser);
        assertTrue(uint256(other.verifyTicket(t, sig)) != uint256(TicketNFT.TicketStatus.VALID));
    }

    function testOrganiserCanWithdrawPrimaryProceeds() public {
        vm.prank(alice);
        ticket.buyTicket{value: PRICE}(eventId);
        uint256 beforeBalance = organiser.balance;
        ticket.withdraw();
        assertEq(organiser.balance, beforeBalance + PRICE);
        assertEq(ticket.pendingWithdrawal(organiser), 0);
    }

    function testPrimaryWithdrawalBlocksReentrancy() public {
        ReentrantWithdrawer attacker = new ReentrantWithdrawer(ticket);
        ticket.createEvent("Reentrant withdraw", PRICE, 1, block.timestamp + 1 days, 10_000, 0, address(attacker));
        vm.prank(alice); ticket.buyTicket{value: PRICE}(eventId + 1);
        attacker.withdraw();
        assertTrue(attacker.nestedWithdrawBlocked());
        assertEq(ticket.pendingWithdrawal(address(attacker)), 0);
    }
}
