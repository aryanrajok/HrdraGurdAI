import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

// Load env from backend/.env (shared credentials)
dotenv.config({ path: "../backend/.env" });

/**
 * Hedera DER-encoded ECDSA keys contain the raw 32-byte key
 * as the last 32 bytes (64 hex chars) of the DER encoding.
 * We extract just the raw key for ethers.js compatibility.
 */
function extractRawKey(derHex: string): string {
    // Remove any 0x prefix
    const hex = derHex.replace(/^0x/, "");

    // If it's already 64 chars (32 bytes), it's raw
    if (hex.length === 64) return `0x${hex}`;

    // DER-encoded ECDSA secp256k1 private key — raw key is last 32 bytes
    if (hex.length > 64) {
        return `0x${hex.slice(-64)}`;
    }

    return `0x${hex}`;
}

const HEDERA_PRIVATE_KEY = process.env.HEDERA_PRIVATE_KEY || "";
const deployerKey = HEDERA_PRIVATE_KEY ? extractRawKey(HEDERA_PRIVATE_KEY) : "";

const config: HardhatUserConfig = {
    solidity: {
        version: "0.8.24",
        settings: {
            optimizer: { enabled: true, runs: 200 },
            evmVersion: "shanghai",
        },
    },
    networks: {
        // Hedera Testnet via Hashio JSON-RPC relay
        hederaTestnet: {
            url: "https://testnet.hashio.io/api",
            chainId: 296,
            accounts: deployerKey ? [deployerKey] : [],
            timeout: 120_000, // Hedera can be slow
        },
        // Local for testing
        hardhat: {
            chainId: 31337,
        },
    },
    paths: {
        sources: "./contracts",
        tests: "./test",
        cache: "./cache",
        artifacts: "./artifacts",
    },
};

export default config;
