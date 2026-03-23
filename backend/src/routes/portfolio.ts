import { Router } from 'express';
import { HederaService } from '../services/hedera.js';
import { RiskAnalysisEngine } from '../agent/risk-engine.js';

const router = Router();

// GET /api/portfolio/:accountId
// Fetches all tokens held by an account and analyses each one.
// Account lookups always use TESTNET mirror node (accounts are testnet).
// Token info lookups use HEDERA_MIRROR_NODE_URL (mainnet for real token data).
router.get('/:accountId', async (req, res) => {
    const { accountId } = req.params;

    if (!/^0\.0\.\d+$/.test(accountId)) {
        return res.status(400).json({ error: 'Invalid Hedera account ID format (use 0.0.XXXXX)' });
    }

    try {
        const hedera = new HederaService();

        // ⚠️  Accounts exist on TESTNET — always use testnet mirror node for
        // account/token balance lookups, even if HEDERA_MIRROR_NODE_URL is mainnet.
        const accountMirrorUrl =
            process.env.ACCOUNTS_MIRROR_NODE_URL || 'https://testnet.mirrornode.hedera.com';

        // Step 1: Fetch token balances for the account from testnet
        const balRes = await fetch(
            `${accountMirrorUrl}/api/v1/accounts/${accountId}/tokens?limit=20&order=desc`
        );

        if (!balRes.ok) {
            // Also try mainnet in case the user has a mainnet account
            const mainnetRes = await fetch(
                `https://mainnet.mirrornode.hedera.com/api/v1/accounts/${accountId}/tokens?limit=20&order=desc`
            );
            if (!mainnetRes.ok) {
                return res.status(404).json({
                    error: `Account ${accountId} not found. Make sure you entered an account ID (e.g. 0.0.8000258), not a token ID.`
                });
            }
            const mainnetData: any = await mainnetRes.json();
            const tokens: Array<{ token_id: string; balance: number }> = mainnetData.tokens || [];
            return await analyzeTokenList(hedera, accountId, tokens, res);
        }

        const balData: any = await balRes.json();
        const tokens: Array<{ token_id: string; balance: number }> = balData.tokens || [];
        return await analyzeTokenList(hedera, accountId, tokens, res);

    } catch (err: any) {
        console.error('Portfolio scan error:', err);
        return res.status(500).json({ error: err.message || 'Portfolio scan failed' });
    }
});

async function analyzeTokenList(hedera: HederaService, accountId: string, tokens: Array<{ token_id: string; balance: number }>, res: any) {
    if (tokens.length === 0) {
        return res.json({
            accountId,
            tokenCount: 0,
            results: [],
            message: 'This account holds no HTS tokens. Try your own account ID (e.g. 0.0.8000258).',
        });
    }

    // Step 2: Analyse top 5 tokens in parallel
    const engine = new RiskAnalysisEngine();
    const topTokens = tokens.slice(0, 5);

    const results = await Promise.allSettled(
        topTokens.map(async (t) => {
            try {
                const tokenInfo = await hedera.getTokenInfo(t.token_id);
                const holders = await hedera.getTokenBalances(t.token_id, 10);
                const verdict = await engine.analyzeToken(tokenInfo, holders);
                return { tokenId: t.token_id, balance: t.balance, verdict };
            } catch (err: any) {
                return { tokenId: t.token_id, balance: t.balance, error: err.message };
            }
        })
    );

    const portfolioResults = results.map((r, i) => {
        if (r.status === 'fulfilled') return r.value;
        return { tokenId: topTokens[i].token_id, balance: topTokens[i].balance, error: 'Analysis failed' };
    });

    return res.json({
        accountId,
        tokenCount: tokens.length,
        analysedCount: topTokens.length,
        results: portfolioResults,
    });
}

export default router;
