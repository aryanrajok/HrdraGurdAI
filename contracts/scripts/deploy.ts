import { ethers } from "hardhat";

async function main() {
    console.log("\n  ╔══════════════════════════════════════════════╗");
    console.log("  ║  🛡️  HederGuard AI – Contract Deployment      ║");
    console.log("  ║  Network: Hedera Testnet (Chain ID 296)       ║");
    console.log("  ╚══════════════════════════════════════════════╝\n");

    const [deployer] = await ethers.getSigners();
    console.log("  Deployer:", deployer.address);

    const balance = await ethers.provider.getBalance(deployer.address);
    console.log("  Balance :", ethers.formatEther(balance), "HBAR\n");

    // Deploy TokenRiskRegistry
    console.log("  📦 Deploying TokenRiskRegistry...");
    const Factory = await ethers.getContractFactory("TokenRiskRegistry");
    const registry = await Factory.deploy();
    await registry.waitForDeployment();

    const contractAddress = await registry.getAddress();
    console.log("  ✅ TokenRiskRegistry deployed at:", contractAddress);

    // Verify agent is set
    const agent = await registry.agent();
    console.log("  🤖 Agent (owner):", agent);
    console.log("\n  ────────────────────────────────────────────────");
    console.log("  📋 Add this to your backend/.env file:\n");
    console.log(`  RISK_REGISTRY_CONTRACT=${contractAddress}`);
    console.log(`  HEDERA_TESTNET_RPC=https://testnet.hashio.io/api`);
    console.log("\n  ────────────────────────────────────────────────");

    // Verify on HashScan
    console.log(`\n  🔍 View on HashScan:`);
    console.log(`  https://hashscan.io/testnet/contract/${contractAddress}`);
    console.log("");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("Deployment failed:", error);
        process.exit(1);
    });
