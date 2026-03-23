/**
 * HederGuard AI – Hedera Service
 * Handles all Hedera SDK interactions: HCS logging, mirror node queries, HTS lookups
 */
import {
    Client,
    TopicCreateTransaction,
    TopicMessageSubmitTransaction,
    AccountId,
    PrivateKey,
    TopicId,
} from '@hashgraph/sdk';

export interface TokenInfo {
    tokenId: string;
    name: string;
    symbol: string;
    decimals: number;
    totalSupply: string;
    type: string;
    treasuryAccountId: string;
    adminKey: string | null;
    kycKey: string | null;
    freezeKey: string | null;
    wipeKey: string | null;
    supplyKey: string | null;
    pauseKey: string | null;
    feeScheduleKey: string | null;
    customFees: any[];
    createdTimestamp: string;
    modifiedTimestamp: string;
    deleted: boolean;
    pauseStatus: string;
    holders?: number;
    metadata?: string;
}

export interface TokenBalance {
    account: string;
    balance: number;
}

export class HederaService {
    private client: Client;
    private mirrorUrl: string;
    private attestationTopicId: string | null;

    constructor() {
        const accountId = process.env.HEDERA_ACCOUNT_ID;
        const privateKey = process.env.HEDERA_PRIVATE_KEY;
        const network = process.env.HEDERA_NETWORK || 'testnet';

        if (!accountId || !privateKey) {
            throw new Error('HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY must be set');
        }

        this.client =
            network === 'mainnet'
                ? Client.forMainnet()
                : Client.forTestnet();

        // Support both ED25519 and ECDSA keys
        // ECDSA DER keys contain OID 2b8104000a; ED25519 keys contain 2b6570
        const isECDSA = privateKey.toLowerCase().includes('2b8104000a');
        const parsedKey = isECDSA
            ? PrivateKey.fromStringECDSA(privateKey)
            : PrivateKey.fromStringDer(privateKey);
        this.client.setOperator(AccountId.fromString(accountId), parsedKey);

        this.mirrorUrl =
            process.env.HEDERA_MIRROR_NODE_URL ||
            (network === 'mainnet'
                ? 'https://mainnet.mirrornode.hedera.com'
                : 'https://testnet.mirrornode.hedera.com');

        this.attestationTopicId = process.env.HCS_ATTESTATION_TOPIC_ID || null;
    }

    // ─── Mirror Node: Fetch Token Info ──────────────────────────
    async getTokenInfo(tokenId: string): Promise<TokenInfo> {
        const res = await fetch(`${this.mirrorUrl}/api/v1/tokens/${tokenId}`);
        if (!res.ok) {
            throw new Error(`Mirror node returned ${res.status} for token ${tokenId}`);
        }
        const data: any = await res.json();
        return {
            tokenId: data.token_id,
            name: data.name,
            symbol: data.symbol,
            decimals: data.decimals,
            totalSupply: data.total_supply,
            type: data.type,
            treasuryAccountId: data.treasury_account_id,
            adminKey: data.admin_key?.key || null,
            kycKey: data.kyc_key?.key || null,
            freezeKey: data.freeze_key?.key || null,
            wipeKey: data.wipe_key?.key || null,
            supplyKey: data.supply_key?.key || null,
            pauseKey: data.pause_key?.key || null,
            feeScheduleKey: data.fee_schedule_key?.key || null,
            customFees: data.custom_fees?.fixed_fees || [],
            createdTimestamp: data.created_timestamp,
            modifiedTimestamp: data.modified_timestamp,
            deleted: data.deleted,
            pauseStatus: data.pause_status,
            metadata: data.metadata,
        };
    }

    // ─── Mirror Node: Fetch Token Balances (top holders) ────────
    async getTokenBalances(tokenId: string, limit = 20): Promise<TokenBalance[]> {
        const res = await fetch(
            `${this.mirrorUrl}/api/v1/tokens/${tokenId}/balances?limit=${limit}&order=desc`
        );
        if (!res.ok) return [];
        const data: any = await res.json();
        return (data.balances || []).map((b: any) => ({
            account: b.account,
            balance: b.balance,
        }));
    }

    // ─── Mirror Node: Get holder count ──────────────────────────
    async getHolderCount(tokenId: string): Promise<number> {
        const res = await fetch(
            `${this.mirrorUrl}/api/v1/tokens/${tokenId}/balances?limit=1&order=desc`
        );
        if (!res.ok) return 0;
        const data: any = await res.json();
        // Mirror Node doesn't give total directly for balances, we approximate
        // by checking if there are links for more pages
        return data.balances?.length || 0;
    }

    // ─── Mirror Node: Recent transactions for a token ───────────
    async getRecentTransactions(tokenId: string, limit = 10): Promise<any[]> {
        const res = await fetch(
            `${this.mirrorUrl}/api/v1/transactions?transactiontype=CRYPTOTRANSFER&limit=${limit}&order=desc`
        );
        if (!res.ok) return [];
        const data: any = await res.json();
        return data.transactions || [];
    }

    // ─── HCS: Create attestation topic (one-time) ──────────────
    async createAttestationTopic(): Promise<string> {
        const tx = await new TopicCreateTransaction()
            .setTopicMemo('HederGuard AI – Risk Attestation Log')
            .setSubmitKey(this.client.operatorPublicKey!)
            .execute(this.client);

        const receipt = await tx.getReceipt(this.client);
        const topicId = receipt.topicId!.toString();
        this.attestationTopicId = topicId;
        console.log(`✅ Attestation topic created: ${topicId}`);
        return topicId;
    }

    // ─── HCS: Log risk verdict to Hedera ────────────────────────
    async logVerdict(verdict: {
        tokenId: string;
        score: number;
        riskLevel: string;
        summary: string;
        timestamp: string;
        agentVersion: string;
    }): Promise<{ topicId: string; sequenceNumber: string; transactionId: string }> {
        if (!this.attestationTopicId) {
            throw new Error('No attestation topic ID configured. Run register-agent script first.');
        }

        const payload = JSON.stringify({
            schema: 'HederGuard-Risk-Attestation-v1',
            ...verdict,
        });

        const tx = await new TopicMessageSubmitTransaction()
            .setTopicId(TopicId.fromString(this.attestationTopicId))
            .setMessage(payload)
            .execute(this.client);

        const receipt = await tx.getReceipt(this.client);

        return {
            topicId: this.attestationTopicId,
            sequenceNumber: receipt.topicSequenceNumber!.toString(),
            transactionId: tx.transactionId.toString(),
        };
    }

    // ─── Getters ────────────────────────────────────────────────
    getClient() {
        return this.client;
    }

    getAttestationTopicId() {
        return this.attestationTopicId;
    }

    getMirrorUrl() {
        return this.mirrorUrl;
    }
}
