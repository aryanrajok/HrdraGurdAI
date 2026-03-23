"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, GitCompare, Wallet, Clock, Scan, Users } from "lucide-react";

const NAV_ITEMS = [
    { href: "/", label: "Scan", icon: Scan },
    { href: "/compare", label: "Compare", icon: GitCompare },
    { href: "/portfolio", label: "Portfolio", icon: Wallet },
    { href: "/network", label: "Network", icon: Users },
    { href: "/history", label: "History", icon: Clock },
];

export default function Nav() {
    const pathname = usePathname();

    return (
        <header
            style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0.65rem 1.5rem",
                position: "sticky",
                top: 0,
                zIndex: 50,
                borderBottom: "1px solid var(--border-color)",
                background: "var(--bg-glass)",
                backdropFilter: "blur(20px)",
                WebkitBackdropFilter: "blur(20px)",
            }}
        >
            {/* Logo */}
            <Link href="/" style={{ display: "flex", alignItems: "center", gap: "0.75rem", textDecoration: "none" }}>
                <div
                    style={{
                        width: "2.5rem",
                        height: "2.5rem",
                        borderRadius: "0.75rem",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background: "var(--accent-gradient)",
                    }}
                >
                    <Shield size={20} color="white" />
                </div>
                <div>
                    <div className="gradient-text" style={{ fontSize: "1.1rem", fontWeight: 700, lineHeight: 1.2 }}>
                        HederGuard AI
                    </div>
                    <div style={{ fontSize: "0.6rem", color: "var(--text-muted)" }}>Token Risk Agent</div>
                </div>
            </Link>

            {/* Nav links */}
            <nav style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                    const active = pathname === href;
                    return (
                        <Link
                            key={href}
                            href={href}
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "0.4rem",
                                padding: "0.4rem 0.75rem",
                                borderRadius: "0.6rem",
                                fontSize: "0.8rem",
                                fontWeight: active ? 600 : 400,
                                textDecoration: "none",
                                color: active ? "var(--accent-primary)" : "var(--text-muted)",
                                background: active ? "rgba(34,197,94,0.12)" : "transparent",
                                border: active ? "1px solid rgba(34,197,94,0.2)" : "1px solid transparent",
                                transition: "all 0.2s ease",
                            }}
                        >
                            <Icon size={14} />
                            {label}
                        </Link>
                    );
                })}
            </nav>

            {/* Status badge */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <div
                    style={{
                        width: "0.5rem",
                        height: "0.5rem",
                        borderRadius: "50%",
                        background: "var(--hedera-green)",
                        animation: "status-pulse 2s ease-in-out infinite",
                    }}
                />
                <span style={{ fontSize: "0.7rem", color: "var(--hedera-green)", fontWeight: 500 }}>
                    Testnet
                </span>
            </div>
        </header>
    );
}
