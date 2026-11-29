// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {TicketNFT} from "../src/TicketNFT.sol";
import {ResaleMarketplace} from "../src/ResaleMarketplace.sol";

contract Check is Script {
    string constant MNEMONIC = "test test test test test test test test test test test junk";

    function run() external view {
        require(block.chainid == 31337, "Check is local Anvil only");
        string memory dep = vm.readFile("../web/src/contracts/deployments/anvil.json");
        TicketNFT ticket = TicketNFT(vm.parseJsonAddress(dep, ".ticketNFT"));
        ResaleMarketplace market = ResaleMarketplace(vm.parseJsonAddress(dep, ".resaleMarketplace"));

        (uint256 sold1, uint256 redeemed1) = ticket.eventStats(1);
        (uint256 sold2, uint256 redeemed2) = ticket.eventStats(2);
        console2.log("Event 1: sold / redeemed", sold1, redeemed1);
        console2.log("Event 2: sold / redeemed", sold2, redeemed2);

        uint256 redeemedTokens;
        uint256 unredeemedTokens;
        uint256 activeListings;
        uint256 checkToken;
        for (uint256 id = 1; id < ticket.nextTokenId(); ++id) {
            if (ticket.isRedeemed(id)) redeemedTokens++;
            else {
                unredeemedTokens++;
                if (checkToken == 0) checkToken = id;
            }
            (address seller, uint256 price, bool active) = market.listings(id);
            if (active) {
                activeListings++;
                console2.log("Active listing token", id);
                console2.log("  seller", seller);
                console2.log("  price wei", price);
            }
        }
        console2.log("Redeemed tokens", redeemedTokens);
        console2.log("Unredeemed tokens", unredeemedTokens);
        console2.log("Active listings", activeListings);

        for (uint32 i; i < 5; ++i) {
            address account = vm.addr(vm.deriveKey(MNEMONIC, i));
            console2.log("TicketNFT pending withdrawal account", account);
            console2.log("  wei", ticket.pendingWithdrawal(account));
            console2.log("Marketplace pending withdrawal account", account);
            console2.log("  wei", market.pendingWithdrawal(account));
        }

        require(checkToken != 0, "No unredeemed ticket found");
        address owner = ticket.ownerOf(checkToken);
        uint256 ownerKey = _keyFor(owner);
        TicketNFT.TicketStatus status = _verifySeedTicket(ticket, checkToken, ownerKey);
        console2.log("verifyTicket token", checkToken);
        console2.log("verifyTicket enum (0 = VALID)", uint256(status));
        require(status == TicketNFT.TicketStatus.VALID, "Seed QR did not verify");
        require(sold1 + sold2 >= 6 && redeemedTokens >= 3 && unredeemedTokens >= 2, "Seed requirements missing");
        require(activeListings >= 1, "Seed has no active listing");
    }

    function _verifySeedTicket(TicketNFT ticket, uint256 tokenId, uint256 ownerKey)
        internal
        view
        returns (TicketNFT.TicketStatus)
    {
        uint256 eventId = ticket.ticketEventId(tokenId);
        uint64 expiry = uint64(block.timestamp + 1 hours);
        bytes32 nonce = keccak256(abi.encode("check", tokenId, block.timestamp));
        bytes32 domain = _domainSeparator(address(ticket));
        bytes32 structHash = keccak256(abi.encode(ticket.TICKET_TYPEHASH(), eventId, tokenId, expiry, nonce));
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", domain, structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(ownerKey, digest);
        TicketNFT.Ticket memory qr = TicketNFT.Ticket(eventId, tokenId, expiry, nonce);
        return ticket.verifyTicket(qr, abi.encodePacked(r, s, v));
    }

    function _domainSeparator(address verifyingContract) internal view returns (bytes32) {
        return keccak256(abi.encode(
            keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
            keccak256("Afterglow Fest Ticket"), keccak256("1"), block.chainid, verifyingContract
        ));
    }

    function _keyFor(address owner) internal view returns (uint256) {
        for (uint32 i = 2; i <= 4; ++i) {
            uint256 key = vm.deriveKey(MNEMONIC, i);
            if (vm.addr(key) == owner) return key;
        }
        revert("No Anvil attendee key for ticket owner");
    }
}
