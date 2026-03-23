import { Router } from 'express';

const router = Router();

// GET /api/history
// Fetches past risk attestations from the HCS attestation topic
router.get('/', async (req, res) => {
    const topicId = process.env.HCS_ATTESTATION_TOPIC_ID;

    if (!topicId) {
        return res.status(503).json({
            error: 'HCS_ATTESTATION_TOPIC_ID not configured. Run register-agent first.',
        });
    }

    try {
        // ⚠️  The attestation topic lives on TESTNET regardless of the token
        // data Mirror Node (which may point to mainnet). Always read HCS
        // messages from the testnet mirror node.
        const hcsMirrorUrl =
            process.env.HCS_MIRROR_NODE_URL || 'https://testnet.mirrornode.hedera.com';
        const limit = Math.min(Number(req.query.limit) || 20, 50);

        const res2 = await fetch(
            `${hcsMirrorUrl}/api/v1/topics/${topicId}/messages?limit=${limit}&order=desc`
        );

        if (!res2.ok) {
            return res.status(502).json({ error: 'Could not fetch messages from mirror node' });
        }

        const data: any = await res2.json();
        const messages = (data.messages || []).map((m: any) => {
            let parsed: any = {};
            try {
                const raw = Buffer.from(m.message, 'base64').toString('utf-8');
                parsed = JSON.parse(raw);
            } catch {
                parsed = { raw: Buffer.from(m.message, 'base64').toString('utf-8') };
            }
            return {
                sequenceNumber: m.sequence_number,
                consensusTimestamp: m.consensus_timestamp,
                topicId,
                hashscanUrl: `https://hashscan.io/testnet/topic/${topicId}?sequenceNumber=${m.sequence_number}`,
                ...parsed,
            };
        });

        return res.json({
            topicId,
            totalMessages: messages.length,
            messages,
        });
    } catch (err: any) {
        console.error('History fetch error:', err);
        return res.status(500).json({ error: err.message || 'History fetch failed' });
    }
});

export default router;
