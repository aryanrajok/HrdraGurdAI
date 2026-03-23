/**
 * HederGuard AI – HCS-10 Route
 * Exposes HCS-10 protocol endpoints for external agent interaction
 */
import { Router, type Request, type Response } from 'express';
import type { HCS10Service } from '../services/hcs10.js';
import type { AgentOrchestrator } from '../agent/orchestrator.js';

export const hcs10Router = Router();

// GET /api/hcs10/info – agent discovery info for HCS-10 protocol
hcs10Router.get('/info', (req: Request, res: Response) => {
    const hcs10: HCS10Service | null = (req as any).hcs10Service;

    return res.json({
        protocol: 'HCS-10',
        version: '1.0',
        agent: {
            name: 'HederGuard AI – Token Risk Agent',
            accountId: hcs10?.getAgentAccountId() || null,
            inboundTopicId: hcs10?.getInboundTopicId() || null,
            outboundTopicId: hcs10?.getOutboundTopicId() || null,
            profileTopicId: hcs10?.getProfileTopicId() || null,
        },
        capabilities: ['analyze_token', 'get_risk_score', 'explain_risk'],
        messageFormat: {
            analyze: {
                type: 'analyze_request',
                tokenId: '0.0.XXXXX',
            },
        },
    });
});

// POST /api/hcs10/message – HTTP-based message endpoint
// This allows external agents to invoke our agent without needing
// to set up a full HCS-10 connection (useful for hackathon demos)
hcs10Router.post('/message', async (req: Request, res: Response) => {
    try {
        const { message, senderAccountId } = req.body;

        if (!message) {
            return res.status(400).json({ error: 'message is required' });
        }

        const orchestrator: AgentOrchestrator = (req as any).orchestrator;
        const sessionId = `hcs10-${senderAccountId || 'external-' + Date.now()}`;

        const response = await orchestrator.processMessage(message, sessionId);
        return res.json(response);
    } catch (err: any) {
        return res.status(500).json({ error: err.message });
    }
});
