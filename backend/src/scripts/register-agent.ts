/**
 * HederGuard AI – Agent Registration Script
 * Run once with: npm run register-agent
 *
 * This script:
 * 1. Creates a new HCS-10 agent identity on Hedera
 * 2. Registers it with the HOL guarded registry
 * 3. Creates the HCS attestation topic
 * 4. Prints env vars to copy into .env
 */
import 'dotenv/config';
import { HCS10Service } from '../services/hcs10.js';
import { HederaService } from '../services/hedera.js';

async function main() {
    console.log(`
╔══════════════════════════════════════════════════════╗
║  🛡️  HederGuard AI – Agent Registration              ║
║  Network: ${(process.env.HEDERA_NETWORK || 'testnet').padEnd(40)}║
╚══════════════════════════════════════════════════════╝
`);

    // ── Pre-flight checks ─────────────────────────────────────
    if (!process.env.HEDERA_ACCOUNT_ID || !process.env.HEDERA_PRIVATE_KEY) {
        console.error('❌ HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY must be set in .env');
        process.exit(1);
    }

    // ── Step 1: Create HCS attestation topic ──────────────────
    console.log('\n📋 Step 1: Creating HCS attestation topic...');
    const hedera = new HederaService();
    let attestationTopicId: string;

    if (process.env.HCS_ATTESTATION_TOPIC_ID) {
        attestationTopicId = process.env.HCS_ATTESTATION_TOPIC_ID;
        console.log(`   Using existing topic: ${attestationTopicId}`);
    } else {
        attestationTopicId = await hedera.createAttestationTopic();
        console.log(`   ✅ Created: ${attestationTopicId}`);
    }

    // ── Step 2: Create and register HCS-10 agent ──────────────
    console.log('\n🤖 Step 2: Creating and registering HCS-10 agent...');
    const hcs10 = new HCS10Service();

    let agentResult;
    if (process.env.AGENT_ACCOUNT_ID) {
        console.log(`   Using existing agent: ${process.env.AGENT_ACCOUNT_ID}`);
        agentResult = {
            accountId: process.env.AGENT_ACCOUNT_ID,
            privateKey: process.env.AGENT_PRIVATE_KEY || '',
            inboundTopicId: process.env.AGENT_INBOUND_TOPIC_ID || '',
            outboundTopicId: process.env.AGENT_OUTBOUND_TOPIC_ID || '',
            profileTopicId: process.env.AGENT_PROFILE_TOPIC_ID || '',
        };
    } else {
        agentResult = await hcs10.createAndRegister();
    }

    // ── Step 3: Print environment variables ───────────────────
    console.log(`

╔══════════════════════════════════════════════════════════════╗
║  ✅ REGISTRATION COMPLETE                                    ║
╚══════════════════════════════════════════════════════════════╝

Add these to your .env file:

# --- Agent State ---
AGENT_ACCOUNT_ID=${agentResult.accountId}
AGENT_PRIVATE_KEY=${agentResult.privateKey}
AGENT_INBOUND_TOPIC_ID=${agentResult.inboundTopicId}
AGENT_OUTBOUND_TOPIC_ID=${agentResult.outboundTopicId}
AGENT_PROFILE_TOPIC_ID=${agentResult.profileTopicId}

# --- HCS Attestation ---
HCS_ATTESTATION_TOPIC_ID=${attestationTopicId}

HashScan: https://hashscan.io/${process.env.HEDERA_NETWORK || 'testnet'}/topic/${attestationTopicId}
Agent Profile: https://hashscan.io/${process.env.HEDERA_NETWORK || 'testnet'}/account/${agentResult.accountId}
  `);
}

main().catch((err) => {
    console.error('❌ Registration failed:', err);
    process.exit(1);
});
