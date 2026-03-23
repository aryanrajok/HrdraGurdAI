/**
 * HederGuard AI – Chat Route
 * Handles user chat messages – the primary UI interaction endpoint
 */
import { Router, type Request, type Response } from 'express';
import type { AgentOrchestrator } from '../agent/orchestrator.js';

export const chatRouter = Router();

chatRouter.post('/', async (req: Request, res: Response) => {
    try {
        const { message, sessionId } = req.body;

        if (!message || typeof message !== 'string') {
            return res.status(400).json({ error: 'Message is required' });
        }

        const orchestrator: AgentOrchestrator = (req as any).orchestrator;
        const response = await orchestrator.processMessage(
            message,
            sessionId || 'default-session'
        );

        return res.json(response);
    } catch (err: any) {
        console.error('Chat error:', err);
        return res.status(500).json({ error: err.message });
    }
});

/**
 * SSE streaming endpoint for real-time analysis updates
 */
chatRouter.get('/stream', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const { message, sessionId } = req.query as { message: string; sessionId: string };

    if (!message) {
        res.write(`data: ${JSON.stringify({ type: 'error', message: 'No message provided' })}\n\n`);
        return res.end();
    }

    // Send "thinking" event
    res.write(
        `data: ${JSON.stringify({ type: 'thinking', message: '🔍 Fetching on-chain data...' })}\n\n`
    );

    const orchestrator: AgentOrchestrator = (req as any).orchestrator;

    try {
        const response = await orchestrator.processMessage(message, sessionId || 'default-session');
        res.write(`data: ${JSON.stringify(response)}\n\n`);
    } catch (err: any) {
        res.write(
            `data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`
        );
    }

    res.end();
});
