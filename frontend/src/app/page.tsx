"use client";
import { useState, useCallback, useRef, useEffect } from "react";
import Link from "next/link";
import { Search, Shield, ExternalLink, AlertTriangle, BarChart3, Loader2, Users, ChevronDown } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// ─── Agent type for selector ──────────────────────────────
interface AgentOption { address: string; hederaId: string; name: string; specialty: string; active: boolean; }

// ─── Types ────────────────────────────────────────────────
interface RiskFactor { name: string; score: number; weight: number; reasoning: string; }
interface RiskVerdict {
  tokenId: string; tokenName: string; tokenSymbol: string;
  overallScore: number; riskLevel: string;
  factors: RiskFactor[]; summary: string; recommendations: string[];
  analysisTimestamp: string;
}

// ─── Ticker Tokens (Hedera Mainnet) ───────────────────────
const TICKER_TOKENS = [
  { symbol: "SAUCE", id: "0.0.731861", tag: "Safe", safe: true },
  { symbol: "USDC", id: "0.0.456858", tag: "Safe", safe: true },
  { symbol: "HBARX", id: "0.0.834116", tag: "Safe", safe: true },
  { symbol: "HELI", id: "0.0.1062664", tag: "Scan →", safe: null },
  { symbol: "DOVU", id: "0.0.1029034", tag: "Safe", safe: true },
  { symbol: "KARATE", id: "0.0.5022567", tag: "Scan →", safe: null },
  { symbol: "HST", id: "0.0.604220", tag: "Scan →", safe: null },
  { symbol: "CLXY", id: "0.0.5235053", tag: "Scan →", safe: null },
  { symbol: "JAM", id: "0.0.1295823", tag: "Scan →", safe: null },
  { symbol: "CREAM", id: "0.0.1176045", tag: "Scan →", safe: null },
];

// ─── Risk color helper ────────────────────────────────────
const riskCol = (level: string) =>
  ({ SAFE: "#22c55e", LOW: "#4ade80", MEDIUM: "#f59e0b", HIGH: "#ef4444", CRITICAL: "#dc2626" }[level] ?? "#22c55e");
const scoreCol = (s: number) => s >= 70 ? "#22c55e" : s >= 40 ? "#f59e0b" : "#ef4444";

// ─── Circular SVG Gauge ───────────────────────────────────
function Gauge({ score, riskLevel, size = 160 }: { score: number; riskLevel: string; size?: number }) {
  const sw = 10, r = (size - sw * 2) / 2, circ = 2 * Math.PI * r;
  const offset = circ - (score / 100) * circ;
  const col = riskCol(riskLevel);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={sw} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth={sw}
          strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 1.4s cubic-bezier(.4,0,.2,1)", filter: `drop-shadow(0 0 12px ${col}80)` }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontSize: size > 120 ? "2.25rem" : "1.4rem", fontWeight: 800, color: col, lineHeight: 1, fontFamily: "'JetBrains Mono',monospace" }}>{score}</span>
        <span style={{ fontSize: "0.5rem", color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.1em", marginTop: 3 }}>OUT OF 100</span>
      </div>
    </div>
  );
}

// ─── Preview Card (right side hero) ──────────────────────
function PreviewCard({ verdict, loading }: { verdict?: RiskVerdict; loading: boolean }) {
  const col = verdict ? riskCol(verdict.riskLevel) : "#22c55e";
  const score = verdict ? verdict.overallScore : 95;
  const level = verdict ? verdict.riskLevel : "SAFE";
  return (
    <div style={{ background: "rgba(14,15,24,0.95)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "1.25rem", padding: "1.5rem", width: 300, flexShrink: 0, backdropFilter: "blur(20px)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
        <span style={{ fontSize: "0.6rem", fontWeight: 600, letterSpacing: "0.15em", color: "rgba(255,255,255,0.35)", textTransform: "uppercase" }}>Safety Report</span>
        <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "0.2rem 0.65rem", borderRadius: "0.5rem", background: `${col}18`, color: col, border: `1px solid ${col}35` }}>{level}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: "1.25rem" }}>
        {loading
          ? <div style={{ width: 160, height: 160, display: "flex", alignItems: "center", justifyContent: "center" }}><Loader2 size={36} style={{ color: "#22c55e", animation: "spin 1s linear infinite" }} /></div>
          : <Gauge score={score} riskLevel={level} size={160} />}
      </div>
      <div style={{ textAlign: "center", marginBottom: "1rem" }}>
        <div style={{ fontWeight: 700, fontSize: "1rem" }}>{verdict ? verdict.tokenName : "HederGuard Demo"}</div>
        <div style={{ fontSize: "0.75rem", color: "rgba(255,255,255,0.35)" }}>({verdict ? verdict.tokenSymbol : "DEMO"})</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
        {verdict
          ? verdict.factors.slice(0, 2).map((f, i) => (
            <div key={i} style={{ padding: "0.6rem", background: "rgba(255,255,255,0.03)", borderRadius: "0.5rem", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div style={{ fontSize: "0.52rem", color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>{f.name.split(" ").slice(0, 2).join(" ")}</div>
              <div style={{ fontSize: "1rem", fontWeight: 700, color: scoreCol(f.score) }}>{f.score}</div>
            </div>))
          : [{ l: "Holders", v: "1.2M+" }, { l: "Supply", v: "Tracked" }].map(s => (
            <div key={s.l} style={{ padding: "0.6rem", background: "rgba(255,255,255,0.03)", borderRadius: "0.5rem", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div style={{ fontSize: "0.52rem", color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>{s.l}</div>
              <div style={{ fontSize: "1rem", fontWeight: 700, color: "#22c55e" }}>{s.v}</div>
            </div>))}
      </div>
    </div>
  );
}

// ─── Scrolling Token Ticker ───────────────────────────────
function Ticker({ onSelect }: { onSelect: (id: string) => void }) {
  const tokens = [...TICKER_TOKENS, ...TICKER_TOKENS];
  return (
    <div style={{ overflow: "hidden", borderBottom: "1px solid rgba(255,255,255,0.07)", padding: "0.75rem 0", position: "sticky", top: 0, zIndex: 50, background: "rgba(9,10,17,0.92)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" }}>
      <div style={{ display: "flex", gap: "1rem", animation: "ticker 35s linear infinite" }}>
        {tokens.map((t, i) => {
          const tagColor = t.safe === true ? "#22c55e" : t.safe === false ? "#ef4444" : "#f59e0b";
          return (
            <button key={i} onClick={() => onSelect(t.id)}
              style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.35rem 0.85rem", borderRadius: "2rem", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0, fontFamily: "inherit", transition: "all 0.2s" }}
              onMouseOver={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(34,197,94,0.08)"; (e.currentTarget as HTMLButtonElement).style.borderColor = "rgba(34,197,94,0.25)"; }}
              onMouseOut={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(255,255,255,0.04)"; (e.currentTarget as HTMLButtonElement).style.borderColor = "rgba(255,255,255,0.07)"; }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "rgba(255,255,255,0.75)" }}>{t.symbol}</span>
              <span style={{ fontSize: "0.6rem", fontWeight: 600, padding: "0.1rem 0.4rem", borderRadius: "1rem", background: `${tagColor}18`, color: tagColor }}>{t.tag}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Risk Factor Card ─────────────────────────────────────
function FactorCard({ f }: { f: RiskFactor }) {
  const col = scoreCol(f.score);
  const label = f.score >= 70 ? "SAFE" : f.score >= 40 ? "CAUTION" : "RISK";
  return (
    <div style={{ padding: "1rem 1.25rem", background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: "0.875rem", backdropFilter: "blur(10px)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
        <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "rgba(255,255,255,0.82)" }}>{f.name}</span>
        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <span style={{ fontSize: "1.1rem", fontWeight: 800, color: col, fontFamily: "'JetBrains Mono',monospace" }}>{f.score}</span>
          <span style={{ fontSize: "0.58rem", fontWeight: 700, padding: "0.15rem 0.4rem", borderRadius: "0.3rem", background: `${col}18`, color: col, border: `1px solid ${col}30` }}>{label}</span>
        </div>
      </div>
      <div style={{ height: 4, background: "rgba(255,255,255,0.06)", borderRadius: 2, overflow: "hidden", marginBottom: "0.6rem" }}>
        <div style={{ height: "100%", width: `${f.score}%`, background: col, borderRadius: 2, transition: "width 1s ease", boxShadow: `0 0 8px ${col}55` }} />
      </div>
      <p style={{ fontSize: "0.7rem", color: "rgba(255,255,255,0.38)", lineHeight: 1.6, margin: 0 }}>
        {f.reasoning.split(". ").slice(0, 2).join(". ")}
      </p>
    </div>
  );
}

// ─── Scanner Home Page ────────────────────────────────────
export default function ScannerPage() {
  const [tokenId, setTokenId] = useState("");
  const [loading, setLoading] = useState(false);
  const [verdict, setVerdict] = useState<RiskVerdict>();
  const [attestation, setAttestation] = useState<any>();
  const [contractAttestation, setContractAttestation] = useState<any>();
  const [agentUpdate, setAgentUpdate] = useState<any>();
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);

  // Agent selector state
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [selectedAgent, setSelectedAgent] = useState("");

  // Fetch available agents on mount
  useEffect(() => {
    fetch(`${API_URL}/api/agent/list`)
      .then(r => r.json())
      .then(data => {
        const list: AgentOption[] = data.agents || [];
        setAgents(list);
        if (list.length > 0 && !selectedAgent) setSelectedAgent(list[0].address);
      })
      .catch(() => { });
  }, []);

  const scan = useCallback(async (id?: string) => {
    const target = (id ?? tokenId).trim();
    if (!target || loading) return;
    setLoading(true); setError(undefined); setVerdict(undefined); setAttestation(undefined); setContractAttestation(undefined); setAgentUpdate(undefined);
    try {
      const res = await fetch(`${API_URL}/api/agent/analyze`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenId: target, agentAddress: selectedAgent || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed");
      setVerdict(data.verdict);
      setAttestation(data.attestation);
      setContractAttestation(data.contractAttestation);
      setAgentUpdate(data.agentUpdate);
      if (id) setTokenId(id);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [tokenId, loading, selectedAgent]);

  const col = verdict ? riskCol(verdict.riskLevel) : "#22c55e";

  return (
    <div style={{ minHeight: "calc(100vh - 64px)", display: "flex", flexDirection: "column", background: "radial-gradient(ellipse at 15% 25%, rgba(34,197,94,0.04) 0%, transparent 55%), radial-gradient(ellipse at 85% 75%, rgba(34,197,94,0.05) 0%, transparent 55%)" }}>

      {/* ─── Scrolling Coin Ticker (top) ────────────────────── */}
      <Ticker onSelect={scan} />

      {/* ─── Hero ──────────────────────────────────────────── */}
      <div style={{ flex: 1, padding: "3rem 2rem 2rem", maxWidth: 1200, margin: "0 auto", width: "100%" }}>

        {/* Live pill */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "2rem" }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#22c55e", animation: "status-pulse 2s ease infinite" }} />
          <span style={{ fontSize: "0.75rem", color: "#22c55e", fontWeight: 500 }}>Live on Hedera Testnet</span>
        </div>

        {/* Two-column split */}
        <div style={{ display: "flex", gap: "4rem", alignItems: "flex-start", flexWrap: "wrap" }}>

          {/* Left */}
          <div style={{ flex: 1, minWidth: 300 }}>
            <h1 style={{ fontSize: "clamp(2.5rem,5vw,3.75rem)", fontWeight: 900, lineHeight: 1.1, margin: "0 0 1rem", letterSpacing: "-0.02em" }}>
              Is this Hedera<br />token{" "}
              <span style={{ color: "#22c55e", textShadow: "0 0 40px rgba(34,197,94,0.5)" }}>safe?</span>
            </h1>
            <p style={{ fontSize: "1rem", color: "rgba(255,255,255,0.45)", lineHeight: 1.75, marginBottom: "2rem", maxWidth: 460 }}>
              Paste any Hedera token ID. Get an instant AI-powered safety score backed by immutable on-chain HCS attestation.
            </p>

            {/* Agent Selector */}
            {agents.length > 1 && (
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "1rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                  <Users size={13} style={{ color: "rgba(34,197,94,0.6)" }} />
                  <span style={{ fontSize: "0.68rem", color: "rgba(255,255,255,0.35)", textTransform: "uppercase" as const, letterSpacing: "0.08em" }}>Scan as</span>
                </div>
                <div style={{ position: "relative", flex: 1, maxWidth: 280 }}>
                  <select
                    value={selectedAgent}
                    onChange={e => setSelectedAgent(e.target.value)}
                    style={{
                      width: "100%", padding: "0.5rem 2rem 0.5rem 0.75rem", borderRadius: "0.6rem", fontSize: "0.78rem",
                      background: "rgba(255,255,255,0.04)", border: "1px solid rgba(34,197,94,0.2)",
                      color: "#22c55e", fontWeight: 600, outline: "none", fontFamily: "inherit",
                      cursor: "pointer", appearance: "none" as any, transition: "border-color 0.2s",
                    }}
                  >
                    {agents.map(a => (
                      <option key={a.address} value={a.address} style={{ background: "#0e0f18", color: "white" }}>
                        {a.name} ({a.hederaId})
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", color: "rgba(34,197,94,0.5)", pointerEvents: "none" }} />
                </div>
              </div>
            )}

            {/* Search row */}
            <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1.25rem" }}>
              <input ref={inputRef} id="scan-input" type="text" value={tokenId}
                onChange={e => setTokenId(e.target.value)}
                onKeyDown={e => e.key === "Enter" && scan()}
                placeholder="Search token or paste 0.0.XXXXX ..."
                style={{ flex: 1, padding: "0.9rem 1.25rem", borderRadius: "0.875rem", fontSize: "0.9rem", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", color: "white", outline: "none", fontFamily: "inherit", transition: "border-color 0.2s,box-shadow 0.2s" }}
                onFocus={e => { e.target.style.borderColor = "rgba(34,197,94,0.5)"; e.target.style.boxShadow = "0 0 0 3px rgba(34,197,94,0.1)"; }}
                onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.1)"; e.target.style.boxShadow = "none"; }}
              />
              <button id="scan-button" onClick={() => scan()} disabled={!tokenId.trim() || loading}
                style={{ padding: "0.9rem 1.75rem", borderRadius: "0.875rem", fontSize: "0.9rem", fontWeight: 700, background: !tokenId.trim() || loading ? "rgba(34,197,94,0.3)" : "#22c55e", color: !tokenId.trim() || loading ? "rgba(0,0,0,0.5)" : "#000", border: "none", cursor: !tokenId.trim() || loading ? "not-allowed" : "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: "0.5rem", transition: "all 0.2s", boxShadow: tokenId.trim() && !loading ? "0 0 25px rgba(34,197,94,0.35)" : "none" }}>
                {loading ? <Loader2 size={16} style={{ animation: "spin 0.8s linear infinite" }} /> : <Search size={16} />}
                {loading ? "Scanning..." : "Scan"}
              </button>
            </div>

            {/* Quick pills */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "2.5rem" }}>
              <span style={{ fontSize: "0.72rem", color: "rgba(255,255,255,0.28)" }}>Try:</span>
              {[
                { label: "SAUCE  Safe", id: "0.0.731861", cl: "#22c55e" },
                { label: "USDC  Safe", id: "0.0.456858", cl: "#22c55e" },
                { label: "HBARX  Safe", id: "0.0.834116", cl: "#22c55e" },
              ].map(p => (
                <button key={p.id} onClick={() => scan(p.id)}
                  style={{ padding: "0.3rem 0.8rem", borderRadius: "1.5rem", fontSize: "0.72rem", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", background: `${p.cl}10`, color: p.cl, border: `1px solid ${p.cl}28`, transition: "all 0.15s" }}
                  onMouseOver={e => { (e.currentTarget as HTMLButtonElement).style.background = `${p.cl}22`; }}
                  onMouseOut={e => { (e.currentTarget as HTMLButtonElement).style.background = `${p.cl}10`; }}>
                  {p.label}
                </button>
              ))}
            </div>

            {/* Stats row */}
            <div style={{ display: "flex", alignItems: "center", gap: "2rem" }}>
              <div>
                <div style={{ fontSize: "2rem", fontWeight: 800, color: "#22c55e", lineHeight: 1 }}>100+</div>
                <div style={{ fontSize: "0.6rem", color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.1em" }}>Scans on-chain</div>
              </div>
              <Link href="/portfolio" style={{ display: "flex", alignItems: "center", gap: "0.6rem", textDecoration: "none" }}>
                <div style={{ width: 34, height: 34, borderRadius: "50%", background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <BarChart3 size={15} color="#22c55e" />
                </div>
                <div>
                  <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "rgba(255,255,255,0.75)" }}>Portfolio Scanner</div>
                  <div style={{ fontSize: "0.62rem", color: "rgba(255,255,255,0.28)" }}>Scan your entire wallet →</div>
                </div>
              </Link>
            </div>

            {error && (
              <div className="fade-in-up" style={{ marginTop: "1rem", display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.875rem 1rem", borderRadius: "0.75rem", background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.2)", color: "#ef4444", fontSize: "0.85rem" }}>
                <AlertTriangle size={16} />{error}
              </div>
            )}
          </div>

          {/* Right — Preview card */}
          <PreviewCard verdict={verdict} loading={loading} />
        </div>

        {/* ─── Full Results ───────────────────────────────── */}
        {verdict && (
          <div className="fade-in-up" style={{ marginTop: "3rem" }}>
            {/* Token header bar */}
            <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: "1.5rem", padding: "1.25rem 1.5rem", background: "rgba(14,15,24,0.85)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: "1rem", flexWrap: "wrap" }}>
              <div style={{ width: 48, height: 48, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: `${col}12`, border: `2px solid ${col}35`, fontSize: "1.4rem", flexShrink: 0 }}>🛡️</div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
                  <h2 style={{ fontSize: "1.2rem", fontWeight: 800, margin: 0 }}>{verdict.tokenName}</h2>
                  <code style={{ fontSize: "0.72rem", color: "rgba(255,255,255,0.35)", fontFamily: "monospace" }}>({verdict.tokenSymbol})</code>
                  <span style={{ padding: "0.2rem 0.65rem", borderRadius: "1rem", fontSize: "0.72rem", fontWeight: 700, background: `${col}18`, color: col, border: `1px solid ${col}35` }}>{verdict.riskLevel}</span>
                </div>
                <p style={{ margin: "0.35rem 0 0", fontSize: "0.8rem", color: "rgba(255,255,255,0.42)", lineHeight: 1.6 }}>{verdict.summary}</p>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: "2.25rem", fontWeight: 900, color: col, lineHeight: 1, fontFamily: "'JetBrains Mono',monospace" }}>{verdict.overallScore}</div>
                <div style={{ fontSize: "0.58rem", color: "rgba(255,255,255,0.28)", textTransform: "uppercase" }}>/ 100</div>
              </div>
            </div>

            {/* Contract Safety + Holder Concentration highlighted */}
            {verdict.factors.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: "0.875rem", marginBottom: "1rem" }}>
                {verdict.factors.map((f, i) => <FactorCard key={i} f={f} />)}
              </div>
            )}

            {/* Recommendations */}
            {verdict.recommendations?.length > 0 && (
              <div style={{ padding: "1.25rem 1.5rem", background: "rgba(14,15,24,0.8)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: "1rem", marginBottom: "1rem" }}>
                <div style={{ fontSize: "0.62rem", fontWeight: 600, letterSpacing: "0.14em", color: "rgba(255,255,255,0.3)", textTransform: "uppercase", marginBottom: "0.75rem" }}>💡 Recommendations</div>
                {verdict.recommendations.map((r, i) => (
                  <div key={i} style={{ display: "flex", gap: "0.5rem", fontSize: "0.8rem", color: "rgba(255,255,255,0.55)", lineHeight: 1.7, marginBottom: "0.3rem" }}>
                    <span style={{ color: "#22c55e", flexShrink: 0 }}>•</span>{r}
                  </div>
                ))}
              </div>
            )}

            {/* HCS attestation pill */}
            {attestation && (
              <div style={{ display: "flex", alignItems: "center", gap: "1rem", padding: "0.875rem 1.25rem", background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.15)", borderRadius: "0.875rem", marginBottom: contractAttestation ? "0.5rem" : 0 }}>
                <Shield size={15} style={{ color: "#22c55e", flexShrink: 0 }} />
                <span style={{ flex: 1, fontSize: "0.75rem", color: "rgba(255,255,255,0.5)" }}>
                  📨 HCS Attestation · Topic {attestation.topicId} · Seq #{attestation.sequenceNumber}
                </span>
                <a href={attestation.hashscanUrl} target="_blank" rel="noopener noreferrer"
                  style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "0.7rem", color: "#22c55e", textDecoration: "none", flexShrink: 0 }}>
                  HashScan <ExternalLink size={10} />
                </a>
              </div>
            )}

            {/* Smart Contract attestation pill */}
            {contractAttestation && (
              <div style={{ display: "flex", alignItems: "center", gap: "1rem", padding: "0.875rem 1.25rem", background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.15)", borderRadius: "0.875rem" }}>
                <span style={{ fontSize: "0.85rem", flexShrink: 0 }}>📜</span>
                <span style={{ flex: 1, fontSize: "0.75rem", color: "rgba(255,255,255,0.5)" }}>
                  🔗 Smart Contract · {contractAttestation.contractAddress.slice(0, 10)}...{contractAttestation.contractAddress.slice(-6)}
                </span>
                <a href={contractAttestation.hashscanUrl} target="_blank" rel="noopener noreferrer"
                  style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "0.7rem", color: "#22c55e", textDecoration: "none", flexShrink: 0 }}>
                  View TX <ExternalLink size={10} />
                </a>
              </div>
            )}

            {/* Agent attribution badge */}
            {agentUpdate && (
              <div style={{ display: "flex", alignItems: "center", gap: "1rem", padding: "0.875rem 1.25rem", background: "rgba(99,102,241,0.04)", border: "1px solid rgba(99,102,241,0.15)", borderRadius: "0.875rem", marginTop: "0.5rem" }}>
                <Users size={15} style={{ color: "#818cf8", flexShrink: 0 }} />
                <span style={{ flex: 1, fontSize: "0.75rem", color: "rgba(255,255,255,0.5)" }}>
                  🤖 Scanned by <strong style={{ color: "#818cf8" }}>{agentUpdate.agentName}</strong> · Verdicts: {agentUpdate.newVerdicts} · Reputation: {agentUpdate.newReputation}
                </span>
                <Link href="/network" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "0.7rem", color: "#818cf8", textDecoration: "none", flexShrink: 0 }}>
                  Network <ExternalLink size={10} />
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Powered by */}
        <div style={{ marginTop: "3rem", paddingTop: "1.5rem", borderTop: "1px solid rgba(255,255,255,0.04)", display: "flex", alignItems: "center", gap: "1.5rem", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.6rem", color: "rgba(255,255,255,0.18)", textTransform: "uppercase", letterSpacing: "0.12em" }}>Powered by</span>
          {["🌿 Hedera HCS", "🤖 OpenAI GPT-4o", "🌐 HOL Registry", "🔎 Mirror Node"].map(p => (
            <span key={p} style={{ fontSize: "0.7rem", color: "rgba(255,255,255,0.32)", fontWeight: 500 }}>{p}</span>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes spin   { from{transform:rotate(0deg)}  to{transform:rotate(360deg)} }
        @keyframes ticker { from{transform:translateX(0)} to{transform:translateX(-50%)} }
      `}</style>
    </div>
  );
}
