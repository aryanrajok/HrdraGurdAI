/**
 * HederGuard AI – Risk Analysis Engine
 * The AI reasoning layer that evaluates token safety using on-chain data and LLM reasoning
 */
import OpenAI from 'openai';
import type { TokenInfo, TokenBalance } from '../services/hedera.js';

// ─── Risk Score Data Structures ──────────────────────────────
export interface RiskFactor {
    name: string;
    score: number;       // 0–100 (100 = safest)
    weight: number;      // relative importance
    reasoning: string;
}

export interface RiskVerdict {
    tokenId: string;
    tokenName: string;
    tokenSymbol: string;
    overallScore: number;       // 0–100
    riskLevel: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'SAFE';
    factors: RiskFactor[];
    summary: string;
    recommendations: string[];
    analysisTimestamp: string;
    agentVersion: string;
    rawData: {
        tokenInfo: TokenInfo;
        topHolders: TokenBalance[];
    };
}

const AGENT_VERSION = '1.0.0';

// ─── Known Token Registry ────────────────────────────────────
// Well-known, legitimate Hedera tokens where key presence is expected
// (e.g. regulated stablecoins, established DeFi projects).
// These tokens get adjusted scoring because their keys serve
// compliance/governance purposes, not rug-pull risk.
interface KnownTokenProfile {
    name: string;
    category: 'stablecoin' | 'defi' | 'established';
    trustBonus: number;  // 0–40 bonus added to key-related scores
    reason: string;
}

const KNOWN_TOKENS: Record<string, KnownTokenProfile> = {
    '0.0.456858': { name: 'USDC', category: 'stablecoin', trustBonus: 40, reason: 'Regulated stablecoin issued by Circle. Keys are required for USD reserve management and regulatory compliance.' },
    '0.0.731861': { name: 'SAUCE', category: 'defi', trustBonus: 30, reason: 'SaucerSwap – established Hedera DEX with audited contracts and active governance.' },
    '0.0.834116': { name: 'HBARX', category: 'defi', trustBonus: 30, reason: 'Stader Labs liquid staking token – established staking provider with transparent operations.' },
    '0.0.1062664': { name: 'HELI', category: 'defi', trustBonus: 25, reason: 'HeliSwap – established Hedera DEX protocol.' },
    '0.0.1029034': { name: 'DOVU', category: 'established', trustBonus: 25, reason: 'DOVU – carbon credit tokenisation platform with real-world partnerships.' },
    '0.0.1295823': { name: 'JAM', category: 'defi', trustBonus: 20, reason: 'JAM token – active Hedera ecosystem project.' },
    '0.0.604220': { name: 'HST', category: 'established', trustBonus: 20, reason: 'HeadStarter – Hedera launchpad with established track record.' },
    '0.0.1176045': { name: 'CREAM', category: 'defi', trustBonus: 15, reason: 'Creamlands – Hedera metaverse project.' },
};

export class RiskAnalysisEngine {
    private openai: OpenAI;

    constructor() {
        this.openai = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY,
        });
    }

    /**
     * Check if a token is in the known registry
     */
    private getKnownProfile(tokenId: string): KnownTokenProfile | null {
        return KNOWN_TOKENS[tokenId] || null;
    }

    /**
     * AUTONOMOUS RISK ANALYSIS – The agent's core reasoning loop
     *
     * 1. Gathers on-chain data (token info + holder distribution)
     * 2. Computes deterministic risk factors
     * 3. Uses LLM for nuanced interpretation
     * 4. Produces a structured verdict
     */
    async analyzeToken(
        tokenInfo: TokenInfo,
        topHolders: TokenBalance[]
    ): Promise<RiskVerdict> {
        // ── Step 0: Check Known Token Registry ────────────────────
        const knownProfile = this.getKnownProfile(tokenInfo.tokenId);

        // ── Step 1: Deterministic Risk Factor Computation ─────────
        const factors: RiskFactor[] = [];

        // Factor 1: Admin Key Risk
        factors.push(this.assessAdminKey(tokenInfo, knownProfile));

        // Factor 2: Supply Key Risk
        factors.push(this.assessSupplyKey(tokenInfo, knownProfile));

        // Factor 3: Freeze Key Risk
        factors.push(this.assessFreezeKey(tokenInfo, knownProfile));

        // Factor 4: Wipe Key Risk
        factors.push(this.assessWipeKey(tokenInfo, knownProfile));

        // Factor 5: KYC Key Risk
        factors.push(this.assessKycKey(tokenInfo, knownProfile));

        // Factor 6: Pause Key Risk
        factors.push(this.assessPauseKey(tokenInfo, knownProfile));

        // Factor 7: Holder Concentration Risk
        factors.push(this.assessHolderConcentration(tokenInfo, topHolders));

        // Factor 8: Token Age
        factors.push(this.assessTokenAge(tokenInfo));

        // Factor 9: Custom Fees
        factors.push(this.assessCustomFees(tokenInfo));

        // Factor 10: Token Deletion Status
        factors.push(this.assessDeletionStatus(tokenInfo));

        // ── Step 2: Compute Weighted Score ────────────────────────
        const totalWeight = factors.reduce((acc, f) => acc + f.weight, 0);
        const weightedScore = factors.reduce(
            (acc, f) => acc + f.score * f.weight,
            0
        ) / totalWeight;

        const overallScore = Math.round(weightedScore);

        // ── Step 3: Determine Risk Level ─────────────────────────
        const riskLevel = this.classifyRisk(overallScore);

        // ── Step 4: LLM-Powered Summary & Recommendations ────────
        const { summary, recommendations } = await this.generateAISummary(
            tokenInfo,
            factors,
            overallScore,
            riskLevel,
            topHolders
        );

        return {
            tokenId: tokenInfo.tokenId,
            tokenName: tokenInfo.name,
            tokenSymbol: tokenInfo.symbol,
            overallScore,
            riskLevel,
            factors,
            summary,
            recommendations,
            analysisTimestamp: new Date().toISOString(),
            agentVersion: AGENT_VERSION,
            rawData: { tokenInfo, topHolders },
        };
    }

    // ─── Deterministic Factor Assessments ──────────────────────

    private assessAdminKey(token: TokenInfo, known?: KnownTokenProfile | null): RiskFactor {
        const hasAdminKey = !!token.adminKey;
        let score = hasAdminKey ? 30 : 100;
        let reasoning = hasAdminKey
            ? '⚠️ Admin key is SET – token properties can be modified by the issuer at any time. This is a centralisation risk.'
            : '✅ No admin key – token properties are immutable. This significantly reduces rug-pull risk.';

        if (hasAdminKey && known) {
            score = Math.min(100, score + known.trustBonus);
            reasoning = `✅ Admin key is SET but expected for ${known.name}. ${known.reason}`;
        }

        return { name: 'Admin Key', score, weight: 15, reasoning };
    }

    private assessSupplyKey(token: TokenInfo, known?: KnownTokenProfile | null): RiskFactor {
        const hasSupplyKey = !!token.supplyKey;
        let score = hasSupplyKey ? 35 : 95;
        let reasoning = hasSupplyKey
            ? '⚠️ Supply key is SET – additional tokens can be minted, potentially diluting holders.'
            : '✅ No supply key – token supply is fixed. No inflation risk.';

        if (hasSupplyKey && known) {
            score = Math.min(100, score + known.trustBonus);
            reasoning = known.category === 'stablecoin'
                ? `✅ Supply key is SET but required for ${known.name} to mint/burn tokens matching USD reserves.`
                : `✅ Supply key is SET but expected for ${known.name}. ${known.reason}`;
        }

        return { name: 'Supply Key', score, weight: 15, reasoning };
    }

    private assessFreezeKey(token: TokenInfo, known?: KnownTokenProfile | null): RiskFactor {
        const hasFreezeKey = !!token.freezeKey;
        let score = hasFreezeKey ? 40 : 90;
        let reasoning = hasFreezeKey
            ? '⚠️ Freeze key is SET – token transfers for specific accounts can be frozen by the issuer.'
            : '✅ No freeze key – tokens cannot be frozen. Free transferability assured.';

        if (hasFreezeKey && known) {
            score = Math.min(100, score + known.trustBonus);
            reasoning = known.category === 'stablecoin'
                ? `✅ Freeze key is SET but required for ${known.name} regulatory compliance (e.g. OFAC sanctions enforcement).`
                : `✅ Freeze key is SET but expected for ${known.name}. ${known.reason}`;
        }

        return { name: 'Freeze Key', score, weight: 12, reasoning };
    }

    private assessWipeKey(token: TokenInfo, known?: KnownTokenProfile | null): RiskFactor {
        const hasWipeKey = !!token.wipeKey;
        let score = hasWipeKey ? 25 : 95;
        let reasoning = hasWipeKey
            ? '🚨 Wipe key is SET – the issuer can forcibly remove tokens from any account. This is a severe risk.'
            : '✅ No wipe key – tokens cannot be confiscated. Strong holder protection.';

        if (hasWipeKey && known) {
            score = Math.min(100, score + known.trustBonus);
            reasoning = known.category === 'stablecoin'
                ? `✅ Wipe key is SET but required for ${known.name} regulatory compliance (e.g. court-ordered asset recovery).`
                : `✅ Wipe key is SET but expected for ${known.name}. ${known.reason}`;
        }

        return { name: 'Wipe Key', score, weight: 14, reasoning };
    }

    private assessKycKey(token: TokenInfo, known?: KnownTokenProfile | null): RiskFactor {
        const hasKycKey = !!token.kycKey;
        let score = hasKycKey ? 60 : 85;
        let reasoning = hasKycKey
            ? 'ℹ️ KYC key is SET – accounts must be KYC-approved before transacting. May be intentional for compliance but limits accessibility.'
            : '✅ No KYC key – open and permissionless transfers.';

        if (hasKycKey && known) {
            score = Math.min(100, score + known.trustBonus);
            reasoning = `✅ KYC key is SET and appropriate for ${known.name} – ensures regulatory compliance and user protection.`;
        }

        return { name: 'KYC Key', score, weight: 8, reasoning };
    }

    private assessPauseKey(token: TokenInfo, known?: KnownTokenProfile | null): RiskFactor {
        const hasPauseKey = !!token.pauseKey;
        const isPaused = token.pauseStatus === 'PAUSED';
        let score = hasPauseKey ? 45 : 90;
        if (isPaused) score = 10;

        let reasoning = isPaused
            ? '🚨 Token is currently PAUSED – all transfers are halted!'
            : hasPauseKey
                ? '⚠️ Pause key is SET – the issuer can halt all transfers at any time.'
                : '✅ No pause key – token cannot be globally paused.';

        if (hasPauseKey && !isPaused && known) {
            score = Math.min(100, score + known.trustBonus);
            reasoning = `✅ Pause key is SET but expected for ${known.name} – serves as an emergency circuit breaker for security incidents.`;
        }

        return { name: 'Pause Status', score, weight: 10, reasoning };
    }

    private assessHolderConcentration(token: TokenInfo, holders: TokenBalance[]): RiskFactor {
        if (holders.length === 0) {
            return {
                name: 'Holder Concentration',
                score: 50,
                weight: 12,
                reasoning: 'ℹ️ No holder data available – unable to assess distribution.',
            };
        }

        const totalSupply = BigInt(token.totalSupply);
        if (totalSupply === 0n) {
            return {
                name: 'Holder Concentration',
                score: 20,
                weight: 12,
                reasoning: '🚨 Total supply is zero – this token may not be functional.',
            };
        }

        // Check top holder concentration
        const topHolder = holders[0];
        const topHolderPct =
            Number((BigInt(topHolder.balance) * 10000n) / totalSupply) / 100;

        let score: number;
        let reasoning: string;

        if (topHolderPct > 90) {
            score = 15;
            reasoning = `🚨 Top holder owns ${topHolderPct.toFixed(1)}% of supply – extreme concentration risk.`;
        } else if (topHolderPct > 70) {
            score = 30;
            reasoning = `⚠️ Top holder owns ${topHolderPct.toFixed(1)}% of supply – high concentration.`;
        } else if (topHolderPct > 50) {
            score = 50;
            reasoning = `⚠️ Top holder owns ${topHolderPct.toFixed(1)}% of supply – moderate concentration.`;
        } else if (topHolderPct > 20) {
            score = 70;
            reasoning = `ℹ️ Top holder owns ${topHolderPct.toFixed(1)}% of supply – acceptable distribution.`;
        } else {
            score = 90;
            reasoning = `✅ Top holder owns only ${topHolderPct.toFixed(1)}% of supply – healthy distribution.`;
        }

        return { name: 'Holder Concentration', score, weight: 12, reasoning };
    }

    private assessTokenAge(token: TokenInfo): RiskFactor {
        const created = new Date(
            parseFloat(token.createdTimestamp) * 1000
        );
        const ageMs = Date.now() - created.getTime();
        const ageDays = ageMs / (1000 * 60 * 60 * 24);

        let score: number;
        let reasoning: string;

        if (ageDays < 1) {
            score = 15;
            reasoning = `🚨 Token created less than 1 day ago – extremely new. Exercise caution.`;
        } else if (ageDays < 7) {
            score = 35;
            reasoning = `⚠️ Token is ${Math.floor(ageDays)} days old – very new.`;
        } else if (ageDays < 30) {
            score = 55;
            reasoning = `ℹ️ Token is ${Math.floor(ageDays)} days old – relatively new.`;
        } else if (ageDays < 180) {
            score = 75;
            reasoning = `✅ Token is ${Math.floor(ageDays)} days old – established.`;
        } else {
            score = 90;
            reasoning = `✅ Token is ${Math.floor(ageDays)} days old – well-established.`;
        }

        return { name: 'Token Age', score, weight: 8, reasoning };
    }

    private assessCustomFees(token: TokenInfo): RiskFactor {
        const hasFees = token.customFees && token.customFees.length > 0;
        const hasFeeScheduleKey = !!token.feeScheduleKey;

        let score = 80;
        let reasoning = '✅ No custom transfer fees configured.';

        if (hasFees && hasFeeScheduleKey) {
            score = 40;
            reasoning =
                '⚠️ Custom fees are configured AND can be modified (fee schedule key set). Fee changes could impact holder value.';
        } else if (hasFees) {
            score = 60;
            reasoning = 'ℹ️ Custom fees are configured but cannot be changed (immutable).';
        } else if (hasFeeScheduleKey) {
            score = 55;
            reasoning = '⚠️ No fees now, but fee schedule key exists – fees could be added later.';
        }

        return { name: 'Custom Fees', score, weight: 4, reasoning };
    }

    private assessDeletionStatus(token: TokenInfo): RiskFactor {
        return {
            name: 'Deletion Status',
            score: token.deleted ? 0 : 95,
            weight: 2,
            reasoning: token.deleted
                ? '🚨 Token has been DELETED from the network.'
                : '✅ Token exists and is active on the network.',
        };
    }

    // ─── Risk Level Classification ─────────────────────────────
    private classifyRisk(score: number): RiskVerdict['riskLevel'] {
        if (score >= 80) return 'SAFE';
        if (score >= 60) return 'LOW';
        if (score >= 40) return 'MEDIUM';
        if (score >= 20) return 'HIGH';
        return 'CRITICAL';
    }

    // ─── LLM-Powered Interpretation ────────────────────────────
    private async generateAISummary(
        token: TokenInfo,
        factors: RiskFactor[],
        score: number,
        riskLevel: string,
        holders: TokenBalance[]
    ): Promise<{ summary: string; recommendations: string[] }> {
        const factorSummary = factors
            .map((f) => `- ${f.name}: ${f.score}/100 (weight: ${f.weight}) – ${f.reasoning}`)
            .join('\n');

        const prompt = `You are HederGuard AI, an autonomous token risk analysis agent on the Hedera network.

Analyse the following token and provide:
1. A concise 2-3 sentence risk summary
2. 3-5 actionable recommendations for a potential investor

TOKEN: ${token.name} (${token.symbol}) – ${token.tokenId}
TYPE: ${token.type}
TOTAL SUPPLY: ${token.totalSupply}
CREATED: ${new Date(parseFloat(token.createdTimestamp) * 1000).toISOString()}
OVERALL SAFETY SCORE: ${score}/100 (${riskLevel})

RISK FACTORS:
${factorSummary}

TOP HOLDERS: ${holders.length > 0 ? holders.slice(0, 5).map(h => `${h.account}: ${h.balance}`).join(', ') : 'No data'}

Respond ONLY in valid JSON with keys "summary" (string) and "recommendations" (string[]).`;

        try {
            const completion = await this.openai.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [{ role: 'user', content: prompt }],
                response_format: { type: 'json_object' },
                temperature: 0.3,
                max_tokens: 500,
            });

            const content = completion.choices[0]?.message?.content;
            if (content) {
                const parsed = JSON.parse(content);
                return {
                    summary: parsed.summary || 'Analysis complete.',
                    recommendations: parsed.recommendations || [],
                };
            }
        } catch (err) {
            console.warn('⚠️  LLM summary generation failed, using fallback:', (err as Error).message);
        }

        // Fallback if LLM is unavailable
        return {
            summary: `${token.name} (${token.symbol}) received a safety score of ${score}/100 (${riskLevel}). ${score < 50
                ? 'Multiple risk factors were detected. Proceed with extreme caution.'
                : score < 75
                    ? 'Some risk factors were identified. Review the detailed breakdown before investing.'
                    : 'The token appears relatively safe based on on-chain analysis.'
                }`,
            recommendations: [
                score < 50 ? 'Avoid investing significant amounts until risks are mitigated.' : 'Consider a measured position based on your risk tolerance.',
                'Verify the token project through official channels and social media.',
                'Monitor on-chain activity for unusual transactions.',
                'Diversify your portfolio – never concentrate on a single token.',
            ],
        };
    }
}
