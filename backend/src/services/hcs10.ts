/**
 * HederGuard AI – HCS-10 Service
 * Manages agent identity, HOL Registry integration, and HCS-10 messaging
 */
import {
    HCS10Client,
    AgentBuilder,
    AIAgentCapability,
} from '@hashgraphonline/standards-sdk';
import type { AgentOrchestrator } from '../agent/orchestrator.js';

export class HCS10Service {
    private client: HCS10Client;
    private inboundTopicId: string | null;
    private outboundTopicId: string | null;
    private profileTopicId: string | null;
    private agentAccountId: string | null;
    private pollingInterval: ReturnType<typeof setInterval> | null = null;

    constructor() {
        const operatorId = process.env.HEDERA_ACCOUNT_ID;
        const operatorKey = process.env.HEDERA_PRIVATE_KEY;
        const network = (process.env.HEDERA_NETWORK || 'testnet') as 'testnet' | 'mainnet';

        if (!operatorId || !operatorKey) {
            throw new Error('HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY required for HCS-10');
        }

        this.client = new HCS10Client({
            network,
            operatorId,
            operatorPrivateKey: operatorKey,
            logLevel: 'info',
            prettyPrint: true,
            guardedRegistryBaseUrl: process.env.REGISTRY_URL || 'https://moonscape.tech',
        });

        this.agentAccountId = process.env.AGENT_ACCOUNT_ID || null;
        this.inboundTopicId = process.env.AGENT_INBOUND_TOPIC_ID || null;
        this.outboundTopicId = process.env.AGENT_OUTBOUND_TOPIC_ID || null;
        this.profileTopicId = process.env.AGENT_PROFILE_TOPIC_ID || null;
    }

    /**
     * Create and register the agent with the HOL guarded registry.
     * Run once via `npm run register-agent`.
     */
    async createAndRegister(): Promise<{
        accountId: string;
        privateKey: string;
        inboundTopicId: string;
        outboundTopicId: string;
        profileTopicId: string;
    }> {
        const agentBuilder = new AgentBuilder()
            .setName('HederGuard AI – Token Risk Agent')
            .setDescription(
                'Autonomous AI agent that analyses Hedera token safety. Produces 0–100 risk scores and logs immutable verdicts to HCS.'
            )
            .setAgentType('autonomous')
            .setCapabilities([
                AIAgentCapability.TEXT_GENERATION,
                AIAgentCapability.KNOWLEDGE_RETRIEVAL,
            ])
            .setModel('gpt-4o-mini')
            .setNetwork((process.env.HEDERA_NETWORK || 'testnet') as 'testnet' | 'mainnet')
            .setMetadata({
                creator: 'HederGuard AI Team',
                properties: {
                    version: '1.0.0',
                    specialization: 'token-risk-analysis',
                    supportedActions: [
                        'analyze_token',
                        'get_risk_score',
                        'explain_risk',
                    ],
                },
            } as any);

        console.log('🔄 Creating and registering agent with HOL Registry...');

        const result = await this.client.createAndRegisterAgent(agentBuilder, {
            progressCallback: (progress: any) => {
                console.log(`  ⏳ ${progress.stage}: ${progress.progressPercent}%`);
            },
        } as any);

        if (!result.success || !result.metadata) {
            throw new Error(`Agent registration failed: ${result.error || 'Unknown error'}`);
        }

        const meta = result.metadata as any;
        this.agentAccountId = meta.accountId;
        this.inboundTopicId = meta.inboundTopicId;
        this.outboundTopicId = meta.outboundTopicId;
        this.profileTopicId = meta.profileTopicId;

        console.log(`✅ Agent registered!`);
        console.log(`   Account ID     : ${meta.accountId}`);
        console.log(`   Inbound Topic  : ${meta.inboundTopicId}`);
        console.log(`   Outbound Topic : ${meta.outboundTopicId}`);
        console.log(`   Profile Topic  : ${meta.profileTopicId}`);

        return {
            accountId: meta.accountId,
            privateKey: meta.privateKey,
            inboundTopicId: meta.inboundTopicId,
            outboundTopicId: meta.outboundTopicId,
            profileTopicId: meta.profileTopicId,
        };
    }

    /**
     * Send a structured message on a connection topic
     */
    async sendMessage(connectionTopicId: string, content: object, memo?: string): Promise<void> {
        await this.client.sendMessage(
            connectionTopicId,
            JSON.stringify(content),
            memo || 'HederGuard AI response'
        );
    }

    /**
     * Poll inbound topic for new connection requests & messages
     */
    async startPolling(orchestrator: AgentOrchestrator): Promise<void> {
        if (!this.inboundTopicId) {
            console.warn('⚠️  No inbound topic ID – skipping HCS-10 polling');
            return;
        }

        console.log(`📡 HCS-10 polling started on inbound topic: ${this.inboundTopicId}`);

        // Poll every 10 seconds
        this.pollingInterval = setInterval(async () => {
            try {
                // Retrieve messages from the inbound topic via mirror node
                const messages = await this.getInboundMessages();
                for (const msg of messages) {
                    try {
                        const parsed = JSON.parse(msg.content);
                        // Determine if connection request or message
                        if (parsed.type === 'connection_request') {
                            await this.handleConnectionRequest(parsed);
                        } else {
                            // Route message through the orchestrator
                            const response = await orchestrator.processMessage(
                                parsed.text || parsed.message || JSON.stringify(parsed),
                                `hcs10-${msg.sender || 'unknown'}`
                            );
                            // Send response back on the connection topic if available
                            if (parsed.connectionTopicId) {
                                await this.sendMessage(parsed.connectionTopicId, {
                                    responseType: 'agent_response',
                                    ...response,
                                });
                            }
                        }
                    } catch {
                        // Skip malformed messages
                    }
                }
            } catch (err) {
                // Silently continue on polling errors
            }
        }, 10000);
    }

    /**
     * Handle an incoming HCS-10 connection request
     */
    private async handleConnectionRequest(request: any): Promise<void> {
        console.log(`🔗 Incoming HCS-10 connection request from: ${request.senderAccountId || 'unknown'}`);
        // Auto-accept connections for the hackathon demo
        try {
            if (request.inboundTopicId) {
                await (this.client as any).handleConnectionRequest(
                    this.inboundTopicId!,
                    request,
                    1 // auto-accept
                );
                console.log('✅ Connection accepted');
            }
        } catch (err) {
            console.warn('⚠️  Could not handle connection request:', (err as Error).message);
        }
    }

    /**
     * Retrieve recent inbound messages from mirror node
     */
    private async getInboundMessages(): Promise<{ content: string; sender?: string }[]> {
        if (!this.inboundTopicId) return [];

        // HCS-10 inbound topic is on testnet — always use testnet mirror node
        const mirrorUrl =
            process.env.HCS_MIRROR_NODE_URL || 'https://testnet.mirrornode.hedera.com';
        const res = await fetch(
            `${mirrorUrl}/api/v1/topics/${this.inboundTopicId}/messages?limit=5&order=desc`
        );
        if (!res.ok) return [];
        const data: any = await res.json();
        return (data.messages || []).map((m: any) => ({
            content: Buffer.from(m.message, 'base64').toString('utf-8'),
            sender: m.payer_account_id,
        }));
    }

    stopPolling(): void {
        if (this.pollingInterval) {
            clearInterval(this.pollingInterval);
            this.pollingInterval = null;
        }
    }

    // ─── Getters ──────────────────────────────────────────────
    getAgentAccountId() { return this.agentAccountId; }
    getInboundTopicId() { return this.inboundTopicId; }
    getOutboundTopicId() { return this.outboundTopicId; }
    getProfileTopicId() { return this.profileTopicId; }
    getSDKClient() { return this.client; }
}
