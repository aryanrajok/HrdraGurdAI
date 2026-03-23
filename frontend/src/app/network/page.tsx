"use client";

import { useState, useEffect, useCallback } from "react";
import { Shield, Users, ArrowUpRight, Award, Zap, ExternalLink, Activity, Coins, TrendingUp, Network, Plus, ThumbsUp, Send, Loader2, CheckCircle, AlertTriangle, X } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// ─── Clean ugly Ethereum/Solidity errors into readable messages ──
function cleanError(raw: string): string {
    if (!raw) return "An unknown error occurred.";
    // Already registered
    if (raw.includes("already registered") || raw.includes("Agent already")) return "This agent is already registered on-chain. Each wallet can only register once.";
    // Revert without reason
    if (raw.includes("transaction execution reverted") || raw.includes("CALL_EXCEPTION")) return "Transaction reverted on-chain. The agent wallet may already be registered, or the contract rejected the call.";
    // Insufficient funds
    if (raw.includes("insufficient funds") || raw.includes("INSUFFICIENT")) return "Insufficient HBAR balance in the backend wallet. Fund the testnet account via the Hedera faucet.";
    // Gas estimation
    if (raw.includes("gas") && raw.includes("exceed")) return "Transaction ran out of gas. The contract may be rejecting this input.";
    // Network issues
    if (raw.includes("ECONNREFUSED") || raw.includes("network") || raw.includes("timeout")) return "Could not reach the Hedera network. Check your internet connection and try again.";
    // Rate limit
    if (raw.includes("429") || raw.includes("rate")) return "Too many requests. Please wait a moment and try again.";
    // Fallback: truncate long messages
    if (raw.length > 120) return raw.slice(0, 110).replace(/[{"\[].*/g, "").trim() + "…";
    return raw;
}

interface AgentInfo {
    address: string;
    hederaId: string;
    name: string;
    specialty: string;
    reputation: number;
    reputationPct: string;
    totalVerdicts: number;
    endorsements: number;
    disputes: number;
    delegationsCompleted: number;
    active: boolean;
}

interface NetworkStats {
    totalAgents: number;
    totalDelegations: number;
    totalEndorsements: number;
    networkHealth: string;
    avgReputation: number;
    guardToken: string | null;
    contract: { address: string; hashscanUrl: string } | null;
    architecture: {
        capabilities: string[];
        hederaServices: string[];
    };
}

interface Tokenomics {
    token: { id: string; symbol: string; name: string; maxSupply: string; hashscanUrl: string | null };
    economy: Record<string, string>;
    allocation: Record<string, string>;
    ecosystemImpact: {
        tpsContribution: string;
        accountCreation: string;
        networkActivity: string;
        hederaServicesUsed: number;
    };
}

// ─── Toast Notification ──────────────────────────────────
function Toast({ msg, type, onClose }: { msg: string; type: "success" | "error"; onClose: () => void }) {
    const col = type === "success" ? "#22c55e" : "#ef4444";
    const Icon = type === "success" ? CheckCircle : AlertTriangle;
    useEffect(() => { const t = setTimeout(onClose, 6000); return () => clearTimeout(t); }, [onClose]);
    return (
        <div className="fade-in-up" style={{ position: "fixed", bottom: 24, right: 24, zIndex: 999, display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.875rem 1.25rem", borderRadius: "0.875rem", background: "rgba(14,15,24,0.95)", border: `1px solid ${col}30`, backdropFilter: "blur(16px)", maxWidth: 420, boxShadow: `0 8px 32px ${col}20` }}>
            <Icon size={16} style={{ color: col, flexShrink: 0 }} />
            <span style={{ fontSize: "0.8rem", color: "rgba(255,255,255,0.8)", flex: 1 }}>{msg}</span>
            <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 0 }}><X size={14} /></button>
        </div>
    );
}

// ─── Reputation bar ──────────────────────────────────────
function RepBar({ value }: { value: number }) {
    const pct = (value / 10000) * 100;
    const col = pct >= 80 ? "#22c55e" : pct >= 60 ? "#f59e0b" : "#ef4444";
    return (
        <div style={{ height: 6, background: "rgba(255,255,255,0.06)", borderRadius: 3, overflow: "hidden", width: "100%" }}>
            <div style={{ height: "100%", width: `${pct}%`, background: col, borderRadius: 3, transition: "width 1s ease", boxShadow: `0 0 8px ${col}55` }} />
        </div>
    );
}

// ─── Stat Card ───────────────────────────────────────────
function StatCard({ icon: Icon, label, value, sub, color }: { icon: any; label: string; value: string | number; sub?: string; color: string }) {
    return (
        <div style={{ padding: "1.25rem", borderRadius: "1rem", background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)", backdropFilter: "blur(10px)", flex: "1 1 200px", minWidth: 180 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.75rem" }}>
                <div style={{ width: 32, height: 32, borderRadius: "0.5rem", background: `${color}15`, border: `1px solid ${color}30`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Icon size={16} style={{ color }} />
                </div>
                <span style={{ fontSize: "0.7rem", color: "rgba(255,255,255,0.4)", textTransform: "uppercase" as const, letterSpacing: "0.1em" }}>{label}</span>
            </div>
            <div style={{ fontSize: "1.5rem", fontWeight: 800, color, fontFamily: "'JetBrains Mono',monospace" }}>{value}</div>
            {sub && <div style={{ fontSize: "0.65rem", color: "rgba(255,255,255,0.3)", marginTop: 4 }}>{sub}</div>}
        </div>
    );
}

// ─── Health Badge ────────────────────────────────────────
function HealthBadge({ health }: { health: string }) {
    const col = health === "excellent" ? "#22c55e" : health === "good" ? "#4ade80" : "#f59e0b";
    return (
        <span style={{ padding: "0.2rem 0.65rem", borderRadius: "1rem", fontSize: "0.65rem", fontWeight: 700, background: `${col}15`, color: col, border: `1px solid ${col}30`, textTransform: "uppercase" as const, letterSpacing: "0.08em" }}>
            ● {health}
        </span>
    );
}

// ─── Registration Modal ─────────────────────────────────
function RegisterModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: (msg: string) => void }) {
    const [name, setName] = useState("");
    const [specialty, setSpecialty] = useState("Token Risk Analysis");
    const [hederaId, setHederaId] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string>();

    const specialties = [
        "Token Risk Analysis",
        "Smart Contract Auditing",
        "DeFi Protocol Analysis",
        "NFT Collection Verification",
        "Liquidity Pool Monitoring",
        "Whale Activity Tracking",
        "Governance Analysis",
        "Cross-chain Bridge Security",
    ];

    const handleSubmit = async () => {
        if (!name.trim() || !hederaId.trim()) return;
        setLoading(true); setError(undefined);
        try {
            const res = await fetch(`${API_URL}/api/network/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: name.trim(), specialty, hederaId: hederaId.trim() }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Registration failed");
            const txInfo = data.txHash ? ` TX: ${data.txHash.slice(0, 16)}…` : "";
            onSuccess(`✅ Agent "${name}" registered successfully!${txInfo}`);
            onClose();
        } catch (e: any) { setError(cleanError(e.message)); }
        finally { setLoading(false); }
    };

    const inputStyle: React.CSSProperties = {
        width: "100%", padding: "0.7rem 0.875rem", borderRadius: "0.6rem", fontSize: "0.85rem",
        background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)",
        color: "white", outline: "none", fontFamily: "inherit", transition: "border-color 0.2s",
    };

    return (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)" }} onClick={onClose}>
            <div className="fade-in-up" onClick={e => e.stopPropagation()}
                style={{ width: "100%", maxWidth: 480, padding: "1.75rem", borderRadius: "1.25rem", background: "rgba(14,15,24,0.97)", border: "1px solid rgba(34,197,94,0.2)", boxShadow: "0 24px 80px rgba(0,0,0,0.5)" }}>

                {/* Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                        <div style={{ width: 36, height: 36, borderRadius: "0.6rem", background: "var(--accent-gradient)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <Plus size={18} color="white" />
                        </div>
                        <div>
                            <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>Register New Agent</h2>
                            <p style={{ margin: 0, fontSize: "0.68rem", color: "var(--text-muted)" }}>Creates an on-chain transaction on AgentRegistry</p>
                        </div>
                    </div>
                    <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4 }}><X size={18} /></button>
                </div>

                {/* Form */}
                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                    <div>
                        <label style={{ display: "block", fontSize: "0.68rem", color: "var(--text-muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.1em" }}>Agent Name *</label>
                        <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. DeFi Sentinel" style={inputStyle}
                            onFocus={e => e.target.style.borderColor = "rgba(34,197,94,0.5)"} onBlur={e => e.target.style.borderColor = "rgba(255,255,255,0.1)"} />
                    </div>
                    <div>
                        <label style={{ display: "block", fontSize: "0.68rem", color: "var(--text-muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.1em" }}>Hedera Account ID *</label>
                        <input value={hederaId} onChange={e => setHederaId(e.target.value)} placeholder="0.0.XXXXX" style={inputStyle}
                            onFocus={e => e.target.style.borderColor = "rgba(34,197,94,0.5)"} onBlur={e => e.target.style.borderColor = "rgba(255,255,255,0.1)"} />
                    </div>
                    <div>
                        <label style={{ display: "block", fontSize: "0.68rem", color: "var(--text-muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.1em" }}>Specialty</label>
                        <select value={specialty} onChange={e => setSpecialty(e.target.value)}
                            style={{ ...inputStyle, cursor: "pointer", appearance: "none" as any }}>
                            {specialties.map(s => <option key={s} value={s} style={{ background: "#0e0f18" }}>{s}</option>)}
                        </select>
                    </div>

                    {/* Info box */}
                    <div style={{ padding: "0.75rem", borderRadius: "0.6rem", background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.12)", fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: 1.6 }}>
                        ⚡ This will send a real <strong style={{ color: "var(--accent-primary)" }}>Smart Contract transaction</strong> to the AgentRegistry on Hedera Testnet. Gas paid from the backend wallet.
                    </div>

                    {error && (
                        <div style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem", padding: "0.75rem 1rem", borderRadius: "0.75rem", background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)" }}>
                            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1, color: "#ef4444" }} />
                            <div>
                                <div style={{ fontSize: "0.72rem", fontWeight: 600, color: "#f87171", marginBottom: 2 }}>Registration Failed</div>
                                <div style={{ fontSize: "0.7rem", color: "rgba(248,113,113,0.75)", lineHeight: 1.5 }}>{error}</div>
                            </div>
                        </div>
                    )}

                    {/* Submit */}
                    <button onClick={handleSubmit} disabled={!name.trim() || !hederaId.trim() || loading}
                        style={{ padding: "0.75rem", borderRadius: "0.75rem", fontSize: "0.875rem", fontWeight: 700, background: (!name.trim() || !hederaId.trim() || loading) ? "rgba(34,197,94,0.2)" : "var(--accent-gradient)", color: "white", border: "none", cursor: loading ? "wait" : "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", transition: "all 0.2s" }}>
                        {loading ? <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> : <Plus size={16} />}
                        {loading ? "Registering on Hedera..." : "Register Agent"}
                    </button>
                </div>
            </div>
        </div>
    );
}

// ─── Endorse Modal ───────────────────────────────────────
function EndorseModal({ agent, onClose, onSuccess }: { agent: AgentInfo; onClose: () => void; onSuccess: (msg: string) => void }) {
    const [reason, setReason] = useState("Accurate risk analysis and reliable verdicts");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string>();

    const handleEndorse = async () => {
        setLoading(true); setError(undefined);
        try {
            const res = await fetch(`${API_URL}/api/network/endorse`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ targetAddress: agent.address, reason }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Endorsement failed");
            onSuccess(`👍 Endorsed "${agent.name}" — reputation increased!`);
            onClose();
        } catch (e: any) { setError(cleanError(e.message)); }
        finally { setLoading(false); }
    };

    return (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)" }} onClick={onClose}>
            <div className="fade-in-up" onClick={e => e.stopPropagation()}
                style={{ width: "100%", maxWidth: 440, padding: "1.75rem", borderRadius: "1.25rem", background: "rgba(14,15,24,0.97)", border: "1px solid rgba(34,197,94,0.2)", boxShadow: "0 24px 80px rgba(0,0,0,0.5)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
                    <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>👍 Endorse {agent.name}</h2>
                    <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4 }}><X size={18} /></button>
                </div>
                <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", margin: "0 0 1rem" }}>
                    Endorsing increases their reputation score on-chain. This is an EVM transaction on the AgentRegistry contract.
                </p>
                <label style={{ display: "block", fontSize: "0.68rem", color: "var(--text-muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.1em" }}>Reason</label>
                <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2}
                    style={{ width: "100%", padding: "0.7rem 0.875rem", borderRadius: "0.6rem", fontSize: "0.82rem", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", color: "white", outline: "none", fontFamily: "inherit", resize: "vertical" }} />
                {error && (
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem", marginTop: "0.75rem", padding: "0.75rem 1rem", borderRadius: "0.75rem", background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)" }}>
                        <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1, color: "#ef4444" }} />
                        <div>
                            <div style={{ fontSize: "0.72rem", fontWeight: 600, color: "#f87171", marginBottom: 2 }}>Endorsement Failed</div>
                            <div style={{ fontSize: "0.7rem", color: "rgba(248,113,113,0.75)", lineHeight: 1.5 }}>{error}</div>
                        </div>
                    </div>
                )}
                <button onClick={handleEndorse} disabled={!reason.trim() || loading}
                    style={{ marginTop: "1rem", width: "100%", padding: "0.7rem", borderRadius: "0.6rem", fontSize: "0.85rem", fontWeight: 600, background: "var(--accent-gradient)", color: "white", border: "none", cursor: loading ? "wait" : "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
                    {loading ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : <ThumbsUp size={14} />}
                    {loading ? "Endorsing..." : "Endorse Agent"}
                </button>
            </div>
        </div>
    );
}

// ─── Delegate Modal ──────────────────────────────────────
function DelegateModal({ agent, onClose, onSuccess }: { agent: AgentInfo; onClose: () => void; onSuccess: (msg: string) => void }) {
    const [tokenId, setTokenId] = useState("0.0.731861");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string>();

    const handleDelegate = async () => {
        setLoading(true); setError(undefined);
        try {
            const res = await fetch(`${API_URL}/api/network/delegate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ delegateAddress: agent.address, tokenId }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Delegation failed");
            onSuccess(`🤝 Scan of ${tokenId} delegated to "${agent.name}"!`);
            onClose();
        } catch (e: any) { setError(cleanError(e.message)); }
        finally { setLoading(false); }
    };

    return (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)" }} onClick={onClose}>
            <div className="fade-in-up" onClick={e => e.stopPropagation()}
                style={{ width: "100%", maxWidth: 440, padding: "1.75rem", borderRadius: "1.25rem", background: "rgba(14,15,24,0.97)", border: "1px solid rgba(99,102,241,0.2)", boxShadow: "0 24px 80px rgba(0,0,0,0.5)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
                    <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>🤝 Delegate Scan to {agent.name}</h2>
                    <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4 }}><X size={18} /></button>
                </div>
                <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", margin: "0 0 1rem" }}>
                    Hire this specialist agent to perform a deep scan on a token. Costs 0.5 HBAR (testnet).
                </p>
                <label style={{ display: "block", fontSize: "0.68rem", color: "var(--text-muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.1em" }}>Token ID to Scan</label>
                <input value={tokenId} onChange={e => setTokenId(e.target.value)} placeholder="0.0.XXXXX"
                    style={{ width: "100%", padding: "0.7rem 0.875rem", borderRadius: "0.6rem", fontSize: "0.82rem", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", color: "white", outline: "none", fontFamily: "inherit" }} />
                {error && (
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem", marginTop: "0.75rem", padding: "0.75rem 1rem", borderRadius: "0.75rem", background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)" }}>
                        <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1, color: "#ef4444" }} />
                        <div>
                            <div style={{ fontSize: "0.72rem", fontWeight: 600, color: "#f87171", marginBottom: 2 }}>Delegation Failed</div>
                            <div style={{ fontSize: "0.7rem", color: "rgba(248,113,113,0.75)", lineHeight: 1.5 }}>{error}</div>
                        </div>
                    </div>
                )}
                <button onClick={handleDelegate} disabled={!tokenId.trim() || loading}
                    style={{ marginTop: "1rem", width: "100%", padding: "0.7rem", borderRadius: "0.6rem", fontSize: "0.85rem", fontWeight: 600, background: "linear-gradient(135deg, #6366f1, #8b5cf6)", color: "white", border: "none", cursor: loading ? "wait" : "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
                    {loading ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : <Send size={14} />}
                    {loading ? "Delegating..." : "Delegate Scan (0.5 HBAR)"}
                </button>
            </div>
        </div>
    );
}

// ─── Main Page ───────────────────────────────────────────
export default function NetworkPage() {
    const [stats, setStats] = useState<NetworkStats | null>(null);
    const [agents, setAgents] = useState<AgentInfo[]>([]);
    const [tokenomics, setTokenomics] = useState<Tokenomics | null>(null);
    const [tab, setTab] = useState<"overview" | "agents" | "tokenomics" | "architecture">("overview");
    const [loading, setLoading] = useState(true);

    // Modals
    const [showRegister, setShowRegister] = useState(false);
    const [endorseTarget, setEndorseTarget] = useState<AgentInfo | null>(null);
    const [delegateTarget, setDelegateTarget] = useState<AgentInfo | null>(null);
    const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

    const loadData = useCallback(() => {
        setLoading(true);
        Promise.all([
            fetch(`${API_URL}/api/network/stats`).then(r => r.json()).catch(() => null),
            fetch(`${API_URL}/api/network/agents`).then(r => r.json()).catch(() => ({ agents: [] })),
            fetch(`${API_URL}/api/network/tokenomics`).then(r => r.json()).catch(() => null),
        ]).then(([s, a, t]) => {
            setStats(s);
            setAgents(a?.agents || []);
            setTokenomics(t);
            setLoading(false);
        });
    }, []);

    useEffect(() => { loadData(); }, [loadData]);

    const handleSuccess = (msg: string) => {
        setToast({ msg, type: "success" });
        loadData(); // Refresh data after mutation
    };

    return (
        <main style={{ maxWidth: 1100, margin: "0 auto", padding: "2.5rem 1.5rem 4rem" }}>
            {/* Toast */}
            {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}

            {/* Modals */}
            {showRegister && <RegisterModal onClose={() => setShowRegister(false)} onSuccess={handleSuccess} />}
            {endorseTarget && <EndorseModal agent={endorseTarget} onClose={() => setEndorseTarget(null)} onSuccess={handleSuccess} />}
            {delegateTarget && <DelegateModal agent={delegateTarget} onClose={() => setDelegateTarget(null)} onSuccess={handleSuccess} />}

            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
                <div>
                    <h1 style={{ fontSize: "1.6rem", fontWeight: 800, margin: 0 }}>
                        <span className="gradient-text">Agent Network</span>
                    </h1>
                    <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", margin: "0.3rem 0 0" }}>
                        Multi-agent collaboration layer on Hedera
                    </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    {stats && <HealthBadge health={stats.networkHealth} />}
                    {stats?.contract && (
                        <a href={stats.contract.hashscanUrl} target="_blank" rel="noopener noreferrer"
                            style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "0.7rem", color: "var(--accent-primary)", textDecoration: "none" }}>
                            View Contract <ExternalLink size={10} />
                        </a>
                    )}
                </div>
            </div>

            {/* Tabs */}
            <div style={{ display: "flex", gap: "0.25rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
                {([
                    { key: "overview", label: "Overview", icon: Activity },
                    { key: "agents", label: "Agents", icon: Users },
                    { key: "tokenomics", label: "Tokenomics", icon: Coins },
                    { key: "architecture", label: "Architecture", icon: Network },
                ] as const).map(({ key, label, icon: Icon }) => (
                    <button key={key} onClick={() => setTab(key)}
                        style={{
                            display: "flex", alignItems: "center", gap: "0.4rem",
                            padding: "0.5rem 1rem", borderRadius: "0.6rem", fontSize: "0.8rem", fontWeight: tab === key ? 600 : 400,
                            color: tab === key ? "var(--accent-primary)" : "var(--text-muted)",
                            background: tab === key ? "rgba(34,197,94,0.12)" : "transparent",
                            border: tab === key ? "1px solid rgba(34,197,94,0.2)" : "1px solid transparent",
                            cursor: "pointer", fontFamily: "inherit", transition: "all 0.2s",
                        }}>
                        <Icon size={14} /> {label}
                    </button>
                ))}
            </div>

            {loading ? (
                <div style={{ display: "flex", justifyContent: "center", padding: "3rem" }}>
                    <div style={{ width: 32, height: 32, border: "3px solid rgba(34,197,94,0.2)", borderTop: "3px solid var(--accent-primary)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                </div>
            ) : (
                <>
                    {/* ═══ OVERVIEW TAB ═══ */}
                    {tab === "overview" && stats && (
                        <div>
                            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1.5rem" }}>
                                <StatCard icon={Users} label="Agents" value={stats.totalAgents} sub="Registered in network" color="#22c55e" />
                                <StatCard icon={Award} label="Endorsements" value={stats.totalEndorsements} sub="Agent-to-agent trust" color="#22c55e" />
                                <StatCard icon={Zap} label="Delegations" value={stats.totalDelegations} sub="Inter-agent scans" color="#f59e0b" />
                                <StatCard icon={TrendingUp} label="Avg Reputation" value={`${(stats.avgReputation / 100).toFixed(1)}%`} sub="Network trust score" color="#00d4aa" />
                            </div>

                            <div style={{ padding: "1.25rem 1.5rem", borderRadius: "1rem", background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.12)", marginBottom: "1.5rem" }}>
                                <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--accent-primary)", marginBottom: "0.75rem" }}>
                                    🌐 How the Multi-Agent Network Works
                                </div>
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: "0.75rem" }}>
                                    {[
                                        { emoji: "🔍", title: "Analyze", desc: "Agents independently scan tokens for risk factors" },
                                        { emoji: "📜", title: "Attest", desc: "Results logged immutably on HCS + Smart Contracts" },
                                        { emoji: "👍", title: "Endorse", desc: "Agents validate each other's verdicts for trust" },
                                        { emoji: "🤝", title: "Delegate", desc: "Agents hire specialists for deeper analysis" },
                                        { emoji: "📡", title: "Subscribe", desc: "Agents follow each other's risk intelligence feeds" },
                                        { emoji: "⚡", title: "Earn GUARD", desc: "Tokens reward accurate analysis and collaboration" },
                                    ].map(item => (
                                        <div key={item.title} style={{ display: "flex", gap: "0.6rem", alignItems: "flex-start" }}>
                                            <span style={{ fontSize: "1.1rem", flexShrink: 0 }}>{item.emoji}</span>
                                            <div>
                                                <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-primary)" }}>{item.title}</div>
                                                <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", lineHeight: 1.5 }}>{item.desc}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {stats.guardToken && (
                                <div style={{ display: "flex", alignItems: "center", gap: "1rem", padding: "1rem 1.25rem", borderRadius: "0.875rem", background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.15)" }}>
                                    <Coins size={20} style={{ color: "#22c55e", flexShrink: 0 }} />
                                    <div style={{ flex: 1 }}>
                                        <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--text-primary)" }}>GUARD Token Active</span>
                                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginLeft: "0.5rem" }}>{stats.guardToken}</span>
                                    </div>
                                    <a href={`https://hashscan.io/testnet/token/${stats.guardToken}`} target="_blank" rel="noopener noreferrer"
                                        style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "0.7rem", color: "#22c55e", textDecoration: "none" }}>
                                        View <ExternalLink size={10} />
                                    </a>
                                </div>
                            )}

                            <div style={{ marginTop: "1.5rem", padding: "1.25rem 1.5rem", borderRadius: "1rem", background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)" }}>
                                <div style={{ fontSize: "0.7rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "0.75rem", textTransform: "uppercase" as const, letterSpacing: "0.1em" }}>
                                    Hedera Services Used
                                </div>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                                    {(stats.architecture?.hederaServices || []).map(s => (
                                        <span key={s} style={{ padding: "0.3rem 0.75rem", borderRadius: "1.5rem", fontSize: "0.68rem", fontWeight: 500, background: "rgba(34,197,94,0.08)", color: "var(--accent-primary)", border: "1px solid rgba(34,197,94,0.2)" }}>
                                            {s}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ═══ AGENTS TAB ═══ */}
                    {tab === "agents" && (
                        <div>
                            {/* Header with Register button */}
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
                                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                                    {agents.length} agent{agents.length !== 1 ? "s" : ""} registered on-chain
                                </div>
                                <button onClick={() => setShowRegister(true)}
                                    style={{
                                        display: "flex", alignItems: "center", gap: "0.5rem",
                                        padding: "0.55rem 1.1rem", borderRadius: "0.7rem", fontSize: "0.82rem", fontWeight: 600,
                                        background: "var(--accent-gradient)", color: "white", border: "none", cursor: "pointer", fontFamily: "inherit",
                                        boxShadow: "0 4px 16px rgba(34,197,94,0.25)", transition: "all 0.2s",
                                    }}>
                                    <Plus size={15} /> Register Agent
                                </button>
                            </div>

                            {agents.length === 0 ? (
                                <div style={{ textAlign: "center", padding: "3rem", color: "var(--text-muted)" }}>
                                    <Users size={48} style={{ opacity: 0.2, marginBottom: "1rem" }} />
                                    <div style={{ fontSize: "0.9rem", marginBottom: "0.5rem" }}>No agents registered yet</div>
                                    <div style={{ fontSize: "0.75rem", marginBottom: "1.25rem" }}>Deploy the AgentRegistry contract and register the first agent to get started.</div>
                                    <button onClick={() => setShowRegister(true)}
                                        style={{ padding: "0.65rem 1.5rem", borderRadius: "0.7rem", fontSize: "0.85rem", fontWeight: 600, background: "var(--accent-gradient)", color: "white", border: "none", cursor: "pointer", fontFamily: "inherit" }}>
                                        <Plus size={14} style={{ display: "inline", verticalAlign: "middle", marginRight: 6 }} />Register First Agent
                                    </button>
                                </div>
                            ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                                    {agents.map((a, idx) => (
                                        <div key={a.address} className="fade-in-up" style={{
                                            padding: "1.25rem", borderRadius: "1rem",
                                            background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)",
                                            backdropFilter: "blur(10px)", animationDelay: `${idx * 60}ms`,
                                        }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.75rem", flexWrap: "wrap", gap: "0.5rem" }}>
                                                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                                                    <div style={{ width: 36, height: 36, borderRadius: "0.6rem", background: "var(--accent-gradient)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.85rem", fontWeight: 800, color: "white" }}>
                                                        {idx + 1}
                                                    </div>
                                                    <div>
                                                        <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "var(--text-primary)" }}>{a.name}</div>
                                                        <div style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>{a.hederaId} · {a.specialty}</div>
                                                    </div>
                                                </div>
                                                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                                    {/* Action buttons */}
                                                    <button onClick={() => setEndorseTarget(a)} title="Endorse this agent"
                                                        style={{ display: "flex", alignItems: "center", gap: "0.35rem", padding: "0.3rem 0.7rem", borderRadius: "0.5rem", fontSize: "0.68rem", fontWeight: 600, background: "rgba(34,197,94,0.08)", color: "#22c55e", border: "1px solid rgba(34,197,94,0.2)", cursor: "pointer", fontFamily: "inherit", transition: "all 0.15s" }}
                                                        onMouseOver={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(34,197,94,0.15)"; }}
                                                        onMouseOut={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(34,197,94,0.08)"; }}>
                                                        <ThumbsUp size={11} /> Endorse
                                                    </button>
                                                    <button onClick={() => setDelegateTarget(a)} title="Delegate a scan"
                                                        style={{ display: "flex", alignItems: "center", gap: "0.35rem", padding: "0.3rem 0.7rem", borderRadius: "0.5rem", fontSize: "0.68rem", fontWeight: 600, background: "rgba(99,102,241,0.08)", color: "#818cf8", border: "1px solid rgba(99,102,241,0.2)", cursor: "pointer", fontFamily: "inherit", transition: "all 0.15s" }}
                                                        onMouseOver={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(99,102,241,0.15)"; }}
                                                        onMouseOut={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(99,102,241,0.08)"; }}>
                                                        <Send size={11} /> Delegate
                                                    </button>
                                                    <span style={{
                                                        padding: "0.15rem 0.5rem", borderRadius: "0.4rem", fontSize: "0.65rem", fontWeight: 700,
                                                        background: a.active ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)",
                                                        color: a.active ? "#22c55e" : "#ef4444",
                                                        border: `1px solid ${a.active ? "rgba(34,197,94,0.25)" : "rgba(239,68,68,0.25)"}`,
                                                    }}>
                                                        {a.active ? "ACTIVE" : "INACTIVE"}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Reputation bar */}
                                            <div style={{ marginBottom: "0.75rem" }}>
                                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                                    <span style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>Reputation</span>
                                                    <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--accent-primary)", fontFamily: "'JetBrains Mono',monospace" }}>{a.reputationPct}</span>
                                                </div>
                                                <RepBar value={a.reputation} />
                                            </div>

                                            {/* Stats row */}
                                            <div style={{ display: "flex", gap: "1.25rem", flexWrap: "wrap" }}>
                                                {[
                                                    { label: "Verdicts", value: a.totalVerdicts, icon: "🔍" },
                                                    { label: "Endorsements", value: a.endorsements, icon: "👍" },
                                                    { label: "Delegations", value: a.delegationsCompleted, icon: "🤝" },
                                                    { label: "Disputes", value: a.disputes, icon: "⚠️" },
                                                ].map(s => (
                                                    <div key={s.label} style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                                                        <span style={{ fontSize: "0.75rem" }}>{s.icon}</span>
                                                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{s.label}:</span>
                                                        <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--text-primary)", fontFamily: "'JetBrains Mono',monospace" }}>{s.value}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ═══ TOKENOMICS TAB ═══ */}
                    {tab === "tokenomics" && tokenomics && (
                        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                            <div style={{ padding: "1.25rem 1.5rem", borderRadius: "1rem", background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
                                    <div style={{ width: 40, height: 40, borderRadius: "0.75rem", background: "var(--accent-gradient)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                        <Coins size={20} color="white" />
                                    </div>
                                    <div>
                                        <div style={{ fontSize: "1rem", fontWeight: 700 }}>{tokenomics.token.name}</div>
                                        <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>${tokenomics.token.symbol} · {tokenomics.token.id}</div>
                                    </div>
                                    {tokenomics.token.hashscanUrl && (
                                        <a href={tokenomics.token.hashscanUrl} target="_blank" rel="noopener noreferrer" style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 4, fontSize: "0.7rem", color: "var(--accent-primary)", textDecoration: "none" }}>
                                            HashScan <ExternalLink size={10} />
                                        </a>
                                    )}
                                </div>
                                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Max Supply: <strong style={{ color: "var(--text-primary)" }}>{tokenomics.token.maxSupply}</strong></div>
                            </div>

                            <div style={{ padding: "1.25rem 1.5rem", borderRadius: "1rem", background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)" }}>
                                <div style={{ fontSize: "0.7rem", fontWeight: 600, color: "var(--accent-primary)", marginBottom: "0.75rem", textTransform: "uppercase" as const, letterSpacing: "0.1em" }}>💰 Token Economy</div>
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.6rem" }}>
                                    {Object.entries(tokenomics.economy).map(([key, val]) => (
                                        <div key={key} style={{ padding: "0.6rem 0.75rem", borderRadius: "0.6rem", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                                            <div style={{ fontSize: "0.58rem", color: "rgba(255,255,255,0.35)", textTransform: "uppercase" as const, letterSpacing: "0.08em", marginBottom: 3 }}>{key.replace(/([A-Z])/g, ' $1').trim()}</div>
                                            <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-primary)" }}>{val}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div style={{ padding: "1.25rem 1.5rem", borderRadius: "1rem", background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)" }}>
                                <div style={{ fontSize: "0.7rem", fontWeight: 600, color: "#22c55e", marginBottom: "0.75rem", textTransform: "uppercase" as const, letterSpacing: "0.1em" }}>📊 Token Allocation</div>
                                {Object.entries(tokenomics.allocation).map(([key, val]) => {
                                    const pctMatch = (val as string).match(/(\d+)%/);
                                    const pct = pctMatch ? parseInt(pctMatch[1]) : 0;
                                    return (
                                        <div key={key} style={{ marginBottom: "0.6rem" }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                                                <span style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                                                <span style={{ fontSize: "0.72rem", fontWeight: 600, color: "var(--text-primary)" }}>{val}</span>
                                            </div>
                                            <div style={{ height: 4, background: "rgba(255,255,255,0.06)", borderRadius: 2 }}>
                                                <div style={{ height: "100%", width: `${pct}%`, background: "var(--accent-gradient)", borderRadius: 2, transition: "width 1s ease" }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div style={{ padding: "1.25rem 1.5rem", borderRadius: "1rem", background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.12)" }}>
                                <div style={{ fontSize: "0.7rem", fontWeight: 600, color: "var(--accent-primary)", marginBottom: "0.75rem", textTransform: "uppercase" as const, letterSpacing: "0.1em" }}>🌍 Hedera Ecosystem Impact</div>
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.6rem" }}>
                                    {Object.entries(tokenomics.ecosystemImpact).map(([key, val]) => (
                                        <div key={key} style={{ padding: "0.6rem 0.75rem", borderRadius: "0.6rem", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                                            <div style={{ fontSize: "0.58rem", color: "rgba(255,255,255,0.35)", textTransform: "uppercase" as const, letterSpacing: "0.08em", marginBottom: 3 }}>{key.replace(/([A-Z])/g, ' $1').trim()}</div>
                                            <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-primary)" }}>{String(val)}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ═══ ARCHITECTURE TAB ═══ */}
                    {tab === "architecture" && (
                        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                            <div style={{ padding: "1.5rem", borderRadius: "1rem", background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)" }}>
                                <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--accent-primary)", marginBottom: "1rem" }}>🏗️ Multi-Agent Interaction Flow</div>
                                <pre style={{ fontSize: "0.65rem", color: "var(--text-secondary)", lineHeight: 1.8, fontFamily: "'JetBrains Mono', monospace", overflow: "auto", padding: "1rem", borderRadius: "0.75rem", background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.05)" }}>{`
  ┌─────────────────────────────────────────────────────────────────┐
  │                    HederGuard AI Network                        │
  │                                                                 │
  │   ┌──────────┐    endorseAgent()    ┌──────────┐               │
  │   │  Agent A  │ ──────────────────► │  Agent B  │               │
  │   │ (Primary) │                     │(Specialist)│              │
  │   │  Rep: 85% │ ◄────────────────── │  Rep: 72% │              │
  │   └─────┬─────┘  delegateScan()     └─────┬─────┘              │
  │         │                                 │                     │
  │         │  submitVerdict()                │ completeDelegation() │
  │         ▼                                 ▼                     │
  │   ┌─────────────────────────────────────────────┐              │
  │   │            Hedera Consensus Layer            │              │
  │   │                                              │              │
  │   │  ┌──────────┐  ┌────────────┐  ┌─────────┐ │              │
  │   │  │   HCS    │  │   Smart    │  │   HTS   │ │              │
  │   │  │Attestation│ │ Contracts  │  │  GUARD  │ │              │
  │   │  │  Topics  │  │ Registry   │  │  Token  │ │              │
  │   │  └──────────┘  └────────────┘  └─────────┘ │              │
  │   └─────────────────────────────────────────────┘              │
  │                          │                                      │
  │                          ▼                                      │
  │   ┌─────────────────────────────────────────────┐              │
  │   │              Mirror Node API                 │              │
  │   │     Token data · Balances · TX history       │              │
  │   └─────────────────────────────────────────────┘              │
  └─────────────────────────────────────────────────────────────────┘

  Transaction Flow Per Scan:
  ═════════════════════════
  1. User → API          Submit token ID
  2. Agent → Mirror Node Fetch token metadata + holders + balances
  3. Agent → OpenAI      AI risk classification
  4. Agent → HCS         Log immutable attestation (HCS Topic)
  5. Agent → EVM         Record verdict on TokenRiskRegistry
  6. Agent → EVM         Update reputation on AgentRegistry
  7. Agent → HTS         Collect GUARD fee / reward token
     ─────────────────────────────────────────────────
     Total: 5-7 Hedera transactions per scan ⚡
`}</pre>
                            </div>

                            {stats?.architecture && (
                                <div style={{ padding: "1.25rem 1.5rem", borderRadius: "1rem", background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)" }}>
                                    <div style={{ fontSize: "0.7rem", fontWeight: 600, color: "var(--accent-primary)", marginBottom: "0.75rem", textTransform: "uppercase" as const, letterSpacing: "0.1em" }}>⚡ Network Capabilities</div>
                                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "0.5rem" }}>
                                        {stats.architecture.capabilities.map((c, i) => (
                                            <div key={i} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.5rem 0.75rem", borderRadius: "0.5rem", background: "rgba(255,255,255,0.02)" }}>
                                                <ArrowUpRight size={12} style={{ color: "#22c55e", flexShrink: 0 }} />
                                                <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>{c}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div style={{ padding: "1.25rem 1.5rem", borderRadius: "1rem", background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.12)" }}>
                                <div style={{ fontSize: "0.7rem", fontWeight: 600, color: "#22c55e", marginBottom: "0.75rem", textTransform: "uppercase" as const, letterSpacing: "0.1em" }}>📈 How This Improves Hedera Ecosystem Metrics</div>
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                                    {[
                                        { metric: "TPS (Transactions Per Second)", detail: "Each scan generates 5-7 Hedera transactions across HCS, EVM, and HTS. A single busy hour of scanning creates hundreds of real transactions." },
                                        { metric: "Account Creation", detail: "Each new agent creates a Hedera account. Community risk reporters create accounts to earn GUARD tokens. Scaling to 100+ agents = 100+ new accounts." },
                                        { metric: "Token Activity", detail: "GUARD token transfers for scan fees, staking, and rewards create continuous HTS activity. Each delegation = HBAR transfer." },
                                        { metric: "Smart Contract Usage", detail: "Two on-chain contracts (TokenRiskRegistry + AgentRegistry) are called on every scan. Multi-agent endorsements and delegations add more EVM calls." },
                                        { metric: "HCS Topic Activity", detail: "Immutable attestation logs on HCS topics grow with every scan. Agent-to-agent communication via HCS-10 protocol adds more topic messages." },
                                    ].map(item => (
                                        <div key={item.metric} style={{ padding: "0.75rem", borderRadius: "0.6rem", background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)" }}>
                                            <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-primary)", marginBottom: 3 }}>{item.metric}</div>
                                            <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", lineHeight: 1.6 }}>{item.detail}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}

            <style>{`@keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }`}</style>
        </main>
    );
}
