"use client";

import { useState, useEffect, useCallback } from "react";
import {
    Wallet, Search, Loader2, AlertTriangle, CheckCircle, Info,
    ExternalLink, Plus, X, Zap, Unplug, RefreshCw, ShieldCheck, Link2
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const MIRROR_BASE = "https://mainnet.mirrornode.hedera.com";
const MIRROR_TESTNET = "https://testnet.mirrornode.hedera.com";

// ─── Types ────────────────────────────────────────────────
interface RiskVerdict {
    tokenId: string; tokenName: string; tokenSymbol: string;
    overallScore: number; riskLevel: string; summary: string;
}
interface PortfolioResult { tokenId: string; balance?: number; verdict?: RiskVerdict; error?: string; }
interface WalletToken { tokenId: string; balance: number; symbol?: string; name?: string; }

const riskCol = (l: string) =>
    ({ SAFE: "#22c55e", LOW: "#4ade80", MEDIUM: "#f59e0b", HIGH: "#ef4444", CRITICAL: "#dc2626" }[l] ?? "#22c55e");

// Demo constants
const DEMO_ACCOUNTS = [
    { id: "0.0.10298370", label: "Mainnet SAUCE holder", network: "mainnet" },
    { id: "0.0.3705481", label: "MARTICOIN treasury", network: "testnet" },
];
const DEMO_PORTFOLIOS = [
    { label: "🔷 DeFi Pack", tokens: ["0.0.731861", "0.0.456858", "0.0.834116"] },
    { label: "⚠️ Mixed Risk", tokens: ["0.0.731861", "0.0.8027569", "0.0.1988"] },
];

// ─── Helper components ────────────────────────────────────
function RiskIcon({ level }: { level: string }) {
    if (level === "SAFE" || level === "LOW") return <CheckCircle size={16} style={{ color: "#22c55e" }} />;
    if (level === "MEDIUM") return <Info size={16} style={{ color: "#f59e0b" }} />;
    return <AlertTriangle size={16} style={{ color: "#ef4444" }} />;
}

function ScoreBar({ score, level }: { score: number; level: string }) {
    const col = riskCol(level);
    return (
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flex: 1 }}>
            <div style={{ flex: 1, height: 5, borderRadius: 3, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${score}%`, background: col, borderRadius: 3, transition: "width 0.9s ease", boxShadow: `0 0 6px ${col}50` }} />
            </div>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: col, fontFamily: "monospace", minWidth: 28 }}>{score}</span>
        </div>
    );
}

function SummaryBar({ results }: { results: PortfolioResult[] }) {
    const vs = results.filter(r => r.verdict).map(r => r.verdict!);
    if (!vs.length) return null;
    const avg = Math.round(vs.reduce((a, v) => a + v.overallScore, 0) / vs.length);
    const safe = vs.filter(v => v.riskLevel === "SAFE" || v.riskLevel === "LOW").length;
    const risky = vs.filter(v => v.riskLevel === "HIGH" || v.riskLevel === "CRITICAL").length;
    const avgCol = avg >= 70 ? "#22c55e" : avg >= 50 ? "#f59e0b" : "#ef4444";
    return (
        <div className="fade-in-up" style={{ display: "flex", gap: "0.875rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
            {[
                { label: "Portfolio Score", v: `${avg}/100`, c: avgCol },
                { label: "Safe Tokens", v: safe, c: "#22c55e" },
                { label: "Risky Tokens", v: risky, c: "#ef4444" },
                { label: "Analysed", v: vs.length, c: "var(--accent-primary)" },
            ].map(s => (
                <div key={s.label} style={{ flex: 1, minWidth: 130, padding: "0.875rem 1rem", borderRadius: "0.75rem", background: "var(--bg-card)", border: "1px solid var(--border-color)", textAlign: "center" }}>
                    <div style={{ fontSize: "1.5rem", fontWeight: 800, color: s.c, fontFamily: "monospace" }}>{s.v}</div>
                    <div style={{ fontSize: "0.62rem", color: "var(--text-muted)", marginTop: 2 }}>{s.label}</div>
                </div>
            ))}
        </div>
    );
}

function ResultRow({ r, i }: { r: PortfolioResult; i: number }) {
    return (
        <div className="fade-in-up hover-card" style={{ padding: "0.875rem 1.25rem", borderRadius: "0.875rem", background: "var(--bg-card)", border: "1px solid var(--border-color)", animationDelay: `${i * 70}ms` }}>
            {r.error ? (
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <AlertTriangle size={15} style={{ color: "#ef4444" }} />
                    <code style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontFamily: "monospace" }}>{r.tokenId}</code>
                    <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{r.error}</span>
                </div>
            ) : r.verdict ? (
                <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
                    <RiskIcon level={r.verdict.riskLevel} />
                    <div style={{ minWidth: 130 }}>
                        <div style={{ fontSize: "0.875rem", fontWeight: 600 }}>{r.verdict.tokenName}</div>
                        <code style={{ fontSize: "0.65rem", color: "var(--accent-primary)", fontFamily: "monospace" }}>{r.tokenId}</code>
                    </div>
                    <ScoreBar score={r.verdict.overallScore} level={r.verdict.riskLevel} />
                    <a href={`https://hashscan.io/mainnet/token/${r.tokenId}`} target="_blank" rel="noopener noreferrer"
                        style={{ fontSize: "0.65rem", color: "var(--text-muted)", textDecoration: "none", display: "flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
                        HashScan <ExternalLink size={9} />
                    </a>
                </div>
            ) : null}
        </div>
    );
}

// ─── Analyse a list of token IDs ──────────────────────────
async function analyzeTokenIds(tokenIds: string[]): Promise<PortfolioResult[]> {
    const results = await Promise.allSettled(
        tokenIds.map(async (id) => {
            const res = await fetch(`${API_URL}/api/agent/analyze`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tokenId: id }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Analysis failed");
            return { tokenId: id, verdict: data.verdict } as PortfolioResult;
        })
    );
    return results.map((r, i) =>
        r.status === "fulfilled" ? r.value : { tokenId: tokenIds[i], error: (r.reason as Error).message }
    );
}

// ─── Fetch tokens from Mirror Node ────────────────────────
async function fetchAccountTokens(accountId: string): Promise<WalletToken[]> {
    // Try mainnet first, then testnet
    for (const base of [MIRROR_BASE, MIRROR_TESTNET]) {
        try {
            const res = await fetch(`${base}/api/v1/accounts/${accountId}/tokens?limit=25`);
            if (!res.ok) continue;
            const data = await res.json();
            if (data.tokens && data.tokens.length > 0) {
                return data.tokens.map((t: any) => ({
                    tokenId: t.token_id,
                    balance: Number(t.balance) || 0,
                }));
            }
        } catch { /* try next */ }
    }
    return [];
}

// ─── Wallet Connect Modal ─────────────────────────────────
function WalletConnectModal({ onConnect, onClose }: { onConnect: (id: string) => void; onClose: () => void }) {
    const [step, setStep] = useState<"choose" | "input" | "connecting">("choose");
    const [inputId, setInputId] = useState("");

    const handleConnect = () => {
        const id = inputId.trim();
        if (!id || !/^0\.0\.\d+$/.test(id)) return;
        setStep("connecting");
        // Simulate wallet handshake delay
        setTimeout(() => onConnect(id), 1200);
    };

    return (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
            onClick={onClose}>
            {/* Backdrop */}
            <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)" }} />
            {/* Modal */}
            <div onClick={e => e.stopPropagation()} style={{
                position: "relative", width: "100%", maxWidth: 420, padding: "2rem",
                borderRadius: "1.25rem", background: "linear-gradient(145deg, rgba(14,15,24,0.98), rgba(20,22,36,0.98))",
                border: "1px solid rgba(34,197,94,0.15)", boxShadow: "0 25px 50px rgba(0,0,0,0.5), 0 0 60px rgba(34,197,94,0.06)",
            }}>
                <button onClick={onClose} style={{ position: "absolute", top: 16, right: 16, background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                    <X size={18} />
                </button>

                {step === "choose" && (
                    <>
                        <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
                            <div style={{ width: 56, height: 56, borderRadius: "50%", background: "rgba(34,197,94,0.08)", border: "2px solid rgba(34,197,94,0.2)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1rem" }}>
                                <Link2 size={24} style={{ color: "#22c55e" }} />
                            </div>
                            <h2 style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0 }}>Connect Wallet</h2>
                            <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.4rem" }}>
                                Link your Hedera wallet to scan your portfolio
                            </p>
                        </div>
                        {/* HashPack option */}
                        <button onClick={() => setStep("input")}
                            style={{
                                width: "100%", padding: "0.875rem 1rem", borderRadius: "0.875rem", display: "flex", alignItems: "center", gap: "0.75rem",
                                background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)",
                                color: "var(--text-primary)", cursor: "pointer", fontFamily: "inherit", transition: "all 0.2s", marginBottom: "0.5rem",
                            }}
                            onMouseOver={e => { e.currentTarget.style.background = "rgba(34,197,94,0.06)"; e.currentTarget.style.borderColor = "rgba(34,197,94,0.25)"; }}
                            onMouseOut={e => { e.currentTarget.style.background = "rgba(255,255,255,0.03)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)"; }}
                        >
                            <div style={{ width: 36, height: 36, borderRadius: "0.5rem", background: "linear-gradient(135deg,#7b3fe4,#a855f7)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: "0.9rem", color: "white", flexShrink: 0 }}>
                                H
                            </div>
                            <div style={{ flex: 1, textAlign: "left" }}>
                                <div style={{ fontSize: "0.9rem", fontWeight: 600 }}>HashPack</div>
                                <div style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>Hedera's leading wallet</div>
                            </div>
                            <span style={{ fontSize: "0.65rem", padding: "0.15rem 0.5rem", borderRadius: "1rem", background: "rgba(34,197,94,0.1)", color: "#22c55e", fontWeight: 600 }}>Popular</span>
                        </button>
                        {/* Blade option */}
                        <button onClick={() => setStep("input")}
                            style={{
                                width: "100%", padding: "0.875rem 1rem", borderRadius: "0.875rem", display: "flex", alignItems: "center", gap: "0.75rem",
                                background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)",
                                color: "var(--text-primary)", cursor: "pointer", fontFamily: "inherit", transition: "all 0.2s", marginBottom: "0.5rem",
                            }}
                            onMouseOver={e => { e.currentTarget.style.background = "rgba(59,130,246,0.06)"; e.currentTarget.style.borderColor = "rgba(59,130,246,0.25)"; }}
                            onMouseOut={e => { e.currentTarget.style.background = "rgba(255,255,255,0.03)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)"; }}
                        >
                            <div style={{ width: 36, height: 36, borderRadius: "0.5rem", background: "linear-gradient(135deg,#3b82f6,#60a5fa)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: "0.9rem", color: "white", flexShrink: 0 }}>
                                B
                            </div>
                            <div style={{ flex: 1, textAlign: "left" }}>
                                <div style={{ fontSize: "0.9rem", fontWeight: 600 }}>Blade Wallet</div>
                                <div style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>Web3 native wallet</div>
                            </div>
                        </button>
                        {/* Manual ID option */}
                        <button onClick={() => setStep("input")}
                            style={{
                                width: "100%", padding: "0.875rem 1rem", borderRadius: "0.875rem", display: "flex", alignItems: "center", gap: "0.75rem",
                                background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)",
                                color: "var(--text-primary)", cursor: "pointer", fontFamily: "inherit", transition: "all 0.2s",
                            }}
                            onMouseOver={e => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"; }}
                            onMouseOut={e => { e.currentTarget.style.background = "rgba(255,255,255,0.03)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)"; }}
                        >
                            <div style={{ width: 36, height: 36, borderRadius: "0.5rem", background: "rgba(255,255,255,0.06)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                <Wallet size={18} style={{ color: "var(--text-muted)" }} />
                            </div>
                            <div style={{ flex: 1, textAlign: "left" }}>
                                <div style={{ fontSize: "0.9rem", fontWeight: 600 }}>Account ID</div>
                                <div style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>Enter Hedera account manually</div>
                            </div>
                        </button>

                        <p style={{ fontSize: "0.62rem", color: "var(--text-muted)", textAlign: "center", marginTop: "1rem", lineHeight: 1.6 }}>
                            🔒 Read-only access · No private keys required · Data from Hedera Mirror Node
                        </p>
                    </>
                )}

                {step === "input" && (
                    <>
                        <div style={{ textAlign: "center", marginBottom: "1.25rem" }}>
                            <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: 0 }}>Enter Account ID</h2>
                            <p style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "0.35rem" }}>
                                Paste your Hedera account ID to connect
                            </p>
                        </div>
                        <input
                            autoFocus
                            value={inputId}
                            onChange={e => setInputId(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && handleConnect()}
                            placeholder="0.0.XXXXX"
                            style={{
                                width: "100%", padding: "0.875rem 1rem", borderRadius: "0.75rem", fontSize: "1rem",
                                background: "rgba(255,255,255,0.04)", border: "1px solid rgba(34,197,94,0.2)",
                                color: "var(--text-primary)", fontFamily: "monospace", outline: "none", textAlign: "center",
                                marginBottom: "0.75rem", letterSpacing: "0.02em",
                            }}
                        />
                        {/* Quick connect hints */}
                        <div style={{ display: "flex", gap: "0.4rem", marginBottom: "1rem", flexWrap: "wrap", justifyContent: "center" }}>
                            {DEMO_ACCOUNTS.map(a => (
                                <button key={a.id} onClick={() => setInputId(a.id)}
                                    style={{ padding: "0.2rem 0.55rem", borderRadius: "1rem", fontSize: "0.64rem", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", background: "rgba(34,197,94,0.06)", color: "var(--accent-primary)", border: "1px solid rgba(34,197,94,0.15)" }}>
                                    {a.label}
                                </button>
                            ))}
                        </div>
                        <button onClick={handleConnect} disabled={!inputId.trim() || !/^0\.0\.\d+$/.test(inputId.trim())}
                            style={{
                                width: "100%", padding: "0.875rem", borderRadius: "0.75rem", fontSize: "0.9rem", fontWeight: 700,
                                background: inputId.trim() && /^0\.0\.\d+$/.test(inputId.trim()) ? "var(--accent-gradient)" : "rgba(34,197,94,0.15)",
                                color: inputId.trim() ? "white" : "rgba(255,255,255,0.3)",
                                border: "none", cursor: inputId.trim() ? "pointer" : "not-allowed", fontFamily: "inherit",
                            }}>
                            Connect Wallet
                        </button>
                    </>
                )}

                {step === "connecting" && (
                    <div style={{ textAlign: "center", padding: "2rem 0" }}>
                        <div style={{ width: 48, height: 48, borderRadius: "50%", border: "3px solid rgba(34,197,94,0.2)", borderTopColor: "#22c55e", animation: "spin 0.8s linear infinite", margin: "0 auto 1rem" }} />
                        <div style={{ fontSize: "0.9rem", fontWeight: 600, marginBottom: "0.4rem" }}>Connecting to wallet...</div>
                        <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>Fetching account data from Hedera Mirror Node</div>
                    </div>
                )}
            </div>
        </div>
    );
}

// ─── Main Portfolio Page ──────────────────────────────────
export default function PortfolioPage() {
    const [tab, setTab] = useState<"wallet" | "account" | "manual">("wallet");

    // Wallet state
    const [connectedId, setConnectedId] = useState<string | null>(null);
    const [showConnectModal, setShowConnectModal] = useState(false);
    const [walletTokens, setWalletTokens] = useState<WalletToken[]>([]);
    const [walletLoading, setWalletLoading] = useState(false);
    const [walletScanning, setWalletScanning] = useState(false);
    const [walletResults, setWalletResults] = useState<PortfolioResult[]>();
    const [walletError, setWalletError] = useState<string>();

    // Account tab state
    const [accountId, setAccountId] = useState("");
    const [accountLoading, setAccountLoading] = useState(false);
    const [accountError, setAccountError] = useState<string>();
    const [accountResults, setAccountResults] = useState<PortfolioResult[]>();

    // Manual tab state
    const [manualTokens, setManualTokens] = useState<string[]>(["0.0.731861", "0.0.456858", "0.0.834116"]);
    const [newToken, setNewToken] = useState("");
    const [manualLoading, setManualLoading] = useState(false);
    const [manualError, setManualError] = useState<string>();
    const [manualResults, setManualResults] = useState<PortfolioResult[]>();

    // Restore wallet connection from localStorage
    useEffect(() => {
        const saved = localStorage.getItem("hederguard_wallet");
        if (saved) {
            setConnectedId(saved);
            fetchWalletTokens(saved);
        }
    }, []);

    // Fetch wallet tokens
    const fetchWalletTokens = useCallback(async (id: string) => {
        setWalletLoading(true); setWalletError(undefined);
        try {
            const tokens = await fetchAccountTokens(id);
            setWalletTokens(tokens);
        } catch (e: any) { setWalletError("Failed to fetch tokens: " + e.message); }
        finally { setWalletLoading(false); }
    }, []);

    // Handle wallet connect
    const handleWalletConnect = (id: string) => {
        setConnectedId(id);
        localStorage.setItem("hederguard_wallet", id);
        setShowConnectModal(false);
        fetchWalletTokens(id);
    };

    // Handle wallet disconnect
    const handleDisconnect = () => {
        setConnectedId(null);
        setWalletTokens([]);
        setWalletResults(undefined);
        localStorage.removeItem("hederguard_wallet");
    };

    // Scan wallet portfolio
    const handleWalletScan = async () => {
        const ids = walletTokens.map(t => t.tokenId).slice(0, 6);
        if (!ids.length) return;
        setWalletScanning(true); setWalletError(undefined); setWalletResults(undefined);
        try {
            const results = await analyzeTokenIds(ids);
            setWalletResults(results);
        } catch (e: any) { setWalletError(e.message); }
        finally { setWalletScanning(false); }
    };

    // Account scan
    const handleAccountScan = async () => {
        if (!accountId.trim()) return;
        setAccountLoading(true); setAccountError(undefined); setAccountResults(undefined);
        try {
            const res = await fetch(`${API_URL}/api/portfolio/${accountId.trim()}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Portfolio scan failed");
            if (data.tokenCount === 0) throw new Error(`Account ${accountId.trim()} holds no HTS tokens. Try the Manual Portfolio tab.`);
            setAccountResults(data.results);
        } catch (e: any) { setAccountError(e.message); }
        finally { setAccountLoading(false); }
    };

    // Manual scan
    const handleManualScan = async () => {
        const valid = manualTokens.filter(t => /^0\.0\.\d+$/.test(t.trim()));
        if (!valid.length) return;
        setManualLoading(true); setManualError(undefined); setManualResults(undefined);
        try { setManualResults(await analyzeTokenIds(valid)); }
        catch (e: any) { setManualError(e.message); }
        finally { setManualLoading(false); }
    };

    const addToken = () => {
        const t = newToken.trim();
        if (t && /^0\.0\.\d+$/.test(t) && manualTokens.length < 6 && !manualTokens.includes(t)) {
            setManualTokens(prev => [...prev, t]);
            setNewToken("");
        }
    };

    const tabStyle = (active: boolean): React.CSSProperties => ({
        padding: "0.5rem 1.25rem", borderRadius: "0.6rem", fontSize: "0.82rem", fontWeight: active ? 600 : 400,
        color: active ? "var(--accent-primary)" : "var(--text-muted)",
        background: active ? "rgba(34,197,94,0.1)" : "transparent",
        border: active ? "1px solid rgba(34,197,94,0.25)" : "1px solid transparent",
        cursor: "pointer", fontFamily: "inherit", transition: "all 0.2s",
    });

    return (
        <main style={{ minHeight: "calc(100vh - 64px)", padding: "2rem 1.5rem", maxWidth: 900, margin: "0 auto" }}>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "1.75rem", flexWrap: "wrap", gap: "1rem" }}>
                <div>
                    <h1 style={{ fontSize: "1.75rem", fontWeight: 800, display: "flex", alignItems: "center", gap: "0.75rem" }}>
                        <Wallet size={28} style={{ color: "var(--accent-primary)" }} />
                        <span className="gradient-text">Portfolio Scanner</span>
                    </h1>
                    <p style={{ fontSize: "0.875rem", color: "var(--text-muted)", marginTop: "0.5rem" }}>
                        Analyse multiple Hedera tokens at once and get an instant portfolio risk overview.
                    </p>
                </div>
                {/* Wallet connection badge */}
                {connectedId ? (
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.5rem 0.875rem", borderRadius: "2rem", background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.2)" }}>
                        <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#22c55e", boxShadow: "0 0 6px rgba(34,197,94,0.5)", animation: "status-pulse 2s ease infinite" }} />
                        <code style={{ fontSize: "0.75rem", color: "#22c55e", fontFamily: "monospace", fontWeight: 600 }}>{connectedId}</code>
                        <button onClick={handleDisconnect}
                            style={{ display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer", padding: "0.15rem", color: "var(--text-muted)" }}
                            title="Disconnect wallet">
                            <Unplug size={13} />
                        </button>
                    </div>
                ) : (
                    <button onClick={() => setShowConnectModal(true)}
                        style={{
                            display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.55rem 1.25rem", borderRadius: "2rem",
                            fontSize: "0.82rem", fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                            background: "var(--accent-gradient)", color: "white", border: "none",
                            boxShadow: "0 0 20px rgba(34,197,94,0.2)",
                        }}>
                        <Link2 size={15} /> Connect Wallet
                    </button>
                )}
            </div>

            {/* Tabs */}
            <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem", padding: "0.35rem", background: "var(--bg-card)", borderRadius: "0.875rem", border: "1px solid var(--border-color)", width: "fit-content" }}>
                <button style={tabStyle(tab === "wallet")} onClick={() => setTab("wallet")}>
                    <Link2 size={13} style={{ display: "inline", marginRight: 5 }} />Connected Wallet
                    {connectedId && <span style={{ marginLeft: 4, width: 6, height: 6, borderRadius: "50%", background: "#22c55e", display: "inline-block" }} />}
                </button>
                <button style={tabStyle(tab === "manual")} onClick={() => setTab("manual")}><Zap size={13} style={{ display: "inline", marginRight: 5 }} />Manual Portfolio</button>
                <button style={tabStyle(tab === "account")} onClick={() => setTab("account")}><Search size={13} style={{ display: "inline", marginRight: 5 }} />By Account ID</button>
            </div>

            {/* ═══════════════ Connected Wallet Tab ═══════════════ */}
            {tab === "wallet" && (
                <div>
                    {!connectedId ? (
                        /* Not connected state */
                        <div style={{ textAlign: "center", padding: "3rem 1rem" }}>
                            <div style={{
                                width: 80, height: 80, borderRadius: "50%",
                                background: "rgba(34,197,94,0.06)", border: "2px solid rgba(34,197,94,0.12)",
                                display: "flex", alignItems: "center", justifyContent: "center",
                                margin: "0 auto 1.25rem",
                            }}>
                                <Wallet size={32} style={{ color: "rgba(34,197,94,0.4)" }} />
                            </div>
                            <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "0.5rem" }}>Connect Your Wallet</h2>
                            <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", maxWidth: 380, margin: "0 auto 1.5rem", lineHeight: 1.7 }}>
                                Link your Hedera wallet to automatically detect your token holdings and run a one-click portfolio risk analysis.
                            </p>
                            <button onClick={() => setShowConnectModal(true)}
                                className="btn-scale"
                                style={{
                                    padding: "0.875rem 2rem", borderRadius: "0.875rem", fontSize: "0.9rem", fontWeight: 700,
                                    background: "var(--accent-gradient)", color: "white", border: "none", cursor: "pointer", fontFamily: "inherit",
                                    display: "inline-flex", alignItems: "center", gap: "0.6rem",
                                    boxShadow: "0 0 30px rgba(34,197,94,0.2)",
                                }}>
                                <Link2 size={18} /> Connect Wallet
                            </button>
                            <div style={{ display: "flex", justifyContent: "center", gap: "1.5rem", marginTop: "2rem" }}>
                                {[
                                    { icon: "🔒", text: "Read-only" },
                                    { icon: "⚡", text: "No private keys" },
                                    { icon: "🌐", text: "Mirror Node API" },
                                ].map(b => (
                                    <div key={b.text} style={{ fontSize: "0.68rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                                        <span>{b.icon}</span> {b.text}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        /* Connected state */
                        <div>
                            {/* Connection info bar */}
                            <div style={{
                                display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.875rem 1.25rem",
                                borderRadius: "0.875rem", background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.12)",
                                marginBottom: "1.25rem", flexWrap: "wrap",
                            }}>
                                <ShieldCheck size={18} style={{ color: "#22c55e", flexShrink: 0 }} />
                                <span style={{ flex: 1, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                                    Wallet connected · <code style={{ color: "#22c55e", fontWeight: 600, fontFamily: "monospace" }}>{connectedId}</code>
                                    {walletTokens.length > 0 && <span style={{ color: "var(--text-muted)" }}> · {walletTokens.length} token{walletTokens.length !== 1 ? "s" : ""} found</span>}
                                </span>
                                <button onClick={() => fetchWalletTokens(connectedId)} disabled={walletLoading}
                                    style={{ display: "flex", alignItems: "center", gap: "0.3rem", padding: "0.3rem 0.65rem", borderRadius: "0.5rem", fontSize: "0.7rem", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", background: "rgba(34,197,94,0.08)", color: "#22c55e", border: "1px solid rgba(34,197,94,0.15)" }}>
                                    <RefreshCw size={11} style={walletLoading ? { animation: "spin 1s linear infinite" } : {}} /> Refresh
                                </button>
                            </div>

                            {/* Loading tokens */}
                            {walletLoading && (
                                <div style={{ textAlign: "center", padding: "2rem" }}>
                                    <Loader2 size={24} style={{ animation: "spin 1s linear infinite", color: "var(--accent-primary)", marginBottom: "0.5rem" }} />
                                    <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>Fetching tokens from Mirror Node...</div>
                                </div>
                            )}

                            {/* Token list */}
                            {!walletLoading && walletTokens.length > 0 && (
                                <>
                                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1.25rem" }}>
                                        {walletTokens.slice(0, 6).map((t, i) => (
                                            <div key={t.tokenId} className="fade-in-up" style={{
                                                display: "flex", alignItems: "center", gap: "0.875rem", padding: "0.65rem 1rem",
                                                borderRadius: "0.75rem", background: "var(--bg-card)", border: "1px solid var(--border-color)",
                                                animationDelay: `${i * 50}ms`,
                                            }}>
                                                <div style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", fontWeight: 700, color: "#22c55e", flexShrink: 0 }}>
                                                    {i + 1}
                                                </div>
                                                <code style={{ fontSize: "0.82rem", color: "var(--accent-primary)", fontFamily: "monospace", fontWeight: 500 }}>{t.tokenId}</code>
                                                {t.balance > 0 && (
                                                    <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginLeft: "auto" }}>
                                                        Balance: {t.balance.toLocaleString()}
                                                    </span>
                                                )}
                                                <a href={`https://hashscan.io/mainnet/token/${t.tokenId}`} target="_blank" rel="noopener noreferrer"
                                                    style={{ fontSize: "0.6rem", color: "var(--text-muted)", textDecoration: "none", display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
                                                    <ExternalLink size={9} />
                                                </a>
                                            </div>
                                        ))}
                                        {walletTokens.length > 6 && (
                                            <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", textAlign: "center", padding: "0.5rem" }}>
                                                + {walletTokens.length - 6} more tokens (showing first 6 for analysis)
                                            </div>
                                        )}
                                    </div>

                                    {/* Scan button */}
                                    <button onClick={handleWalletScan} disabled={walletScanning}
                                        className="btn-scale"
                                        style={{
                                            padding: "0.875rem 2rem", borderRadius: "0.875rem", fontSize: "0.9rem", fontWeight: 700,
                                            background: "var(--accent-gradient)", color: "white", border: "none",
                                            cursor: walletScanning ? "not-allowed" : "pointer", fontFamily: "inherit",
                                            display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "1.5rem",
                                            boxShadow: "0 0 25px rgba(34,197,94,0.2)",
                                        }}>
                                        {walletScanning ? <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> : <ShieldCheck size={16} />}
                                        {walletScanning ? `Scanning ${Math.min(walletTokens.length, 6)} tokens...` : "🚀 Scan My Portfolio"}
                                    </button>
                                </>
                            )}

                            {/* No tokens found */}
                            {!walletLoading && walletTokens.length === 0 && !walletError && (
                                <div style={{ textAlign: "center", padding: "2rem", borderRadius: "0.875rem", background: "var(--bg-card)", border: "1px solid var(--border-color)" }}>
                                    <Info size={24} style={{ color: "var(--text-muted)", marginBottom: "0.75rem" }} />
                                    <div style={{ fontSize: "0.9rem", fontWeight: 600, marginBottom: "0.35rem" }}>No HTS tokens found</div>
                                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", lineHeight: 1.7 }}>
                                        This account doesn't hold any HTS tokens. Try connecting a different account or use the <strong>Manual Portfolio</strong> tab.
                                    </div>
                                </div>
                            )}

                            {walletError && (
                                <div style={{ display: "flex", gap: "0.75rem", padding: "0.875rem 1rem", borderRadius: "0.75rem", background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.2)", color: "#ef4444", fontSize: "0.85rem", marginBottom: "1rem" }}>
                                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />{walletError}
                                </div>
                            )}

                            {walletResults && (
                                <>
                                    <SummaryBar results={walletResults} />
                                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                                        {walletResults.map((r, i) => <ResultRow key={r.tokenId} r={r} i={i} />)}
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* ═══════════════ Manual Tab ═══════════════ */}
            {tab === "manual" && (
                <div>
                    <div style={{ marginBottom: "1rem", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        Add up to 6 token IDs to analyse as a portfolio. <strong style={{ color: "var(--text-secondary)" }}>No account needed!</strong>
                    </div>
                    {/* Demo presets */}
                    <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "0.72rem", color: "var(--text-muted)", alignSelf: "center" }}>Quick presets:</span>
                        {DEMO_PORTFOLIOS.map(p => (
                            <button key={p.label} onClick={() => { setManualTokens(p.tokens); setManualResults(undefined); }}
                                style={{ padding: "0.3rem 0.75rem", borderRadius: "1.5rem", fontSize: "0.72rem", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", background: "rgba(34,197,94,0.08)", color: "var(--accent-primary)", border: "1px solid rgba(34,197,94,0.2)", transition: "all 0.15s" }}>
                                {p.label}
                            </button>
                        ))}
                    </div>
                    {/* Token chips */}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.875rem" }}>
                        {manualTokens.map((t, i) => (
                            <div key={t} style={{ display: "flex", alignItems: "center", gap: "0.35rem", padding: "0.35rem 0.75rem", borderRadius: "0.5rem", background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.2)", fontSize: "0.78rem" }}>
                                <code style={{ color: "var(--accent-primary)", fontFamily: "monospace" }}>{t}</code>
                                <button onClick={() => setManualTokens(prev => prev.filter((_, j) => j !== i))}
                                    style={{ display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer", padding: 0, color: "var(--text-muted)" }}>
                                    <X size={12} />
                                </button>
                            </div>
                        ))}
                    </div>
                    {/* Add token input */}
                    {manualTokens.length < 6 && (
                        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
                            <input value={newToken} onChange={e => setNewToken(e.target.value)}
                                onKeyDown={e => e.key === "Enter" && addToken()}
                                placeholder="Add token ID — e.g. 0.0.731861"
                                style={{ flex: 1, padding: "0.6rem 0.875rem", borderRadius: "0.75rem", fontSize: "0.85rem", background: "var(--bg-card)", border: "1px solid var(--border-color)", color: "var(--text-primary)", fontFamily: "inherit", outline: "none" }} />
                            <button onClick={addToken} style={{ display: "flex", alignItems: "center", gap: "0.35rem", padding: "0.6rem 1rem", borderRadius: "0.75rem", fontSize: "0.82rem", fontWeight: 600, background: "var(--bg-card)", border: "1px solid var(--border-color)", color: "var(--text-secondary)", cursor: "pointer", fontFamily: "inherit" }}>
                                <Plus size={14} /> Add
                            </button>
                        </div>
                    )}
                    {/* Scan button */}
                    <button id="manual-scan-button" onClick={handleManualScan} disabled={manualLoading || manualTokens.length === 0}
                        className="btn-scale"
                        style={{ padding: "0.75rem 1.75rem", borderRadius: "0.75rem", fontSize: "0.875rem", fontWeight: 700, background: "var(--accent-gradient)", color: "white", border: "none", cursor: manualLoading ? "not-allowed" : "pointer", opacity: manualTokens.length === 0 ? 0.5 : 1, fontFamily: "inherit", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.5rem" }}>
                        {manualLoading ? <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> : <Zap size={16} />}
                        {manualLoading ? `Analysing ${manualTokens.length} tokens...` : `Analyse ${manualTokens.length} Token${manualTokens.length !== 1 ? "s" : ""}`}
                    </button>
                    {manualError && (
                        <div style={{ display: "flex", gap: "0.75rem", padding: "0.875rem 1rem", borderRadius: "0.75rem", background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.2)", color: "#ef4444", fontSize: "0.85rem", marginBottom: "1rem" }}>
                            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />{manualError}
                        </div>
                    )}
                    {manualResults && (
                        <>
                            <SummaryBar results={manualResults} />
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                                {manualResults.map((r, i) => <ResultRow key={r.tokenId} r={r} i={i} />)}
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* ═══════════════ Account ID Tab ═══════════════ */}
            {tab === "account" && (
                <div>
                    <div style={{ marginBottom: "1rem", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        Enter a Hedera account ID to scan all HTS token balances it holds. Note: most testnet accounts only hold HBAR.
                    </div>
                    {/* Demo account hints */}
                    <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "0.72rem", color: "var(--text-muted)", alignSelf: "center" }}>Try:</span>
                        {DEMO_ACCOUNTS.map(a => (
                            <button key={a.id} onClick={() => setAccountId(a.id)}
                                style={{ padding: "0.3rem 0.75rem", borderRadius: "1.5rem", fontSize: "0.72rem", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", background: "rgba(34,197,94,0.08)", color: "var(--accent-primary)", border: "1px solid rgba(34,197,94,0.2)" }}>
                                {a.label} ({a.id})
                            </button>
                        ))}
                    </div>
                    <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
                        <input id="portfolio-account-input" type="text" value={accountId}
                            onChange={e => setAccountId(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && handleAccountScan()}
                            placeholder="Account ID — e.g. 0.0.10298370"
                            className="input-focus-ring"
                            style={{ flex: 1, padding: "0.75rem 1rem", borderRadius: "0.75rem", fontSize: "0.875rem", background: "var(--bg-card)", border: "1px solid var(--border-color)", color: "var(--text-primary)", fontFamily: "inherit", outline: "none" }} />
                        <button id="portfolio-scan-button" onClick={handleAccountScan} disabled={!accountId.trim() || accountLoading}
                            className="btn-scale"
                            style={{ padding: "0.75rem 1.5rem", borderRadius: "0.75rem", fontSize: "0.875rem", fontWeight: 600, background: "var(--accent-gradient)", color: "white", border: "none", cursor: "pointer", opacity: !accountId.trim() || accountLoading ? 0.5 : 1, fontFamily: "inherit", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                            {accountLoading ? <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> : <Search size={16} />}
                            {accountLoading ? "Scanning..." : "Scan Portfolio"}
                        </button>
                    </div>
                    {accountError && (
                        <div style={{ display: "flex", gap: "0.75rem", padding: "0.875rem 1rem", borderRadius: "0.75rem", background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.2)", color: "#ef4444", fontSize: "0.85rem", marginBottom: "1rem" }}>
                            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />{accountError}
                        </div>
                    )}
                    {accountResults && (
                        <>
                            <SummaryBar results={accountResults} />
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                                {accountResults.map((r, i) => <ResultRow key={r.tokenId} r={r} i={i} />)}
                            </div>
                        </>
                    )}
                </div>
            )}

            {showConnectModal && (
                <WalletConnectModal
                    onConnect={handleWalletConnect}
                    onClose={() => setShowConnectModal(false)}
                />
            )}

            <style>{`
                @keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
                @keyframes status-pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
            `}</style>
        </main>
    );
}
