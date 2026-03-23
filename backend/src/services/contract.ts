/**
 * HederGuard AI – Smart Contract Service
 * Interacts with the TokenRiskRegistry contract on Hedera Testnet EVM
 */
import { ethers } from 'ethers';

// Minimal ABI for the TokenRiskRegistry contract
const REGISTRY_ABI = [
    "function submitVerdict(string calldata tokenId, uint8 score, uint8 riskLevel, string calldata summary, uint64 hcsSequence) external",
    "function getVerdict(string calldata tokenId) external view returns (uint8 score, uint8 riskLevel, string summary, uint256 timestamp, uint64 hcsSequence)",
    "function getScore(string calldata tokenId) external view returns (uint8)",
    "function isAnalyzed(string calldata tokenId) external view returns (bool)",
    "function totalVerdicts() external view returns (uint256)",
    "function getAnalyzedTokenCount() external view returns (uint256)",
    "function agent() external view returns (address)",
    "event VerdictSubmitted(string indexed tokenIdHash, string tokenId, uint8 score, uint8 riskLevel, string summary, uint256 timestamp, uint64 hcsSequence)",
];

// Map risk level string → contract enum value
const RISK_LEVEL_MAP: Record<string, number> = {
    CRITICAL: 0,
    HIGH: 1,
    MEDIUM: 2,
    LOW: 3,
    SAFE: 4,
};

/**
 * Extract raw 32-byte key from Hedera DER-encoded ECDSA key
 */
function extractRawKey(derHex: string): string {
    const hex = derHex.replace(/^0x/, '');
    if (hex.length === 64) return `0x${hex}`;
    if (hex.length > 64) return `0x${hex.slice(-64)}`;
    return `0x${hex}`;
}

export class ContractService {
    private provider: ethers.JsonRpcProvider;
    private wallet: ethers.Wallet;
    private registry: ethers.Contract;
    private contractAddress: string;
    private enabled: boolean;

    constructor() {
        const rpc = process.env.HEDERA_TESTNET_RPC || 'https://testnet.hashio.io/api';
        const contractAddr = process.env.RISK_REGISTRY_CONTRACT;
        const privateKey = process.env.HEDERA_PRIVATE_KEY;

        if (!contractAddr || !privateKey) {
            this.enabled = false;
            this.contractAddress = '';
            this.provider = null as any;
            this.wallet = null as any;
            this.registry = null as any;
            console.warn('⚠️  Contract service disabled: RISK_REGISTRY_CONTRACT or HEDERA_PRIVATE_KEY not set');
            return;
        }

        this.enabled = true;
        this.contractAddress = contractAddr;
        this.provider = new ethers.JsonRpcProvider(rpc, undefined, {
            batchMaxCount: 1, // Hedera doesn't support batch RPC
        });
        this.wallet = new ethers.Wallet(extractRawKey(privateKey), this.provider);
        this.registry = new ethers.Contract(contractAddr, REGISTRY_ABI, this.wallet);
    }

    /**
     * Submit a risk verdict to the on-chain registry.
     * Called after each token analysis + HCS attestation.
     */
    async submitVerdict(
        tokenId: string,
        score: number,
        riskLevel: string,
        summary: string,
        hcsSequence: number = 0
    ): Promise<{ txHash: string; contractAddress: string } | null> {
        if (!this.enabled) {
            console.warn('⚠️  Skipping contract submission – service not enabled');
            return null;
        }

        try {
            const riskLevelEnum = RISK_LEVEL_MAP[riskLevel] ?? 2; // default MEDIUM
            const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
            // Truncate summary to avoid gas issues (max ~200 chars on-chain)
            const shortSummary = summary.length > 200 ? summary.slice(0, 197) + '...' : summary;

            console.log(`📜 Submitting verdict to contract for ${tokenId} (score: ${clampedScore})...`);

            const tx = await this.registry.submitVerdict(
                tokenId,
                clampedScore,
                riskLevelEnum,
                shortSummary,
                hcsSequence,
                {
                    gasLimit: 400_000, // Hedera gas limit
                }
            );

            const receipt = await tx.wait();
            const txHash = receipt?.hash || tx.hash;

            console.log(`✅ Contract verdict recorded – TX: ${txHash}`);

            return {
                txHash,
                contractAddress: this.contractAddress,
            };
        } catch (err) {
            console.error('⚠️  Contract submission failed:', (err as Error).message);
            return null;
        }
    }

    /**
     * Query the on-chain score for a token.
     */
    async getScore(tokenId: string): Promise<number | null> {
        if (!this.enabled) return null;
        try {
            const analyzed = await this.registry.isAnalyzed(tokenId);
            if (!analyzed) return null;
            const score = await this.registry.getScore(tokenId);
            return Number(score);
        } catch {
            return null;
        }
    }

    /**
     * Check if a token has been analyzed on-chain.
     */
    async isAnalyzed(tokenId: string): Promise<boolean> {
        if (!this.enabled) return false;
        try {
            return await this.registry.isAnalyzed(tokenId);
        } catch {
            return false;
        }
    }

    /**
     * Get total verdicts submitted on-chain.
     */
    async getTotalVerdicts(): Promise<number> {
        if (!this.enabled) return 0;
        try {
            const total = await this.registry.totalVerdicts();
            return Number(total);
        } catch {
            return 0;
        }
    }

    /**
     * Get contract address + HashScan link.
     */
    getContractInfo(): { address: string; hashscanUrl: string } | null {
        if (!this.enabled) return null;
        return {
            address: this.contractAddress,
            hashscanUrl: `https://hashscan.io/testnet/contract/${this.contractAddress}`,
        };
    }

    isEnabled(): boolean {
        return this.enabled;
    }
}
