// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {TicketNFT} from "../src/TicketNFT.sol";
import {ResaleMarketplace} from "../src/ResaleMarketplace.sol";

contract Deploy is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address admin = vm.envOr("ORGANISER_ADDRESS", vm.addr(deployerKey));
        address operator = vm.envOr("GATE_OPERATOR_ADDRESS", vm.addr(vm.envOr("GATE_OPERATOR_PRIVATE_KEY", deployerKey)));
        string memory network = vm.envOr("NETWORK_NAME", string("anvil"));
        require(admin == vm.addr(deployerKey), "PRIVATE_KEY must belong to organiser");
        vm.startBroadcast(deployerKey);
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
