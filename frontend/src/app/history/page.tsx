"use client";

import { useState, useEffect } from "react";
import { Clock, ExternalLink, Shield, AlertTriangle, RefreshCw, Loader2 } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

interface AttestationMessage {
    sequenceNumber: number;
    consensusTimestamp: string;
    topicId: string;
    hashscanUrl: string;
    schema?: string;
    tokenId?: string;
    score?: number;
    riskLevel?: string;
    summary?: string;
    timestamp?: string;
    agentVersion?: string;
}

function RiskPill({ level }: { level?: string }) {
    if (!level) return null;
    const color = { SAFE: "var(--risk-safe)", LOW: "var(--risk-low)", MEDIUM: "var(--risk-medium)", HIGH: "var(--risk-high)", CRITICAL: "var(--risk-critical)" }[level] || "var(--text-muted)";
    return (
        <span style={{ display: "inline-block", padding: "0.15rem 0.5rem", borderRadius: "1rem", fontSize: "0.7rem", fontWeight: 600, color, background: `${color}18`, border: `1px solid ${color}40` }}>
            {level}
        </span>
    );
}

function ScoreDot({ score }: { score?: number }) {
    if (score === undefined) return null;
    const color = score >= 70 ? "var(--risk-safe)" : score >= 50 ? "var(--risk-medium)" : "var(--risk-high)";
    return (
        <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "1.1rem", fontWeight: 800, color }}>
            {score}
        </span>
    );
}

function timeAgo(ts: string): string {
    try {
        const seconds = Math.floor(parseFloat(ts));
        const date = new Date(seconds * 1000);
        const diff = Math.floor((Date.now() - date.getTime()) / 1000);
        if (diff < 60) return `${diff}s ago`;
        if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
        return date.toLocaleDateString();
    } catch {
        return ts;
    }
}

export default function HistoryPage() {
    const [messages, setMessages] = useState<AttestationMessage[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string>();
    const [topicId, setTopicId] = useState<string>();
    const [refreshing, setRefreshing] = useState(false);

    const fetchHistory = async (showRefreshing = false) => {
        if (showRefreshing) setRefreshing(true);
        else setLoading(true);
        setError(undefined);

        try {
            const res = await fetch(`${API_URL}/api/history?limit=20`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to load history");
            setMessages(data.messages || []);
            setTopicId(data.topicId);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => { fetchHistory(); }, []);

    return (
        <main style={{ minHeight: "calc(100vh - 64px)", padding: "2rem 1.5rem", maxWidth: 900, margin: "0 auto" }}>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "2rem", flexWrap: "wrap", gap: "1rem" }}>
                <div>
                    <h1 style={{ fontSize: "1.75rem", fontWeight: 800, display: "flex", alignItems: "center", gap: "0.75rem" }}>
                        <Clock size={28} style={{ color: "var(--accent-primary)" }} />
                        <span className="gradient-text">On-chain History</span>
                    </h1>
                    <p style={{ fontSize: "0.875rem", color: "var(--text-muted)", marginTop: "0.5rem" }}>
                        Every token analysis is permanently logged to Hedera HCS — immutable, verifiable, on-chain.
                    </p>
                    {topicId && (
                        <div style={{ marginTop: "0.5rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                            <Shield size={12} style={{ color: "var(--hedera-green)" }} />
                            <a
                                href={`https://hashscan.io/testnet/topic/${topicId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ fontSize: "0.7rem", color: "var(--hedera-green)", textDecoration: "none", fontFamily: "'JetBrains Mono', monospace", display: "flex", alignItems: "center", gap: 4 }}
                            >
                                Attestation Topic: {topicId} <ExternalLink size={10} />
                            </a>
                        </div>
                    )}
                </div>
                <button
                    onClick={() => fetchHistory(true)}
                    disabled={refreshing || loading}
                    className="btn-scale"
                    style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.5rem 1rem", borderRadius: "0.75rem", fontSize: "0.8rem", fontWeight: 500, background: "var(--bg-card)", border: "1px solid var(--border-color)", color: "var(--text-secondary)", cursor: "pointer", fontFamily: "inherit" }}
                >
                    <RefreshCw size={14} style={{ animation: refreshing ? "spin 1s linear infinite" : "none" }} />
                    Refresh
                </button>
            </div>

            {/* Error */}
            {error && (
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", padding: "1rem", borderRadius: "0.75rem", background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.2)", color: "var(--risk-high)", fontSize: "0.875rem", marginBottom: "1.5rem" }}>
                    <AlertTriangle size={18} />
                    {error}
                </div>
            )}

            {/* Loading skeleton */}
            {loading && (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="shimmer" style={{ height: 88, borderRadius: "0.875rem" }} />
                    ))}
                </div>
            )}

            {/* Empty state */}
            {!loading && !error && messages.length === 0 && (
                <div style={{ textAlign: "center", padding: "4rem 2rem", color: "var(--text-muted)" }}>
                    <Shield size={48} style={{ opacity: 0.15, display: "block", margin: "0 auto 1rem" }} />
                    <div style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "0.5rem" }}>No attestations yet</div>
                    <div style={{ fontSize: "0.875rem" }}>Analyse a token from the Chat page to create the first on-chain record.</div>
                </div>
            )}

            {/* Message list */}
            {!loading && messages.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {messages.map((msg, i) => (
                        <div
                            key={msg.sequenceNumber}
                            className="fade-in-up hover-card"
                            style={{ padding: "1rem 1.25rem", borderRadius: "0.875rem", background: "var(--bg-card)", border: "1px solid var(--border-color)", animationDelay: `${i * 60}ms` }}
                        >
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                                {/* Left: token info */}
                                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                                    <div style={{ width: 36, height: 36, borderRadius: "50%", background: "rgba(0,212,170,0.1)", border: "1px solid rgba(0,212,170,0.2)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                        <Shield size={16} style={{ color: "var(--hedera-green)" }} />
                                    </div>
                                    <div>
                                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                                            <code style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--text-primary)", fontFamily: "'JetBrains Mono', monospace" }}>
                                                {msg.tokenId || "Unknown token"}
                                            </code>
                                            {msg.riskLevel && <RiskPill level={msg.riskLevel} />}
                                        </div>
                                        {msg.summary && (
                                            <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 2, maxWidth: 480 }}>
                                                {msg.summary.length > 100 ? msg.summary.slice(0, 100) + "…" : msg.summary}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Right: score + meta */}
                                <div style={{ display: "flex", alignItems: "center", gap: "1.25rem", flexShrink: 0 }}>
                                    {msg.score !== undefined && <ScoreDot score={msg.score} />}
                                    <div style={{ textAlign: "right" }}>
                                        <div style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>Seq #{msg.sequenceNumber}</div>
                                        <div style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>{timeAgo(msg.consensusTimestamp)}</div>
                                    </div>
                                    <a
                                        href={msg.hashscanUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "0.3rem 0.6rem", borderRadius: "0.5rem", fontSize: "0.7rem", fontWeight: 500, color: "var(--hedera-green)", background: "rgba(0,212,170,0.08)", border: "1px solid rgba(0,212,170,0.2)", textDecoration: "none" }}
                                    >
                                        HashScan <ExternalLink size={10} />
                                    </a>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <style>{`@keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }`}</style>
        </main>
    );
}
