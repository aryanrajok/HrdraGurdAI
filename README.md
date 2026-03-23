# 🛡️ HederGuard AI – Token Risk Agent

> **Autonomous multi-agent AI network that analyses Hedera token safety, produces 0–100 risk scores, and logs immutable verdicts across HCS, EVM smart contracts, and HTS — with agent reputation, delegation, and GUARD token economics.**

Built for the **Hedera Hello Future Apex Hackathon** – AI & Agents Track + HOL Registry Bounty.

---

## 📸 Demo

| Chat Interface | Risk Analysis | HCS Attestation |
|---|---|---|
| ![Chat](https://via.placeholder.com/300x200/1a1a2e/6366f1?text=Chat+UI) | ![Analysis](https://via.placeholder.com/300x200/1a1a2e/22c55e?text=Risk+Score) | ![HCS](https://via.placeholder.com/300x200/1a1a2e/00d4aa?text=HCS+Log) |

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                      FRONTEND (Next.js)                       │
│  Scan │ Compare │ Portfolio │ Network Dashboard │ History     │
└──────────────────────────┬───────────────────────────────────┘
                           │ HTTP
┌──────────────────────────┴───────────────────────────────────┐
│                   BACKEND (Express + TypeScript)              │
│                                                               │
│  ┌────────────┐  ┌───────────────┐  ┌──────────────────────┐│
│  │   Routes    │  │   Agent       │  │    Services          ││
│  │ /api/chat   │  │ Orchestrator  │  │ ┌─────────────────┐ ││
│  │ /api/agent  │──│ ┌───────────┐ │  │ │  HederaService  │ ││
│  │ /api/hcs10  │  │ │ Intent    │ │──│ │  - Mirror Node  │ ││
│  │ /api/network│  │ │ Classifier│ │  │ │  - HCS Topics   │ ││
│  │ /api/health │  │ └───────────┘ │  │ │  - Attestation  │ ││
│  └────────────┘  │ ┌───────────┐ │  │ └─────────────────┘ ││
│                  │ │ Risk      │ │  │ ┌─────────────────┐ ││
│                  │ │ Engine    │ │  │ │  HCS10Service   │ ││
│                  │ │ (10-factor│ │  │ │  - HOL Registry │ ││
│                  │ │  scoring) │ │  │ │  - Messaging    │ ││
│                  │ └───────────┘ │  │ └─────────────────┘ ││
│                  └───────────────┘  │ ┌─────────────────┐ ││
│                                     │ │ MultiAgentSvc   │ ││
│                                     │ │ - AgentRegistry │ ││
│                                     │ │ - Reputation    │ ││
│                                     │ │ - Delegation    │ ││
│                                     │ └─────────────────┘ ││
│                                     │ ┌─────────────────┐ ││
│                                     │ │ ContractService │ ││
│                                     │ │ - TokenRisk     │ ││
│                                     │ │ - Verdict EVM   │ ││
│                                     │ └─────────────────┘ ││
│                                     └──────────────────────┘│
└──────────────────────────┬───────────────────────────────────┘
                           │
┌──────────────────────────┴───────────────────────────────────┐
│                    HEDERA NETWORK (Testnet)                    │
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │ Mirror Node  │  │ HCS Topics   │  │  HOL Registry    │   │
│  │ Token Data   │  │ Attestation  │  │  Agent Discovery │   │
│  │ Balances     │  │ Verdicts     │  │  HCS-10 Protocol │   │
│  └──────────────┘  └──────────────┘  └──────────────────┘   │
│                                                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  Smart Contracts (EVM via Hashio, Chain ID 296)         │ │
│  │  ┌─────────────────────┐  ┌───────────────────────┐    │ │
│  │  │ TokenRiskRegistry   │  │ AgentRegistry          │   │ │
│  │  │ Verdict storage     │  │ Reputation scoring     │   │ │
│  │  │ Scoring registry    │  │ Agent endorsements     │   │ │
│  │  │ Token analysis      │  │ Delegated scans        │   │ │
│  │  └─────────────────────┘  │ Feed subscriptions     │   │ │
│  │                           └───────────────────────┘    │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  GUARD Token (HTS Fungible)                             │ │
│  │  Scan fees · Agent staking · Community rewards          │ │
│  └─────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

---

## 🎯 How It Works

### Autonomous Agent Reasoning Loop

1. **Intent Classification** – User sends natural language → LLM + regex classifies intent (analyze, explain, help, status)
2. **Data Gathering** – Agent autonomously fetches on-chain data from Hedera Mirror Node (token info, balances, holders)
3. **Risk Analysis** – 10-factor weighted scoring engine evaluates: Admin Key, Supply Key, Freeze Key, Wipe Key, KYC Key, Pause Status, Holder Concentration, Token Age, Custom Fees, Deletion Status
4. **AI Interpretation** – GPT-4o-mini generates nuanced summary and actionable recommendations
5. **Autonomous Attestation** – Agent logs structured verdict to HCS topic (no human approval needed)
6. **Response** – Structured result with score, breakdown, and HashScan link returned to user

### This Is NOT a Chatbot

The agent:
- **Makes autonomous decisions** about what data to fetch and how to interpret it
- **Takes actions** (HCS logging, EVM recording, reputation update) without being explicitly asked
- **Produces structured outputs** (JSON verdicts with typed risk factors)
- **Uses a reasoning pipeline** (intent → data → analysis → action → response)
- **Collaborates with other agents** via endorsements, delegations, and feed subscriptions

---

## 🤖 Multi-Agent Architecture

### Agent Interaction Model

```
Agent A (Primary)                 Agent B (Specialist)
    │                                    │
    ├──── endorseAgent(B) ──────────────►│  (A attests B's trustworthiness)
    │                                    │
    ├──── delegateScan(B, token) ────────►│  (A hires B for deep analysis)
    │     + HBAR fee                     │
    │                                    ├── completeDelegation(score)
    │◄───────────────────────────────────┤  (B returns result + earns fee)
    │                                    │
    ├──── subscribeFeed(B) ─────────────►│  (A subscribes to B's verdicts)
    │                                    │
    ▼                                    ▼
  ┌─────────────────────────────────────────┐
  │          AgentRegistry (EVM)            │
  │  Reputation · Endorsements · Disputes   │
  │  Delegations · Feed Subscriptions       │
  └─────────────────────────────────────────┘
```

### Reputation Scoring

| Action | Reputation Impact |
|--------|------------------|
| Submit verdict | +0.5% |
| Receive endorsement | +2.0% |
| Complete delegation | +1.0% |
| Lose dispute | -5.0% |
| Starting reputation | 50.0% |
| Maximum reputation | 100.0% |

---

## 🪙 GUARD Token (HTS)

### Tokenomics

| Property | Value |
|----------|-------|
| Symbol | `GUARD` |
| Type | HTS Fungible Common |
| Max Supply | 100,000,000.00 |
| Decimals | 2 |

### Token Economy

| Use Case | Cost / Reward |
|----------|---------------|
| Scan fee | 1.00 GUARD per analysis |
| Endorsement reward | 5.00 GUARD per endorsement |
| Delegation min fee | 0.5 HBAR per delegated scan |
| Reputation stake | 100.00 GUARD to register agent |
| Slash penalty | 50.00 GUARD per upheld dispute |

### Token Allocation

| Allocation | Amount | % |
|------------|--------|---|
| Agent Rewards | 4,000,000 | 40% |
| Scan Fee Pool | 2,000,000 | 20% |
| Community Reports | 2,000,000 | 20% |
| Staking Reserve | 1,000,000 | 10% |
| Development | 1,000,000 | 10% |

### How This Drives Hedera Ecosystem Growth

| Metric | Impact |
|--------|--------|
| **TPS** | 5-7 Hedera transactions per scan (HCS + 2× EVM + HTS) |
| **Account Creation** | Each new agent creates a Hedera account |
| **Token Activity** | GUARD transfers for fees, staking, rewards |
| **Smart Contract Usage** | 2 contracts called on every scan |
| **HCS Activity** | Attestation logs grow with every verdict |

---

## 📦 Entities (On-Chain)

> For hackathon judges: links to relevant on-chain entities

| Entity | ID | HashScan |
|--------|----|---|
| HCS Attestation Topic | `0.0.8027840` | [View](https://hashscan.io/testnet/topic/0.0.8027840) |
| Agent Account | `0.0.8027841` | [View](https://hashscan.io/testnet/account/0.0.8027841) |
| Agent Inbound Topic | `0.0.8027843` | [View](https://hashscan.io/testnet/topic/0.0.8027843) |
| TokenRiskRegistry Contract | `0x25e35bE63B652159A82a668Cc5D60fad4F96f33f` | [View](https://hashscan.io/testnet/contract/0x25e35bE63B652159A82a668Cc5D60fad4F96f33f) |
| AgentRegistry Contract | `0xA8C74cd081D94c949C2255af5D00910a57eFFED3` | [View](https://hashscan.io/testnet/contract/0xA8C74cd081D94c949C2255af5D00910a57eFFED3) |
| GUARD Token (HTS) | `0.0.8033413` | [View](https://hashscan.io/testnet/token/0.0.8033413) |

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS |
| Backend | Express.js, TypeScript, Node.js |
| Smart Contracts | Solidity 0.8.24, Hardhat, ethers.js (TokenRiskRegistry + AgentRegistry) |
| HTS Token | GUARD fungible token (scan fees, staking, rewards) |
| AI | OpenAI GPT-4o-mini (intent classification + summary) |
| Hedera SDK | `@hashgraph/sdk` v2.60+ |
| HOL / HCS-10 | `@hashgraphonline/standards-sdk` v3+ |
| Protocol | HCS-10 (OpenConvAI) |
| Data Source | Hedera Mirror Node REST API |
| EVM RPC | Hashio JSON-RPC Relay (Chain ID 296) |

---

## 📁 Folder Structure

```
HederGuard AI/
├── backend/
│   ├── src/
│   │   ├── agent/
│   │   │   ├── orchestrator.ts    # Autonomous decision-making layer
│   │   │   └── risk-engine.ts     # 10-factor risk scoring
│   │   ├── routes/
│   │   │   ├── chat.ts            # Chat API (POST + SSE)
│   │   │   ├── agent.ts           # Agent metadata + direct analysis
│   │   │   ├── hcs10.ts           # HCS-10 protocol endpoints
│   │   │   ├── portfolio.ts       # Portfolio scanner
│   │   │   ├── history.ts         # On-chain attestation history
│   │   │   └── health.ts          # Health check
│   │   ├── services/
│   │   │   ├── hedera.ts          # Hedera SDK + Mirror Node
│   │   │   ├── hcs10.ts           # HOL Standards SDK wrapper
│   │   │   └── contract.ts        # Smart contract integration
│   │   ├── scripts/
│   │   │   └── register-agent.ts  # One-time HOL registration
│   │   └── index.ts               # Express server entry
│   ├── package.json
│   └── tsconfig.json
├── contracts/
│   ├── contracts/
│   │   └── TokenRiskRegistry.sol  # On-chain verdict registry
│   ├── scripts/
│   │   └── deploy.ts              # Hedera Testnet deployment
│   ├── hardhat.config.ts          # Network config (Chain ID 296)
│   └── package.json
├── frontend/
│   ├── src/app/
│   │   ├── globals.css            # Design system
│   │   ├── layout.tsx             # Root layout + SEO
│   │   ├── page.tsx               # Scanner UI + Score Visualiser
│   │   ├── portfolio/page.tsx     # Portfolio scanner
│   │   ├── history/page.tsx       # On-chain history viewer
│   │   └── compare/page.tsx       # Token comparison
│   └── package.json
├── .env.example
├── package.json                   # Root orchestration
└── README.md
```

---

## 🚀 How to Run Locally

### Prerequisites

- Node.js 18+
- Hedera Testnet account with HBAR ([portal.hedera.com](https://portal.hedera.com))
- OpenAI API key

### 1. Clone and Install

```bash
git clone https://github.com/your-org/hederguard-ai.git
cd hederguard-ai
npm run setup
```

### 2. Configure Environment

```bash
cp .env.example backend/.env
# Edit backend/.env with your credentials
```

### 3. Register Agent with HOL (one-time)

```bash
cd backend
npm run register-agent
# Copy the output env vars into .env
```

### 4. Start Development Servers

```bash
# From root
npm run dev
```

- Frontend: http://localhost:3000
- Backend: http://localhost:4000
- Health: http://localhost:4000/api/health

### 5. Test the Agent

1. Open http://localhost:3000
2. Type a Hedera token ID (e.g. `0.0.4710435`)
3. Watch the agent fetch data, analyse, and log to HCS

---

## 🏆 Hackathon Judging Checklist

| Requirement | Status | Implementation |
|-------------|--------|----------------|
| ✅ Real autonomous AI agent | ✅ | Intent classification → data fetching → risk scoring → HCS attestation (no human in the loop for decisions) |
| ✅ HOL Registry registration | ✅ | `createAndRegisterAgent()` via `@hashgraphonline/standards-sdk` |
| ✅ Externally reachable (HCS-10) | ✅ | Agent has inbound/outbound topics, polls for messages, responds autonomously |
| ✅ Natural language chat UI | ✅ | Next.js chat interface with markdown, score visualisation, quick actions |
| ✅ Meaningful Hedera integration | ✅ | HCS attestation logging, Mirror Node for token data, agent identity on Hedera |
| ✅ **Smart Contract on Testnet** | ✅ | `TokenRiskRegistry.sol` deployed on Hedera Testnet EVM (Chain ID 296) via Hashio |
| ✅ Structured outputs | ✅ | Typed `RiskVerdict` with 10 factors, scores, recommendations |
| ✅ Not a simple chatbot | ✅ | Autonomous decision-making pipeline with deterministic + AI reasoning |

---

## 🔗 Key Functions

| Function | File | Purpose |
|----------|------|---------|
| `processMessage()` | `backend/src/agent/orchestrator.ts` | Main agent entry point – intent → action → response |
| `classifyIntent()` | `backend/src/agent/orchestrator.ts` | LLM + regex intent classification |
| `analyzeToken()` | `backend/src/agent/risk-engine.ts` | 10-factor deterministic risk scoring |
| `generateAISummary()` | `backend/src/agent/risk-engine.ts` | LLM-powered nuanced interpretation |
| `logVerdict()` | `backend/src/services/hedera.ts` | Submits verdict to HCS topic |
| `submitVerdict()` | `backend/src/services/contract.ts` | Logs verdict to TokenRiskRegistry smart contract |
| `createAndRegister()` | `backend/src/services/hcs10.ts` | HOL Registry registration |
| `startPolling()` | `backend/src/services/hcs10.ts` | HCS-10 inbound message monitor |

---

## 📄 License

MIT

---

Built with ❤️ for the Hedera Hello Future Apex Hackathon
