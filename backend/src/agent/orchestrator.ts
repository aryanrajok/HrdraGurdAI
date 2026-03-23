/**
 * HederGuard AI – Agent Orchestrator
 * The autonomous decision-making layer that:
 * 1. Interprets natural language intent
 * 2. Decides which actions to take
 * 3. Executes the analysis pipeline
 * 4. Logs results to Hedera
 */
import OpenAI from 'openai';
import { v4 as uuid } from 'uuid';
import { HederaService } from '../services/hedera.js';
import { HCS10Service } from '../services/hcs10.js';
import { ContractService } from '../services/contract.js';
import { MultiAgentService, multiAgentInstance } from '../services/multi-agent.js';
import { RiskAnalysisEngine, type RiskVerdict } from './risk-engine.js';

// ─── Intent Classification ───────────────────────────────────
type Intent =
    | { type: 'analyze_token'; tokenId: string }
    | { type: 'explain_risk'; tokenId?: string }
    | { type: 'help' }
    | { type: 'status' }
    | { type: 'unknown'; rawMessage: string };

// ─── Conversation Context ────────────────────────────────────
interface ConversationContext {
    lastVerdict: RiskVerdict | null;
    lastTokenId: string | null;
    messageCount: number;
}

// ─── Agent Response ──────────────────────────────────────────
export interface AgentResponse {
    id: string;
    type: 'analysis' | 'explanation' | 'help' | 'status' | 'error' | 'thinking';
    message: string;
    verdict?: RiskVerdict;
    attestation?: {
        topicId: string;
        sequenceNumber: string;
        transactionId: string;
        hashscanUrl: string;
    };
    contractAttestation?: {
        txHash: string;
        contractAddress: string;
        hashscanUrl: string;
    };
    timestamp: string;
}

export class AgentOrchestrator {
    private openai: OpenAI;
    private riskEngine: RiskAnalysisEngine;
    private hedera: HederaService;
    private hcs10: HCS10Service | null;
    private contractService: ContractService;
    private multiAgentService: MultiAgentService;
    private conversations: Map<string, ConversationContext> = new Map();

    constructor(hedera: HederaService, hcs10: HCS10Service | null) {
        this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        this.riskEngine = new RiskAnalysisEngine();
        this.hedera = hedera;
        this.hcs10 = hcs10;
        this.contractService = new ContractService();
        this.multiAgentService = multiAgentInstance;
    }

    /**
     * Main entry point – process a user message
     */
    async processMessage(message: string, sessionId: string): Promise<AgentResponse> {
        const ctx = this.getOrCreateContext(sessionId);
        ctx.messageCount++;

        try {
            // ── Step 1: Classify Intent ──────────────────────────────
            const intent = await this.classifyIntent(message, ctx);

            // ── Step 2: Execute Based on Intent ──────────────────────
            switch (intent.type) {
                case 'analyze_token':
                    return await this.handleAnalyzeToken(intent.tokenId, ctx);

                case 'explain_risk':
                    return this.handleExplainRisk(intent.tokenId, ctx);

                case 'help':
                    return this.handleHelp();

                case 'status':
                    return this.handleStatus();

                case 'unknown':
                    return this.handleUnknown(intent.rawMessage, ctx);
            }
        } catch (err: any) {
            return {
                id: uuid(),
                type: 'error',
                message: `❌ Error processing request: ${err.message}`,
                timestamp: new Date().toISOString(),
            };
        }
    }

    // ─── Intent Classification (LLM-powered + regex fallback) ──

    private async classifyIntent(
        message: string,
        ctx: ConversationContext
    ): Promise<Intent> {
        const trimmed = message.trim();

        // Fast-path: direct token ID pattern (e.g. 0.0.12345)
        const tokenIdMatch = trimmed.match(/\b(0\.0\.\d{1,10})\b/);
        if (tokenIdMatch) {
            return { type: 'analyze_token', tokenId: tokenIdMatch[1] };
        }

        // Fast-path: help/status commands
        const lower = trimmed.toLowerCase();
        if (['help', '/help', 'what can you do', 'commands'].some(k => lower.includes(k))) {
            return { type: 'help' };
        }
        if (['status', '/status', 'agent status'].some(k => lower.includes(k))) {
            return { type: 'status' };
        }
        if (lower.includes('explain') || lower.includes('why') || lower.includes('detail')) {
            return { type: 'explain_risk', tokenId: ctx.lastTokenId || undefined };
        }

        // LLM-based intent classification for ambiguous messages
        try {
            const completion = await this.openai.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [
                    {
                        role: 'system',
                        content: `You are an intent classifier for HederGuard AI, a Hedera token risk analysis agent.
Classify the user message into one of these intents:
- "analyze_token" if the user wants to check/analyze a token (extract the token ID if present, format: 0.0.XXXXX)
- "explain_risk" if they want more details about a previous analysis
- "help" if they want to know what the agent can do
- "status" if they want to know the agent status
- "unknown" if you can't determine the intent

Respond ONLY in JSON: { "type": "...", "tokenId": "..." (optional) }`,
                    },
                    { role: 'user', content: trimmed },
                ],
                response_format: { type: 'json_object' },
                temperature: 0,
                max_tokens: 100,
            });

            const content = completion.choices[0]?.message?.content;
            if (content) {
                const parsed = JSON.parse(content);
                if (parsed.type === 'analyze_token' && parsed.tokenId) {
                    return { type: 'analyze_token', tokenId: parsed.tokenId };
                }
                if (parsed.type === 'explain_risk') {
                    return { type: 'explain_risk', tokenId: parsed.tokenId || ctx.lastTokenId || undefined };
                }
                if (parsed.type === 'help') return { type: 'help' };
                if (parsed.type === 'status') return { type: 'status' };
            }
        } catch {
            // Fall through to unknown
        }

        return { type: 'unknown', rawMessage: trimmed };
    }

    // ─── Action Handlers ───────────────────────────────────────

    private async handleAnalyzeToken(
        tokenId: string,
        ctx: ConversationContext
    ): Promise<AgentResponse> {
        // 1. Fetch on-chain data from Hedera Mirror Node
        const tokenInfo = await this.hedera.getTokenInfo(tokenId);
        const topHolders = await this.hedera.getTokenBalances(tokenId);

        // 2. Run autonomous risk analysis
        const verdict = await this.riskEngine.analyzeToken(tokenInfo, topHolders);

        // 3. Autonomously log verdict to HCS
        let attestation: AgentResponse['attestation'];
        let hcsSequence = 0;
        try {
            const receipt = await this.hedera.logVerdict({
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
                topicId: receipt.topicId,
                sequenceNumber: receipt.sequenceNumber,
                transactionId: receipt.transactionId,
                hashscanUrl: `${hashscanBase}/topic/${receipt.topicId}`,
            };
        } catch (err) {
            console.warn('⚠️  HCS attestation failed:', (err as Error).message);
        }

        // 4. Autonomously submit verdict to on-chain smart contract
        let contractAttestation: AgentResponse['contractAttestation'];
        try {
            const contractResult = await this.contractService.submitVerdict(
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
        } catch (err) {
            console.warn('⚠️  Contract attestation failed:', (err as Error).message);
        }

        // 5. Record verdict on multi-agent reputation registry
        try {
            await this.multiAgentService.recordVerdict(verdict.tokenId, verdict.overallScore);
        } catch (err) {
            console.warn('⚠️  Agent reputation update failed:', (err as Error).message);
        }

        // 6. Update conversation context
        ctx.lastVerdict = verdict;
        ctx.lastTokenId = tokenId;

        // 6. Build response
        const riskEmoji = {
            CRITICAL: '🚨',
            HIGH: '🔴',
            MEDIUM: '🟠',
            LOW: '🟡',
            SAFE: '🟢',
        }[verdict.riskLevel];

        let message = `${riskEmoji} **${verdict.tokenName}** (${verdict.tokenSymbol}) — Safety Score: **${verdict.overallScore}/100** [${verdict.riskLevel}]\n\n${verdict.summary}`;
        if (attestation) {
            message += `\n\n📜 HCS Attestation: [View on HashScan](${attestation.hashscanUrl})`;
        }
        if (contractAttestation) {
            message += `\n🔗 Smart Contract: [View TX on HashScan](${contractAttestation.hashscanUrl})`;
        }

        return {
            id: uuid(),
            type: 'analysis',
            message,
            verdict,
            attestation,
            contractAttestation,
            timestamp: new Date().toISOString(),
        };
    }

    private handleExplainRisk(
        tokenId: string | undefined,
        ctx: ConversationContext
    ): AgentResponse {
        if (!ctx.lastVerdict) {
            return {
                id: uuid(),
                type: 'explanation',
                message:
                    'I haven\'t analysed any token yet. Send me a Hedera token ID (e.g. `0.0.12345`) and I\'ll provide a detailed risk breakdown.',
                timestamp: new Date().toISOString(),
            };
        }

        const v = ctx.lastVerdict;
        const breakdown = v.factors
            .sort((a, b) => a.score - b.score)
            .map(
                (f) =>
                    `### ${f.name} — ${f.score}/100\n${f.reasoning}`
            )
            .join('\n\n');

        const recs = v.recommendations
            .map((r, i) => `${i + 1}. ${r}`)
            .join('\n');

        return {
            id: uuid(),
            type: 'explanation',
            message: `## Detailed Risk Breakdown for ${v.tokenName} (${v.tokenSymbol})\n\n${breakdown}\n\n## Recommendations\n${recs}`,
            verdict: v,
            timestamp: new Date().toISOString(),
        };
    }

    private handleHelp(): AgentResponse {
        return {
            id: uuid(),
            type: 'help',
            message: `# 🛡️ HederGuard AI – Token Risk Agent

I'm an **autonomous AI agent** that analyses the safety of Hedera tokens. Here's what I can do:

### Commands
- **Send a token ID** (e.g. \`0.0.4710435\`) — I'll fetch on-chain data, run a 10-factor risk analysis, and permanently log my verdict to the Hedera Consensus Service.
- **"explain"** or **"why"** — I'll show a detailed breakdown of my last analysis.
- **"status"** — Check my agent status and Hedera connectivity.

### How I Work
1. 🔍 I fetch real-time token data from the Hedera Mirror Node
2. 🧠 I run a weighted 10-factor risk scoring algorithm
3. 🤖 I use AI to generate nuanced summaries and recommendations
4. 📜 I autonomously log every verdict to HCS for immutable attestation
5. 🌐 I'm registered in the HOL Registry and reachable via HCS-10

I'm not a chatbot – I'm an autonomous decision-making agent. Try me!`,
            timestamp: new Date().toISOString(),
        };
    }

    private handleStatus(): AgentResponse {
        const topicId = this.hedera.getAttestationTopicId();
        const agentId = this.hcs10?.getAgentAccountId();
        const inboundTopic = this.hcs10?.getInboundTopicId();

        return {
            id: uuid(),
            type: 'status',
            message: `## 🛡️ Agent Status

| Property | Value |
|----------|-------|
| Agent Version | 1.0.0 |
| Hedera Network | ${process.env.HEDERA_NETWORK || 'testnet'} |
| Agent Account | ${agentId || 'Not registered'} |
| HCS Attestation Topic | ${topicId || 'Not configured'} |
| HCS-10 Inbound Topic | ${inboundTopic || 'Not configured'} |
| HOL Registry | ${agentId ? '✅ Registered' : '❌ Not registered'} |
| AI Model | gpt-4o-mini |
| Active Sessions | ${this.conversations.size} |`,
            timestamp: new Date().toISOString(),
        };
    }

    private handleUnknown(rawMessage: string, ctx: ConversationContext): AgentResponse {
        return {
            id: uuid(),
            type: 'help',
            message: `I'm HederGuard AI, a token risk analysis agent. I didn't quite understand that.\n\n**Try sending me a Hedera token ID** like \`0.0.4710435\` and I'll analyze its safety for you.\n\nType **help** to see everything I can do.`,
            timestamp: new Date().toISOString(),
        };
    }

    // ─── Context Management ────────────────────────────────────
    private getOrCreateContext(sessionId: string): ConversationContext {
        if (!this.conversations.has(sessionId)) {
            this.conversations.set(sessionId, {
                lastVerdict: null,
                lastTokenId: null,
                messageCount: 0,
            });
        }
        return this.conversations.get(sessionId)!;
    }
}
