/**
 * HederGuard AI – Express API Server
 * Main entry point for the backend
 */
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { chatRouter } from './routes/chat.js';
import { agentRouter } from './routes/agent.js';
import { healthRouter } from './routes/health.js';
import { hcs10Router } from './routes/hcs10.js';
import portfolioRouter from './routes/portfolio.js';
import historyRouter from './routes/history.js';
import networkRouter from './routes/network.js';
import { HederaService } from './services/hedera.js';
import { AgentOrchestrator } from './agent/orchestrator.js';
import { HCS10Service } from './services/hcs10.js';

const PORT = process.env.PORT || 4000;
const app = express();

// ─── Middleware ──────────────────────────────────────────────
app.use(cors({ origin: [process.env.FRONTEND_URL || 'http://localhost:3000', 'http://localhost:3001', 'http://localhost:3000'] }));
app.use(express.json());

// ─── Boot services ──────────────────────────────────────────
const hederaService = new HederaService();
let hcs10Service: HCS10Service | null = null;

try {
    hcs10Service = new HCS10Service();
    console.log('✅ HCS-10 service initialised');
} catch (err) {
    console.warn('⚠️  HCS-10 service not initialised (agent may not be registered yet):', (err as Error).message);
}

const orchestrator = new AgentOrchestrator(hederaService, hcs10Service);

// ─── Attach shared services to request context ──────────────
app.use((req, _res, next) => {
    (req as any).hederaService = hederaService;
    (req as any).hcs10Service = hcs10Service;
    (req as any).orchestrator = orchestrator;
    next();
});

// ─── Routes ─────────────────────────────────────────────────
app.use('/api/health', healthRouter);
app.use('/api/chat', chatRouter);
app.use('/api/agent', agentRouter);
app.use('/api/hcs10', hcs10Router);
app.use('/api/portfolio', portfolioRouter);
app.use('/api/history', historyRouter);
app.use('/api/network', networkRouter);

// ─── Start ──────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`
  ╔══════════════════════════════════════════╗
  ║   🛡️  HederGuard AI Backend              ║
  ║   Listening on http://localhost:${PORT}     ║
  ╚══════════════════════════════════════════╝
  `);

    // Start HCS-10 inbound message polling if agent is registered
    if (hcs10Service) {
        hcs10Service.startPolling(orchestrator).catch(err => {
            console.warn('⚠️  HCS-10 polling not started:', err.message);
        });
    }
});

export default app;
