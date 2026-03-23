/**
 * HederGuard AI – Agent Route
 * Exposes agent metadata and analysis capabilities
 */
import { Router, type Request, type Response } from 'express';
import type { HCS10Service } from '../services/hcs10.js';
import type { HederaService } from '../services/hedera.js';
import { MultiAgentService, multiAgentInstance } from '../services/multi-agent.js';

export const agentRouter = Router();

const multiAgentService = multiAgentInstance;

// GET /api/agent – agent metadata (useful for HOL discovery)
agentRouter.get('/', (_req: Request, res: Response) => {
    const hcs10: HCS10Service | null = (_req as any).hcs10Service;

    return res.json({
        name: 'HederGuard AI – Token Risk Agent',
        version: '1.0.0',
        description:
            'Autonomous AI agent that analyses Hedera token safety. Produces 0–100 risk scores and logs immutable verdicts to HCS.',
        capabilities: [
            'analyze_token',
            'get_risk_score',
            'explain_risk',
        ],
        protocol: 'HCS-10',
        network: process.env.HEDERA_NETWORK || 'testnet',
        agentAccountId: hcs10?.getAgentAccountId() || null,
        inboundTopicId: hcs10?.getInboundTopicId() || null,
        outboundTopicId: hcs10?.getOutboundTopicId() || null,
        profileTopicId: hcs10?.getProfileTopicId() || null,
        registry: 'HOL Guarded Registry',
        endpoints: {
            chat: '/api/chat',
            stream: '/api/chat/stream',
            analyze: '/api/agent/analyze',
            health: '/api/health',
        },
    });
});

// GET /api/agent/list – list available agents for the selector
agentRouter.get('/list', async (_req: Request, res: Response) => {
    try {
        const agents = await multiAgentService.getAgents(0, 50);
        return res.json({
            agents: agents.map(a => ({
                address: a.address,
                hederaId: a.hederaId,
                name: a.name,
                specialty: a.specialty,
                active: a.active,
            })),
        });
    } catch (err: any) {
        return res.json({ agents: [] });
    }
});

// POST /api/agent/analyze – direct programmatic analysis endpoint
agentRouter.post('/analyze', async (req: Request, res: Response) => {
    try {
        const { tokenId, agentAddress } = req.body;
        if (!tokenId || typeof tokenId !== 'string') {
            return res.status(400).json({ error: 'tokenId is required' });
        }

        const hedera: HederaService = (req as any).hederaService;

        // Fetch on-chain data
        const tokenInfo = await hedera.getTokenInfo(tokenId);
        const topHolders = await hedera.getTokenBalances(tokenId);

        // Import risk engine inline to keep the route handler clean
        const { RiskAnalysisEngine } = await import('../agent/risk-engine.js');
        const engine = new RiskAnalysisEngine();
        const verdict = await engine.analyzeToken(tokenInfo, topHolders);

        // Log to HCS
        let attestation = null;
        let hcsSequence = 0;
        try {
            const receipt = await hedera.logVerdict({
                tokenId: verdict.tokenId,
                score: verdict.overallScore,
                riskLevel: verdict.riskLevel,
                summary: verdict.summary,
                timestamp: verdict.analysisTimestamp,
                agentVersion: verdict.agentVersion,
            });

            hcsSequence = parseInt(receipt.sequenceNumber, 10) || 0;

            const network = process.env.HEDERA_NETWORK || 'testnet';
            const hashscanBase = network === 'mainnet'
                ? 'https://hashscan.io/mainnet'
                : 'https://hashscan.io/testnet';

            attestation = {
                ...receipt,
                hashscanUrl: `${hashscanBase}/topic/${receipt.topicId}`,
            };
        } catch {
            // Non-blocking
        }

        // Log to smart contract
        let contractAttestation = null;
        try {
            const { ContractService } = await import('../services/contract.js');
            const contractService = new ContractService();
            const contractResult = await contractService.submitVerdict(
                verdict.tokenId,
                verdict.overallScore,
                verdict.riskLevel,
                verdict.summary,
                hcsSequence
            );
            if (contractResult) {
                contractAttestation = {
                    txHash: contractResult.txHash,
                    contractAddress: contractResult.contractAddress,
                    hashscanUrl: `https://hashscan.io/testnet/transaction/${contractResult.txHash}`,
                };
            }
        } catch {
            // Non-blocking
        }

        // ── Update agent stats (verdict count + reputation boost) ──
        let agentUpdate = null;
        try {
            const result = await multiAgentService.recordAgentVerdict(
                agentAddress || null,
                verdict.tokenId,
                verdict.overallScore
            );
            agentUpdate = result;
        } catch {
            // Non-blocking
        }

        return res.json({ verdict, attestation, contractAttestation, agentUpdate });
    } catch (err: any) {
        console.error('Analysis error:', err);
        return res.status(500).json({ error: err.message });
    }
});

