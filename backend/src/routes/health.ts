/**
 * HederGuard AI – Health Route
 */
import { Router, type Request, type Response } from 'express';

export const healthRouter = Router();

healthRouter.get('/', (_req: Request, res: Response) => {
    return res.json({
        status: 'ok',
        service: 'hederguard-ai',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        hedera: {
            network: process.env.HEDERA_NETWORK || 'testnet',
            accountConfigured: !!process.env.HEDERA_ACCOUNT_ID,
            attestationTopic: process.env.HCS_ATTESTATION_TOPIC_ID || null,
        },
        agent: {
            registered: !!process.env.AGENT_ACCOUNT_ID,
            accountId: process.env.AGENT_ACCOUNT_ID || null,
        },
    });
});
