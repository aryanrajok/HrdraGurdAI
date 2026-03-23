/**
 * Deploy AgentRegistry contract to Hedera Testnet
 * Usage: npx hardhat run scripts/deploy-agent-registry.ts --network hederaTestnet
 */

import { ethers } from "hardhat";

async function main() {
    const [deployer] = await ethers.getSigners();

    console.log("\n🤖 Deploying AgentRegistry to Hedera Testnet...");
    console.log("  Deployer:", deployer.address);

    const balance = await ethers.provider.getBalance(deployer.address);
    console.log("  Balance:", ethers.formatEther(balance), "HBAR\n");

    // Deploy AgentRegistry
    const Factory = await ethers.getContractFactory("AgentRegistry");
    const registry = await Factory.deploy();
    await registry.waitForDeployment();
    const registryAddress = await registry.getAddress();

    console.log("  ✅ AgentRegistry deployed at:", registryAddress);

    // Register the deployer as the first agent
    console.log("\n  📝 Registering deployer as first agent...");
    const tx = await registry.registerAgent(
        process.env.HEDERA_ACCOUNT_ID || "0.0.8000258",
        "HederGuard AI Primary",
        "token-risk"
    );
    await tx.wait();
    console.log("  ✅ Primary agent registered!");

    // Print summary
    console.log("\n  ── Summary ──────────────────────────────");
    console.log(`  AgentRegistry:   ${registryAddress}`);
    console.log(`  Owner/Agent:     ${deployer.address}`);
    console.log(`  Network:         Hedera Testnet (Chain ID 296)`);
    console.log(`\n  🔍 HashScan: https://hashscan.io/testnet/contract/${registryAddress}`);

    console.log("\n  📝 Add to backend/.env:");
    console.log(`  AGENT_REGISTRY_CONTRACT=${registryAddress}`);
    console.log("");
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
