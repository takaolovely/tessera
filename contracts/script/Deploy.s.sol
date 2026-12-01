// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {PayeeRegistry8004} from "../src/PayeeRegistry8004.sol";
import {PayeeGuardRail} from "../src/PayeeGuardRail.sol";

contract DeployScript is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);
        address tusd8 = vm.envAddress("TUSD8_ADDRESS");

        vm.startBroadcast(deployerKey);

        PayeeRegistry8004 registry = new PayeeRegistry8004();
        PayeeGuardRail guardRail = new PayeeGuardRail(tusd8, address(registry));

        uint256 payeeId = registry.registerPayee(
            "acme-studio",
            deployer,
            "data:application/json,{\"name\":\"Acme Studio Ltd\",\"verified\":true,\"track\":\"ConfirmationOfPayee\"}"
        );

        vm.stopBroadcast();

        console2.log("Deployer:", deployer);
        console2.log("PayeeRegistry8004:", address(registry));
        console2.log("PayeeGuardRail:", address(guardRail));
        console2.log("Seeded acme-studio payeeId:", payeeId);
    }
}