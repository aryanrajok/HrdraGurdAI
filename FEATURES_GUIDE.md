# 🛡️ HederGuard AI — Complete Features Guide

> **Version**: 1.0.0 · **Last Updated**: 26 Feb 2026
> This document explains every feature in HederGuard AI, how each one works behind the scenes, and how to use them.

---

## 📋 Table of Contents

1. [Architecture Overview](#-architecture-overview)
2. [Feature 1: Token Risk Scanner (Home Page)](#-feature-1-token-risk-scanner-home-page)
3. [Feature 2: Token Comparison](#-feature-2-token-comparison)
4. [Feature 3: Portfolio Scanner](#-feature-3-portfolio-scanner)
5. [Feature 4: On-Chain History Browser](#-feature-4-on-chain-history-browser)
6. [Feature 5: Agent Network (Multi-Agent Collaboration)](#-feature-5-agent-network-multi-agent-collaboration)
7. [Smart Contracts](#-smart-contracts)
8. [GUARD Token & Tokenomics](#-guard-token--tokenomics)
9. [Backend API Reference](#-backend-api-reference)
10. [How to Run & Test](#-how-to-run--test)

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        HederGuard AI System                            │
│                                                                         │
│   ┌──────────────┐        ┌──────────────────┐        ┌─────────────┐  │
│   │   Frontend    │  API   │     Backend      │  RPC   │   Hedera    │  │
│   │  (Next.js)    │───────▶│   (Express.js)   │───────▶│  Network    │  │
│   │  Port: 3001   │        │   Port: 4000     │        │  (Testnet)  │  │
│   └──────────────┘        └──────────────────┘        └─────────────┘  │
│                                    │                         │          │
│                                    │                    ┌────┴────┐     │
│                                    │                    │ Hedera  │     │
│                                    ├───▶ OpenAI GPT-4o  │Services │     │
│                                    │                    ├─────────┤     │
│                                    │                    │ HCS     │     │
│                                    │                    │ HTS     │     │
│                                    │                    │ EVM     │     │
│                                    │                    │ Mirror  │     │
│                                    │                    │ Node    │     │
│                                    │                    └─────────┘     │
│                                    │                                    │
│                              ┌─────┴──────┐                            │
│                              │  Smart      │                            │
│                              │  Contracts  │                            │
│                              │ (Solidity)  │                            │
│                              └────────────┘                            │
└─────────────────────────────────────────────────────────────────────────┘
```

### Key Technologies Used

| Technology | Purpose |
|---|---|
| **Hedera Consensus Service (HCS)** | Immutable attestation logs — every risk verdict is permanently recorded |
| **HCS-10 Protocol** | Agent-to-agent communication standard — other agents can message ours |
| **Hedera Token Service (HTS)** | GUARD token creation for scan rewards and staking |
| **Smart Contracts (EVM)** | On-chain AgentRegistry + TokenRiskRegistry contracts |
| **Mirror Node API** | Reads token metadata, balances, holder data (free, no cost) |
| **OpenAI GPT-4o** | AI-powered risk reasoning and recommendations |

---

## 🔍 Feature 1: Token Risk Scanner (Home Page)

**URL**: `http://localhost:3001/`

### What It Does
The main scanner lets you paste any **Hedera token ID** (format: `0.0.XXXXX`) and get an instant AI-powered safety score. It analyses 10 risk factors and logs the verdict permanently to Hedera HCS.

### How It Works — Step by Step

```
User enters token ID (e.g. 0.0.731861)
          │
          ▼
┌──────────────────────────────────────────────┐
│ Step 1: Fetch On-Chain Data                  │
│   • GET /api/v1/tokens/{id}       → metadata │
│   • GET /api/v1/tokens/{id}/balances → holders│
│   (Source: Mainnet Mirror Node — FREE)       │
└──────────────────┬───────────────────────────┘
                   ▼
┌──────────────────────────────────────────────┐
│ Step 2: Run 10-Factor Risk Analysis          │
│   1. Admin Key (can modify token?)           │
│   2. Freeze Key (can freeze holders?)        │
│   3. Wipe Key (can delete balances?)         │
│   4. Supply Key (can mint unlimited?)        │
│   5. KYC Key (can block transfers?)          │
│   6. Pause Key (can halt everything?)        │
│   7. Holder Concentration (whale risk)       │
│   8. Supply Configuration (finite vs infinite)│
│   9. Token Metadata (name, symbol quality)   │
│  10. Custom Fees (hidden fees?)              │
│                                              │
│  Each factor gets a score 0-100              │
│  Weighted average → Overall Score            │
└──────────────────┬───────────────────────────┘
                   ▼
┌──────────────────────────────────────────────┐
│ Step 3: AI Reasoning (OpenAI GPT-4o)         │
│   Generates human-readable explanations      │
│   and recommendations for each factor        │
└──────────────────┬───────────────────────────┘
                   ▼
┌──────────────────────────────────────────────┐
│ Step 4: Log Verdict to HCS                   │
│   Submits attestation message to HCS Topic   │
│   Topic ID: 0.0.8027840 (Testnet)            │
│   ⚡ This creates a real Hedera transaction   │
│   💰 Costs ~0.0001 HBAR (from testnet HBAR)  │
└──────────────────┬───────────────────────────┘
                   ▼
┌──────────────────────────────────────────────┐
│ Step 5: Return Results to Frontend           │
│   • Circular gauge with score 0-100          │
│   • Risk level badge (SAFE / LOW / MEDIUM /  │
│     HIGH / CRITICAL)                         │
│   • Factor-by-factor breakdown cards         │
│   • AI recommendations                      │
│   • HashScan link to on-chain attestation    │
└──────────────────────────────────────────────┘
```

### Risk Levels

| Score Range | Level | Meaning |
|---|---|---|
| 80–100 | 🟢 SAFE | Token has strong security properties |
| 60–79 | 🟡 LOW | Minor risks, generally safe |
| 40–59 | 🟠 MEDIUM | Notable risks, proceed with caution |
| 20–39 | 🔴 HIGH | Significant danger signals |
| 0–19 | ⛔ CRITICAL | Extremely risky, likely a scam |

### Example Tokens to Try

| Token | ID | Expected Risk |
|---|---|---|
| SAUCE (SaucerSwap) | `0.0.731861` | LOW — established DeFi token |
| USDC (USD Coin) | `0.0.456858` | LOW — regulated stablecoin |
| HBARX (Stader) | `0.0.834116` | LOW — liquid staking token |

### Scrolling Coin Ticker
The bottom ticker shows popular Hedera tokens. **Click any token** in the ticker to instantly scan it — no need to type!

---

## ⚔️ Feature 2: Token Comparison

**URL**: `http://localhost:3001/compare`

### What It Does
Enter **two** Hedera token IDs side-by-side. Both are analysed in parallel, and the results are displayed together with a **winner banner** showing which token is safer.

### How It Works

```
User enters Token A and Token B
          │
          ▼
┌─────────────────────────────────────┐
│  Both tokens analysed IN PARALLEL   │
│                                     │
│  Token A ──▶ Full 10-factor scan    │
│  Token B ──▶ Full 10-factor scan    │
│                                     │
│  (Same process as the main scanner  │
│   but both run simultaneously)      │
└──────────────┬──────────────────────┘
               ▼
┌─────────────────────────────────────┐
│  Side-by-side results displayed     │
│                                     │
│  ┌─────────┐    ┌─────────┐        │
│  │ Token A  │ vs │ Token B  │       │
│  │ Score: 73│    │ Score: 89│       │
│  │  LOW     │    │  SAFE    │       │
│  └─────────┘    └─────────┘        │
│                                     │
│  🏆 Winner Banner: Token B is safer │
└─────────────────────────────────────┘
```

### Use Cases
- **Choosing between two investments** — which is safer?
- **Comparing a new token against a known safe one** — is this new token as safe as USDC?
- **Hackathon demo** — impressive visual side-by-side comparison

---

## 👛 Feature 3: Portfolio Scanner

**URL**: `http://localhost:3001/portfolio`

### What It Does
Analyse multiple tokens at once and get a **portfolio risk overview** with an average safety score.

### Two Modes:

#### ⚡ Mode 1: Manual Portfolio (Default — Recommended)
You manually add token IDs (up to 6) and click Analyse. Pre-loaded with SAUCE, USDC, HBARX.

```
How it works:
1. Add token IDs using chips or use a quick preset
2. Click "Analyse 3 Tokens"
3. All tokens are analysed in parallel via the /api/agent/analyze endpoint
4. Results shown with:
   • Portfolio Score (weighted average)
   • Safe vs Risky token count
   • Per-token score bar with HashScan link
```

#### 🔍 Mode 2: By Account ID
Enter any Hedera account ID to automatically scan all HTS tokens that account holds.

```
How it works:
1. Enter Account ID (e.g. 0.0.10298370)
2. Backend calls: GET /api/v1/accounts/{id}/tokens (Testnet Mirror Node)
3. If testnet returns nothing, tries Mainnet Mirror Node as fallback
4. Analyses up to 5 tokens from the account
5. Shows same portfolio summary
```

> [!NOTE]
> **Why does "By Account ID" often show 0 tokens?**
> Most testnet accounts only hold HBAR (cryptocurrency), not HTS tokens.
> The Portfolio Scanner specifically looks for **HTS token associations**.
> Use the **Manual Portfolio** tab for guaranteed results.

### Quick Presets
- **🔷 DeFi Pack**: SAUCE + USDC + HBARX → All real mainnet tokens
- **⚠️ Mixed Risk**: SAUCE + MARTICOIN + MYRO → Mix of safe and risky

---

## 📜 Feature 4: On-Chain History Browser

**URL**: `http://localhost:3001/history`

### What It Does
Shows every past risk analysis verdict that was logged to Hedera HCS. These are **permanent, immutable records** that can never be changed or deleted.

### How It Works

```
Page loads
    │
    ▼
Backend calls Testnet Mirror Node:
GET /api/v1/topics/0.0.8027840/messages?limit=20&order=desc
    │
    ▼
Each HCS message is decoded (base64 → JSON):
{
  "schema": "HederGuard-Risk-Attestation-v1",
  "tokenId": "0.0.731861",
  "score": 73,
  "riskLevel": "LOW",
  "summary": "SAUCE (SAUCE) received a safety score of 73/100...",
  "timestamp": "2026-02-25T00:02:08.459Z",
  "agentVersion": "1.0.0"
}
    │
    ▼
Displayed as a timeline with:
• Token ID and name
• Risk level pill (colored badge)
• Score out of 100
• Relative timestamp ("2 hours ago")
• HCS sequence number
• Direct link to HashScan (on-chain proof)
```

> [!IMPORTANT]
> The History page always reads from the **Testnet** Mirror Node because the
> HCS attestation topic (`0.0.8027840`) is on testnet. This is separate from
> the token data Mirror Node which now reads **Mainnet** tokens.

### What Makes This Special for the Hackathon
This proves your agent is **truly autonomous** — it logs verdicts immutably on-chain without any human approval. Each attestation is verifiable by anyone via HashScan.

---

## 🌐 Feature 5: Agent Network (Multi-Agent Collaboration)

**URL**: `http://localhost:3001/network`

### What It Does
This is the most advanced feature — it shows a **multi-agent collaboration network** where AI agents can register, endorse each other, delegate scans, and earn reputation. This is powered by **Solidity smart contracts** deployed on Hedera.

### Four Sub-Tabs:

#### 📊 Tab 1: Overview
Shows network-wide statistics:

| Stat | Meaning |
|---|---|
| **Total Agents** | How many AI agents are registered on-chain |
| **Endorsements** | Agent-to-agent trust verifications |
| **Delegations** | Inter-agent scan handoffs (hiring specialists) |
| **Avg Reputation** | Network-wide trust percentage |

Also shows:
- **Network Health Badge** (excellent / good / warning)
- **GUARD Token** status (if deployed)
- **Hedera Services Used** — lists all 6+ Hedera services the app uses

#### 👥 Tab 2: Agents
Lists all registered agents with:
- Agent name and specialty
- Hedera account ID
- Reputation bar (0–100%)
- Verdict count, endorsements, delegations, disputes
- Active/Inactive status

#### 💰 Tab 3: Tokenomics
Shows the **GUARD token** economy:

| Item | Value |
|---|---|
| **Max Supply** | 100,000,000 GUARD |
| **Scan Fee** | 1.00 GUARD per analysis |
| **Endorsement Reward** | 5.00 GUARD per endorsement given |
| **Delegation Min Fee** | 0.5 HBAR per delegated scan |
| **Reputation Stake** | 100.00 GUARD to register as agent |
| **Slash Penalty** | 50.00 GUARD per upheld dispute |

**Token Allocation:**
- 40% — Agent Rewards
- 20% — Scan Fee Pool
- 20% — Community Reports
- 10% — Staking Reserve
- 10% — Development

#### 🏗️ Tab 4: Architecture
Shows the complete multi-agent interaction flow diagram:

```
How agents collaborate:
═══════════════════════

1. 🔍 Analyze  — Agents independently scan tokens
2. 📜 Attest   — Results logged immutably on HCS + Smart Contracts
3. 👍 Endorse  — Agents validate each other's verdicts (builds trust)
4. 🤝 Delegate — Agents "hire" specialists for deeper analysis
5. 📡 Subscribe — Agents follow each other's risk intelligence feeds
6. ⚡ Earn GUARD — Tokens reward accurate analysis and collaboration
```

### Transaction Flow Per Scan

```
1. User → API          Submit token ID
2. Agent → Mirror Node Fetch token metadata + holders + balances
3. Agent → OpenAI      AI risk classification
4. Agent → HCS         Log immutable attestation (HCS Topic)
5. Agent → EVM         Record verdict on TokenRiskRegistry contract
6. Agent → EVM         Update reputation on AgentRegistry contract
7. Agent → HTS         Collect GUARD fee / reward token
   ─────────────────────────────────────
   Total: 5–7 Hedera transactions per scan ⚡
```

---

## 📄 Smart Contracts

Two Solidity contracts are deployed on Hedera EVM (testnet):

### 1. `AgentRegistry.sol`
**Purpose**: On-chain registry for all AI agents in the network.

**Key Functions:**
- `registerAgent()` — Register a new AI agent
- `endorseAgent()` — Endorse another agent (increases their reputation)
- `disputeAgent()` — File a dispute against a bad verdict
- `delegateScan()` — Hire a specialist agent
- `completeDelegation()` — Mark a delegated scan as complete
- `getAgentProfile()` — View an agent's reputation and stats

### 2. `TokenRiskRegistry.sol`
**Purpose**: Permanent on-chain record of every token risk verdict.

**Key Functions:**
- `submitVerdict()` — Record a risk score for a token
- `getVerdict()` — Look up the latest verdict for any token
- `getVerdictHistory()` — View all past verdicts for a token

### Deploying the Contracts

```bash
cd contracts
npm install
npx hardhat run scripts/deploy.ts --network hedera_testnet
```

---

## 🪙 GUARD Token & Tokenomics

**GUARD** is an HTS fungible token created on Hedera that powers the multi-agent economy:

### How It Works

```
┌─────────────┐    scan fee     ┌─────────────┐
│    User      │ ──────────────▶│   Agent A    │
│  (1 GUARD)   │                │  (earns fee) │
└─────────────┘                └──────┬──────┘
                                      │ endorses
                                      ▼
                               ┌─────────────┐
                               │   Agent B    │
                               │ (+5 GUARD    │
                               │  reward)     │
                               └─────────────┘
```

### Why This Matters for the Hackathon
The GUARD token demonstrates meaningful use of **Hedera Token Service (HTS)**, which is a key judging criterion. It shows:
- Token creation on Hedera
- Token transfers for economic incentives
- Staking mechanics with reputation
- Dispute resolution with slashing

---

## 🔌 Backend API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Server health check |
| POST | `/api/agent/analyze` | Analyse a single token (`{ tokenId: "0.0.XXXXX" }`) |
| POST | `/api/chat` | Chat-style token analysis |
| GET | `/api/portfolio/:accountId` | Scan all tokens held by an account |
| GET | `/api/history?limit=20` | Fetch HCS attestation history |
| GET | `/api/network/stats` | Multi-agent network statistics |
| GET | `/api/network/agents` | List all registered agents |
| GET | `/api/network/agents/:address` | Single agent profile |
| GET | `/api/network/tokenomics` | GUARD token economy data |
| GET | `/api/hcs10/messages` | HCS-10 protocol messages |

---

## 🚀 How to Run & Test

### Prerequisites
- Node.js 18+
- NPM

### Start the Backend
```bash
cd backend
npm install
npm run dev
# ✅ Running on http://localhost:4000
```

### Start the Frontend
```bash
cd frontend   # (or from root: npm run dev)
npx next dev --port 3001
# ✅ Running on http://localhost:3001
```

### Quick Test Checklist

| # | Test | Steps |
|---|---|---|
| 1 | **Scan a token** | Go to `/` → Click "SAUCE Safe" → Verify gauge + factor cards appear |
| 2 | **Compare two tokens** | Go to `/compare` → Enter `0.0.731861` and `0.0.456858` → See winner |
| 3 | **Portfolio scan** | Go to `/portfolio` → Click "Analyse 3 Tokens" → See portfolio score |
| 4 | **History browser** | Go to `/history` → Click Refresh → See past attestations with HashScan links |
| 5 | **Agent Network** | Go to `/network` → Browse all 4 tabs (Overview, Agents, Tokenomics, Architecture) |
| 6 | **Ticker interaction** | Go to `/` → Click any token in the scrolling ticker → Auto-scans |

### Environment Configuration

**Backend `.env`:**
```env
HEDERA_ACCOUNT_ID=0.0.8000258
HEDERA_PRIVATE_KEY=<your-key>
HEDERA_NETWORK=testnet          # HCS writes go to testnet (free)
HEDERA_MIRROR_NODE_URL=https://mainnet.mirrornode.hedera.com  # Token reads from mainnet (real data)
OPENAI_API_KEY=sk-proj-...
HCS_ATTESTATION_TOPIC_ID=0.0.8027840
```

> [!TIP]
> **Why two networks?**
> - **Mainnet Mirror Node** = Read real token data (SAUCE, USDC, HBARX) — FREE
> - **Testnet HCS** = Write attestations — FREE (uses testnet HBAR)
> - This gives the best demo experience without spending real money!

---

## 🎯 Hackathon Judging Criteria Alignment

| Criteria | How We Meet It |
|---|---|
| **Autonomous AI Agent** | Agent scans, reasons, and logs verdicts without human input |
| **HOL Registry** | Agent registered via HCS-10 protocol |
| **HCS Integration** | Immutable attestation logs on HCS topic |
| **HTS Integration** | GUARD token for scan fees, rewards, and staking |
| **Smart Contracts** | AgentRegistry + TokenRiskRegistry on Hedera EVM |
| **Multi-Agent** | Endorsements, delegations, reputation system |
| **Web UI** | Professional scanner interface with 5 pages |
| **Hedera Ecosystem Metrics** | 5–7 transactions per scan (TPS, account creation, token activity) |

---

*Built for the **Hedera Hello Future Apex Hackathon** — AI & Agents track*
