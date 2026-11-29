// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {TicketNFT} from "../src/TicketNFT.sol";
import {ResaleMarketplace} from "../src/ResaleMarketplace.sol";

contract Seed is Script {
    uint256 constant ADMIN_KEY = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;
    uint256 constant GATE_KEY = 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d;
    string constant MNEMONIC = "test test test test test test test test test test test junk";

    function run() external {
        require(block.chainid == 31337, "Seed is local Anvil only");
        string memory dep = vm.readFile("../web/src/contracts/deployments/anvil.json");
        TicketNFT ticket = TicketNFT(vm.parseJsonAddress(dep, ".ticketNFT"));
        ResaleMarketplace market = ResaleMarketplace(vm.parseJsonAddress(dep, ".resaleMarketplace"));
        (uint256 e1, uint256 e2) = _events(ticket);
        uint256[6] memory ids = _purchases(ticket, e1, e2);
        _marketActivity(ticket, market, ids);
        _redeemThree(ticket, ids);
        _print(ticket, market, e1, e2, ids);
    }

    function _events(TicketNFT ticket) internal returns (uint256 e1, uint256 e2) {
        address organiser = vm.addr(ADMIN_KEY);
        vm.startBroadcast(ADMIN_KEY);
        e1 = ticket.createEvent("Aurora Nights", 0.02 ether, 20, block.timestamp + 30 days, 15_000, 1_000, organiser);
        e2 = ticket.createEvent("Afterglow Garden", 0.05 ether, 12, block.timestamp + 45 days, 12_000, 750, organiser);
        vm.stopBroadcast();
    }

    function _purchases(TicketNFT ticket, uint256 e1, uint256 e2) internal returns (uint256[6] memory ids) {
        for (uint256 i; i < 6; ++i) {
            uint256 key = vm.deriveKey(MNEMONIC, uint32(2 + i % 3));
            vm.startBroadcast(key);
            ids[i] = ticket.buyTicket{value: i < 4 ? 0.02 ether : 0.05 ether}(i < 4 ? e1 : e2);
            vm.stopBroadcast();
        }
    }

    function _marketActivity(TicketNFT ticket, ResaleMarketplace market, uint256[6] memory ids) internal {
        uint256 a2 = vm.deriveKey(MNEMONIC, 2);
        uint256 a3 = vm.deriveKey(MNEMONIC, 3);
        uint256 a4 = vm.deriveKey(MNEMONIC, 4);
        vm.startBroadcast(a2); ticket.approve(address(market), ids[0]); market.list(ids[0], 0.025 ether); vm.stopBroadcast();
        vm.startBroadcast(a3); ticket.approve(address(market), ids[1]); market.list(ids[1], 0.025 ether); vm.stopBroadcast();
        vm.startBroadcast(a4); market.buy{value: 0.025 ether}(ids[0]); vm.stopBroadcast();
        vm.startBroadcast(a4); ticket.approve(address(market), ids[5]); market.list(ids[5], 0.055 ether); vm.stopBroadcast();
    }

    function _redeemThree(TicketNFT ticket, uint256[6] memory ids) internal {
        uint64 expiry = uint64(block.timestamp + 1 hours);
        for (uint256 i; i < 3; ++i) {
            _redeem(ticket, ids[i + 2], vm.deriveKey(MNEMONIC, uint32(2 + (i + 2) % 3)), expiry);
        }
    }

    function _redeem(TicketNFT ticket, uint256 tokenId, uint256 signerKey, uint64 expiry) internal {
        uint256 eventId = ticket.ticketEventId(tokenId);
        bytes32 nonce = keccak256(abi.encode("seed", tokenId));
        bytes32 domain = keccak256(abi.encode(
            keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
            keccak256("Afterglow Fest Ticket"), keccak256("1"), block.chainid, address(ticket)
        ));
        bytes32 sh = keccak256(abi.encode(ticket.TICKET_TYPEHASH(), eventId, tokenId, expiry, nonce));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerKey, keccak256(abi.encodePacked("\x19\x01", domain, sh)));
        TicketNFT.Ticket memory t = TicketNFT.Ticket(eventId, tokenId, expiry, nonce);
        vm.startBroadcast(GATE_KEY); ticket.redeem(t, abi.encodePacked(r, s, v)); vm.stopBroadcast();
    }

    function _print(TicketNFT ticket, ResaleMarketplace market, uint256 e1, uint256 e2, uint256[6] memory ids) internal view {
        console2.log("SEED SUMMARY | role/account | token ids | addresses");
        console2.log("events", e1, e2);
        console2.log("organiser/admin", vm.addr(ADMIN_KEY));
        console2.log("gate operator", vm.addr(GATE_KEY));
        console2.log("attendee 2", vm.addr(vm.deriveKey(MNEMONIC, 2))); console2.log("tokens", ids[0], ids[3]);
        console2.log("attendee 3", vm.addr(vm.deriveKey(MNEMONIC, 3))); console2.log("tokens", ids[1], ids[4]);
        console2.log("attendee 4", vm.addr(vm.deriveKey(MNEMONIC, 4))); console2.log("tokens", ids[2], ids[5]);
        console2.log("TicketNFT", address(ticket));
        console2.log("ResaleMarketplace", address(market));
    }
}
