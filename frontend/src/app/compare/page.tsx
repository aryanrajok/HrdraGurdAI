"use client";

import { useState } from "react";
import { GitCompare, Search, Loader2, AlertTriangle, CheckCircle, Info, Trophy } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

interface RiskFactor { name: string; score: number; weight: number; reasoning: string; }
interface RiskVerdict {
    tokenId: string; tokenName: string; tokenSymbol: string;
    overallScore: number; riskLevel: string;
    factors: RiskFactor[]; summary: string; recommendations: string[];
    analysisTimestamp: string;
}

async function analyzeToken(tokenId: string): Promise<RiskVerdict> {
    const res = await fetch(`${API_URL}/api/agent/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenId }),
    });
    if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || `Analysis failed (${res.status})`);
    }
    const data = await res.json();
    return data.verdict;
}

function RiskBadge({ level }: { level: string }) {
    const color = { SAFE: "var(--risk-safe)", LOW: "var(--risk-low)", MEDIUM: "var(--risk-medium)", HIGH: "var(--risk-high)", CRITICAL: "var(--risk-critical)" }[level] || "var(--text-muted)";
    const icon = level === "SAFE" || level === "LOW" ? <CheckCircle size={12} /> : level === "MEDIUM" ? <Info size={12} /> : <AlertTriangle size={12} />;
    return (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "0.2rem 0.6rem", borderRadius: "1rem", fontSize: "0.75rem", fontWeight: 600, color, background: `${color}18`, border: `1px solid ${color}40` }}>
            {icon} {level}
        </span>
    );
}

function ScoreMeter({ score, riskLevel }: { score: number; riskLevel: string }) {
    const color = { SAFE: "var(--risk-safe)", LOW: "var(--risk-low)", MEDIUM: "var(--risk-medium)", HIGH: "var(--risk-high)", CRITICAL: "var(--risk-critical)" }[riskLevel] || "var(--accent-primary)";
    return (
        <div style={{ textAlign: "center", padding: "1.5rem 0" }}>
            <div style={{ fontSize: "3.5rem", fontWeight: 800, color, lineHeight: 1, fontFamily: "'JetBrains Mono', monospace" }}>{score}</div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 4 }}>/ 100</div>
            <div style={{ marginTop: 8 }}><RiskBadge level={riskLevel} /></div>
            <div style={{ height: 8, borderRadius: 4, background: "var(--bg-primary)", marginTop: 12, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${score}%`, background: color, borderRadius: 4, boxShadow: `0 0 10px ${color}60`, transition: "width 1s ease" }} />
            </div>
        </div>
    );
}

function TokenCard({ verdict, loading, error, label }: { verdict?: RiskVerdict; loading: boolean; error?: string; label: string }) {
    return (
        <div style={{ flex: 1, borderRadius: "1rem", padding: "1.5rem", background: "var(--bg-card)", border: "1px solid var(--border-color)", minHeight: 400 }}>
            <div style={{ fontSize: "0.7rem", fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.75rem" }}>{label}</div>

            {loading && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: 300, gap: "1rem", color: "var(--text-muted)" }}>
                    <Loader2 size={32} style={{ animation: "spin 1s linear infinite", color: "var(--accent-primary)" }} />
                    <span style={{ fontSize: "0.875rem" }}>Analysing token...</span>
                </div>
            )}

            {error && !loading && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: 300, gap: "0.75rem", color: "var(--risk-high)", textAlign: "center" }}>
                    <AlertTriangle size={32} />
                    <span style={{ fontSize: "0.875rem" }}>{error}</span>
                </div>
            )}

            {!loading && !error && !verdict && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: 300, gap: "0.5rem", color: "var(--text-muted)", textAlign: "center" }}>
                    <Search size={32} style={{ opacity: 0.3 }} />
                    <span style={{ fontSize: "0.875rem" }}>Enter a token ID to analyse</span>
                </div>
            )}

            {verdict && !loading && (
                <div className="fade-in-up">
                    <h3 style={{ fontSize: "1.1rem", fontWeight: 700 }}>{verdict.tokenName}</h3>
                    <code style={{ fontSize: "0.7rem", color: "var(--accent-primary)", fontFamily: "'JetBrains Mono', monospace" }}>{verdict.tokenId}</code>

                    <ScoreMeter score={verdict.overallScore} riskLevel={verdict.riskLevel} />

                    <p style={{ fontSize: "0.8rem", lineHeight: 1.7, color: "var(--text-secondary)", marginBottom: "1rem" }}>{verdict.summary}</p>

                    <div>
                        <div style={{ fontSize: "0.7rem", fontWeight: 600, color: "var(--text-muted)", marginBottom: "0.5rem" }}>RISK FACTORS</div>
                        {verdict.factors.sort((a, b) => a.score - b.score).slice(0, 5).map((f, i) => {
                            const c = f.score >= 70 ? "var(--risk-safe)" : f.score >= 40 ? "var(--risk-medium)" : "var(--risk-high)";
                            return (
                                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.35rem 0", borderBottom: "1px solid var(--border-color)", fontSize: "0.75rem" }}>
                                    <span style={{ color: "var(--text-secondary)" }}>{f.name}</span>
                                    <span style={{ fontWeight: 600, color: c, fontFamily: "'JetBrains Mono', monospace" }}>{f.score}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

export default function ComparePage() {
    const [tokenA, setTokenA] = useState("");
    const [tokenB, setTokenB] = useState("");
    const [verdictA, setVerdictA] = useState<RiskVerdict>();
    const [verdictB, setVerdictB] = useState<RiskVerdict>();
    const [loadingA, setLoadingA] = useState(false);
    const [loadingB, setLoadingB] = useState(false);
    const [errorA, setErrorA] = useState<string>();
    const [errorB, setErrorB] = useState<string>();

    const handleCompare = async () => {
        if (!tokenA.trim() || !tokenB.trim()) return;
        setVerdictA(undefined); setVerdictB(undefined);
        setErrorA(undefined); setErrorB(undefined);
        setLoadingA(true); setLoadingB(true);

        const [resA, resB] = await Promise.allSettled([
            analyzeToken(tokenA.trim()),
            analyzeToken(tokenB.trim()),
        ]);

        setLoadingA(false); setLoadingB(false);

        if (resA.status === "fulfilled") setVerdictA(resA.value);
        else setErrorA(resA.reason?.message || "Analysis failed");

        if (resB.status === "fulfilled") setVerdictB(resB.value);
        else setErrorB(resB.reason?.message || "Analysis failed");
    };

    const winner = verdictA && verdictB
        ? verdictA.overallScore > verdictB.overallScore ? "A" : verdictB.overallScore > verdictA.overallScore ? "B" : "TIE"
        : null;

    return (
        <main style={{ minHeight: "calc(100vh - 64px)", padding: "2rem 1.5rem", maxWidth: 1100, margin: "0 auto" }}>
            <div style={{ marginBottom: "2rem" }}>
                <h1 style={{ fontSize: "1.75rem", fontWeight: 800, display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <GitCompare size={28} style={{ color: "var(--accent-primary)" }} />
                    <span className="gradient-text">Token Comparison</span>
                </h1>
                <p style={{ fontSize: "0.875rem", color: "var(--text-muted)", marginTop: "0.5rem" }}>
                    Compare two Hedera tokens side-by-side to make better investment decisions.
                </p>
            </div>

            {/* Input row */}
            <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginBottom: "2rem", flexWrap: "wrap" }}>
                <input
                    id="compare-token-a"
                    type="text"
                    value={tokenA}
                    onChange={e => setTokenA(e.target.value)}
                    placeholder="Token A — e.g. 0.0.731861 (SAUCE)"
                    className="input-focus-ring"
                    style={{ flex: 1, minWidth: 200, padding: "0.75rem 1rem", borderRadius: "0.75rem", fontSize: "0.875rem", background: "var(--bg-card)", border: "1px solid var(--border-color)", color: "var(--text-primary)", fontFamily: "inherit", outline: "none" }}
                />
                <div style={{ fontWeight: 700, color: "var(--text-muted)", fontSize: "1.2rem" }}>⚔️</div>
                <input
                    id="compare-token-b"
                    type="text"
                    value={tokenB}
                    onChange={e => setTokenB(e.target.value)}
                    placeholder="Token B — e.g. 0.0.456858 (USDC)"
                    className="input-focus-ring"
                    style={{ flex: 1, minWidth: 200, padding: "0.75rem 1rem", borderRadius: "0.75rem", fontSize: "0.875rem", background: "var(--bg-card)", border: "1px solid var(--border-color)", color: "var(--text-primary)", fontFamily: "inherit", outline: "none" }}
                />
                <button
                    id="compare-button"
                    onClick={handleCompare}
                    disabled={!tokenA.trim() || !tokenB.trim() || loadingA || loadingB}
                    className="btn-scale"
                    style={{ padding: "0.75rem 1.5rem", borderRadius: "0.75rem", fontSize: "0.875rem", fontWeight: 600, background: "var(--accent-gradient)", color: "white", border: "none", cursor: "pointer", opacity: (!tokenA.trim() || !tokenB.trim() || loadingA || loadingB) ? 0.5 : 1, fontFamily: "inherit", whiteSpace: "nowrap" }}
                >
                    Compare Tokens
                </button>
            </div>

            {/* Winner banner */}
            {winner && (
                <div className="fade-in-up" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.75rem", padding: "0.75rem 1.5rem", borderRadius: "0.75rem", marginBottom: "1.5rem", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.2)", fontSize: "0.875rem" }}>
                    <Trophy size={18} style={{ color: "var(--accent-primary)" }} />
                    {winner === "TIE"
                        ? <span style={{ color: "var(--text-secondary)" }}>It's a <strong style={{ color: "var(--text-primary)" }}>tie</strong>! Both tokens have identical scores.</span>
                        : <span style={{ color: "var(--text-secondary)" }}>
                            <strong style={{ color: "var(--accent-primary)" }}>{winner === "A" ? verdictA?.tokenName : verdictB?.tokenName}</strong> is the safer choice with a score of <strong style={{ color: "var(--accent-primary)" }}>{winner === "A" ? verdictA?.overallScore : verdictB?.overallScore}/100</strong>
                        </span>
                    }
                </div>
            )}

            {/* Compare cards */}
            <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
                <TokenCard verdict={verdictA} loading={loadingA} error={errorA} label="Token A" />
                <TokenCard verdict={verdictB} loading={loadingB} error={errorB} label="Token B" />
            </div>

            <style>{`@keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }`}</style>
        </main>
    );
}
