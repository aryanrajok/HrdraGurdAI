/**
 * HederGuard AI – Multi-Agent Network API Routes
 *
 * GET   /api/network/stats          – Network-wide statistics
 * GET   /api/network/agents         – List all registered agents
 * GET   /api/network/agents/:addr   – Single agent profile
 * GET   /api/network/tokenomics     – GUARD token info + economy stats
 * POST  /api/network/register       – Register a new agent
 * POST  /api/network/endorse        – Endorse another agent
 * POST  /api/network/delegate       – Delegate a scan to another agent
 */
import { Router } from 'express';
import { MultiAgentService, multiAgentInstance } from '../services/multi-agent.js';

const router = Router();
const multiAgentService = multiAgentInstance;

// ─── Sanitize raw EVM/Solidity errors for the frontend ───
function sanitizeError(msg: string): string {
    if (!msg) return 'An unknown error occurred.';
    if (msg.includes('already registered') || msg.includes('Agent already')) return 'This agent is already registered on-chain. Each wallet address can only register once.';
    if (msg.includes('transaction execution reverted') || msg.includes('CALL_EXCEPTION')) return 'Smart contract transaction reverted. The wallet may already be registered, or the contract rejected this call.';
    if (msg.includes('insufficient funds') || msg.includes('INSUFFICIENT')) return 'Insufficient HBAR in the backend wallet. Fund the testnet account via the Hedera faucet.';
    if (msg.includes('ECONNREFUSED') || msg.includes('timeout')) return 'Cannot reach the Hedera network. Check your connection.';
    // Truncate long raw errors
    if (msg.length > 150) return msg.slice(0, 140).replace(/[\{"\[].*/g, '').trim() + '…';
    return msg;
}

// ─── Network Statistics ──────────────────────────────────
router.get('/stats', async (_req, res) => {
    try {
        const stats = await multiAgentService.getNetworkStats();
        const contractInfo = multiAgentService.getContractInfo();

        return res.json({
            ...stats,
            contract: contractInfo,
            guardToken: process.env.GUARD_TOKEN_ID || null,
            architecture: {
                description: 'Multi-agent collaboration network on Hedera',
                capabilities: [
                    'Agent registration & reputation scoring',
                    'Agent-to-agent endorsements & attestation',
                    'Delegated deep scans ("hiring" specialist agents)',
                    'Risk intelligence feed subscriptions',
                    'GUARD token for scan fees & staking',
                    'Dispute resolution with reputation slashing',
                ],
                hederaServices: [
                    'HCS – Immutable verdict attestation logs',
                    'HCS-10 – Agent-to-agent messaging protocol',
                    'HTS – GUARD fungible token creation & transfers',
                    'Smart Contract – TokenRiskRegistry + AgentRegistry',
                    'Mirror Node – Token metadata & balance queries',
                    'EVM – Contract execution via Hashio JSON-RPC',
                ],
            },
        });
    } catch (err: any) {
        return res.status(500).json({ error: err.message });
    }
});

// ─── List Agents ─────────────────────────────────────────
router.get('/agents', async (req, res) => {
    try {
        const offset = parseInt(req.query.offset as string) || 0;
        const limit = parseInt(req.query.limit as string) || 20;
        const agents = await multiAgentService.getAgents(offset, limit);
        return res.json({ agents, total: agents.length });
    } catch (err: any) {
        return res.status(500).json({ error: err.message });
    }
});

// ─── Single Agent Profile ────────────────────────────────
router.get('/agents/:address', async (req, res) => {
    try {
        const agent = await multiAgentService.getAgentProfile(req.params.address);
        if (!agent) return res.status(404).json({ error: 'Agent not found' });
        return res.json(agent);
    } catch (err: any) {
        return res.status(500).json({ error: err.message });
    }
});

// ─── Tokenomics / Economy ────────────────────────────────
router.get('/tokenomics', async (_req, res) => {
    try {
        const guardTokenId = process.env.GUARD_TOKEN_ID;
        const stats = await multiAgentService.getNetworkStats();

        return res.json({
            token: {
                id: guardTokenId || 'not-deployed',
                symbol: 'GUARD',
                name: 'HederGuard AI Token',
                decimals: 2,
                maxSupply: '100,000,000.00',
                hashscanUrl: guardTokenId
                    ? `https://hashscan.io/testnet/token/${guardTokenId}`
                    : null,
            },
            economy: {
                scanFee: '1.00 GUARD per analysis',
                endorsementReward: '5.00 GUARD per endorsement',
                delegationMinFee: '0.5 HBAR per delegated scan',
                reputationStake: '100.00 GUARD to register agent',
                slashPenalty: '50.00 GUARD per upheld dispute',
            },
            allocation: {
                agentRewards: '40% – 4,000,000 GUARD',
                scanFeePool: '20% – 2,000,000 GUARD',
                communityReports: '20% – 2,000,000 GUARD',
                stakingReserve: '10% – 1,000,000 GUARD',
                development: '10% – 1,000,000 GUARD',
            },
            ecosystemImpact: {
                tpsContribution: 'Each scan → 3+ transactions (HCS + EVM + optional HTS)',
                accountCreation: 'New agents create Hedera accounts on registration',
                networkActivity: `${stats.totalAgents} agents, ${stats.totalDelegations} delegations`,
                hederaServicesUsed: 7,
            },
        });
    } catch (err: any) {
        return res.status(500).json({ error: err.message });
    }
});

// ─── Register a new agent ────────────────────────────────
router.post('/register', async (req, res) => {
    try {
        const { name, specialty, hederaId } = req.body;
        if (!name || !specialty || !hederaId) {
            return res.status(400).json({ error: 'Missing required fields: name, specialty, hederaId' });
        }
        if (!/^0\.0\.\d+$/.test(hederaId)) {
            return res.status(400).json({ error: 'Invalid Hedera account ID format (use 0.0.XXXXX)' });
        }
        const result = await multiAgentService.registerAgent(hederaId, name, specialty);
        if (!result.success) {
            return res.status(500).json({ error: sanitizeError(result.error || 'Registration failed') });
        }
        return res.json({ success: true, txHash: result.txHash, message: `Agent "${name}" registered successfully` });
    } catch (err: any) {
        return res.status(500).json({ error: sanitizeError(err.message) });
    }
});

// ─── Endorse an agent ────────────────────────────────────
router.post('/endorse', async (req, res) => {
    try {
        const { targetAddress, reason } = req.body;
        if (!targetAddress || !reason) {
            return res.status(400).json({ error: 'Missing required fields: targetAddress, reason' });
        }
        const result = await multiAgentService.endorseAgent(targetAddress, reason);
        if (!result.success) {
            return res.status(500).json({ error: sanitizeError(result.error || 'Endorsement failed') });
        }
        return res.json({ success: true, txHash: result.txHash, message: 'Agent endorsed successfully' });
    } catch (err: any) {
        return res.status(500).json({ error: sanitizeError(err.message) });
    }
});

// ─── Delegate a scan ─────────────────────────────────────
router.post('/delegate', async (req, res) => {
    try {
        const { delegateAddress, tokenId } = req.body;
        if (!delegateAddress || !tokenId) {
            return res.status(400).json({ error: 'Missing required fields: delegateAddress, tokenId' });
        }
        const result = await multiAgentService.delegateScan(delegateAddress, tokenId);
        if (!result.success) {
            return res.status(500).json({ error: sanitizeError(result.error || 'Delegation failed') });
        }
        return res.json({ success: true, txHash: result.txHash, message: `Scan of ${tokenId} delegated successfully` });
    } catch (err: any) {
        return res.status(500).json({ error: sanitizeError(err.message) });
    }
});

export default router;
