// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {TicketNFT} from "../src/TicketNFT.sol";
import {ResaleMarketplace} from "../src/ResaleMarketplace.sol";

contract Deploy is Script {
    uint256 private constant ANVIL_TEST_KEY = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;

    function run() external {
        address admin = vm.envOr("ORGANISER_ADDRESS", address(0));
        address operator = vm.envOr("GATE_OPERATOR_ADDRESS", address(0));
        string memory network = vm.envOr("NETWORK_NAME", string("anvil"));
        if (block.chainid == 31337) {
            address broadcaster = vm.addr(ANVIL_TEST_KEY);
            if (admin == address(0)) admin = broadcaster;
            if (operator == address(0)) operator = broadcaster;
            require(admin == broadcaster, "Anvil organiser must be account 0");
            vm.startBroadcast(ANVIL_TEST_KEY);
        } else {
            require(admin != address(0) && operator != address(0), "organiser and operator addresses required");
            vm.startBroadcast();
            (, address broadcaster,) = vm.readCallers();
            require(admin == broadcaster, "organiser must match keystore account");
        }
        TicketNFT ticket = new TicketNFT(admin);
        ResaleMarketplace market = new ResaleMarketplace(address(ticket));
        ticket.setMarketplace(address(market));
        ticket.grantGateOperator(operator);
        vm.stopBroadcast();
        string memory path = string.concat("../web/src/contracts/deployments/", network, ".json");
        string memory json = vm.serializeUint("deployment", "chainId", block.chainid);
        json = vm.serializeAddress("deployment", "ticketNFT", address(ticket));
        json = vm.serializeAddress("deployment", "resaleMarketplace", address(market));
        // The script simulates before broadcasting; the CREATE tx is included in the next block.
        json = vm.serializeUint("deployment", "deployBlockNumber", block.number + 1);
        vm.writeJson(json, path);
        console2.log("Deployment written:", path);
        console2.log("TicketNFT:", address(ticket));
        console2.log("ResaleMarketplace:", address(market));
    }
}
