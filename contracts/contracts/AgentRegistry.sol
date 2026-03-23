// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title  AgentRegistry
 * @notice Multi-agent reputation & collaboration layer for HederGuard AI.
 *
 *         Agents register on-chain, accumulate reputation through verdicts,
 *         delegate deeper scans to specialist agents, and subscribe to each
 *         other's risk intelligence feeds – all verifiable on Hedera.
 *
 * @dev    Deployed on Hedera Testnet EVM (Chain ID 296) alongside
 *         TokenRiskRegistry for verdict storage.
 *
 *  Architecture
 *  ─────────────────────────────────────────────────────
 *   Agent A  ──► registerAgent()
 *   Agent A  ──► submitVerdict()           ⟹ reputation ↑
 *   Agent B  ──► endorseAgent(A)           ⟹ A reputation ↑
 *   Agent B  ──► disputeVerdict(A, token)  ⟹ A reputation ↓ if dispute wins
 *   Agent C  ──► delegateScan(A, token)    ⟹ A earns fee, C gets verdict
 *   Agent D  ──► subscribeFeed(A)          ⟹ D gets notified of A's verdicts
 */
contract AgentRegistry {

    // ────────────────────────────────────────────
    //  Data Structures
    // ────────────────────────────────────────────

    struct AgentProfile {
        address   addr;           // EVM address
        string    hederaId;       // e.g. "0.0.8027841"
        string    name;           // human-readable name
        string    specialty;      // e.g. "token-risk", "nft-valuation"
        uint256   reputation;     // 0-10000 (basis points, 10000 = 100.00%)
        uint256   totalVerdicts;  // number of verdicts submitted
        uint256   endorsements;   // endorsements received
        uint256   disputes;       // disputes lost
        uint256   delegationsCompleted;
        uint256   registeredAt;
        bool      active;
    }

    struct Delegation {
        address   requester;      // agent requesting the scan
        address   delegate;       // specialist agent doing the scan
        string    tokenId;        // Hedera token to scan
        uint256   fee;            // HBAR fee in wei
        bool      completed;
        uint8     score;          // result score (0-100)
        uint256   createdAt;
        uint256   completedAt;
    }

    struct Endorsement {
        address   endorser;
        address   endorsed;
        string    reason;
        uint256   timestamp;
    }

    // ────────────────────────────────────────────
    //  State
    // ────────────────────────────────────────────

    address public owner;                                          // contract owner
    mapping(address => AgentProfile)  public agents;               // addr → profile
    address[] public agentList;                                    // all registered agents
    mapping(address => bool) private _agentExists;                 // dedup

    Delegation[] public delegations;                               // all delegations
    Endorsement[] public endorsements;                             // all endorsements

    mapping(address => address[]) public subscribers;              // agent → subscribers
    mapping(address => mapping(address => bool)) public isSubscribed;

    uint256 public totalAgents;
    uint256 public totalDelegations;
    uint256 public totalEndorsements;

    uint256 constant BASE_REPUTATION = 5000;    // start at 50%
    uint256 constant MAX_REPUTATION  = 10000;   // 100%
    uint256 constant VERDICT_BOOST   = 50;      // +0.5% per verdict
    uint256 constant ENDORSE_BOOST   = 200;     // +2% per endorsement
    uint256 constant DISPUTE_PENALTY = 500;     // -5% per lost dispute
    uint256 constant DELEGATE_BOOST  = 100;     // +1% per delegation completed

    // ────────────────────────────────────────────
    //  Events
    // ────────────────────────────────────────────

    event AgentRegistered(address indexed agent, string hederaId, string name, string specialty);
    event AgentDeactivated(address indexed agent);
    event VerdictRecorded(address indexed agent, string tokenId, uint8 score, uint256 newReputation);
    event AgentEndorsed(address indexed endorser, address indexed endorsed, string reason, uint256 newReputation);
    event VerdictDisputed(address indexed disputer, address indexed target, string tokenId, bool upheld);
    event DelegationCreated(uint256 indexed delegationId, address requester, address delegate, string tokenId, uint256 fee);
    event DelegationCompleted(uint256 indexed delegationId, address delegate, uint8 score, uint256 newReputation);
    event FeedSubscribed(address indexed subscriber, address indexed agent);
    event FeedUnsubscribed(address indexed subscriber, address indexed agent);

    // ────────────────────────────────────────────
    //  Modifiers
    // ────────────────────────────────────────────

    modifier onlyOwner() {
        require(msg.sender == owner, "AgentRegistry: not owner");
        _;
    }

    modifier onlyAgent() {
        require(agents[msg.sender].active, "AgentRegistry: not a registered agent");
        _;
    }

    // ────────────────────────────────────────────
    //  Constructor
    // ────────────────────────────────────────────

    constructor() {
        owner = msg.sender;
    }

    // ════════════════════════════════════════════
    //  AGENT LIFECYCLE
    // ════════════════════════════════════════════

    /**
     * @notice Register as an agent in the network.
     */
    function registerAgent(
        string calldata hederaId,
        string calldata name,
        string calldata specialty
    ) external {
        require(!_agentExists[msg.sender], "Already registered");
        require(bytes(hederaId).length > 0, "Hedera ID required");

        agents[msg.sender] = AgentProfile({
            addr: msg.sender,
            hederaId: hederaId,
            name: name,
            specialty: specialty,
            reputation: BASE_REPUTATION,
            totalVerdicts: 0,
            endorsements: 0,
            disputes: 0,
            delegationsCompleted: 0,
            registeredAt: block.timestamp,
            active: true
        });

        agentList.push(msg.sender);
        _agentExists[msg.sender] = true;
        totalAgents++;

        emit AgentRegistered(msg.sender, hederaId, name, specialty);
    }

    /**
     * @notice Deactivate own agent (soft delete).
     */
    function deactivateAgent() external onlyAgent {
        agents[msg.sender].active = false;
        emit AgentDeactivated(msg.sender);
    }

    // ════════════════════════════════════════════
    //  VERDICT & REPUTATION
    // ════════════════════════════════════════════

    /**
     * @notice Record a verdict and boost agent's reputation.
     * @dev    Called by the backend after TokenRiskRegistry.submitVerdict()
     */
    function recordVerdict(string calldata tokenId, uint8 score) external onlyAgent {
        agents[msg.sender].totalVerdicts++;
        _boostReputation(msg.sender, VERDICT_BOOST);

        emit VerdictRecorded(msg.sender, tokenId, score, agents[msg.sender].reputation);
    }

    /**
     * @notice Endorse another agent (agent-to-agent attestation).
     */
    function endorseAgent(address target, string calldata reason) external onlyAgent {
        require(target != msg.sender, "Cannot endorse yourself");
        require(agents[target].active, "Target not active");

        agents[target].endorsements++;
        _boostReputation(target, ENDORSE_BOOST);

        endorsements.push(Endorsement({
            endorser: msg.sender,
            endorsed: target,
            reason: reason,
            timestamp: block.timestamp
        }));
        totalEndorsements++;

        emit AgentEndorsed(msg.sender, target, reason, agents[target].reputation);
    }

    /**
     * @notice Dispute another agent's verdict (owner arbitrates).
     * @dev    For hackathon demo: owner decides if dispute is upheld.
     */
    function resolveDispute(
        address targetAgent,
        string calldata tokenId,
        bool upheld
    ) external onlyOwner {
        if (upheld) {
            agents[targetAgent].disputes++;
            _penalizeReputation(targetAgent, DISPUTE_PENALTY);
        }
        emit VerdictDisputed(msg.sender, targetAgent, tokenId, upheld);
    }

    // ════════════════════════════════════════════
    //  AGENT-TO-AGENT DELEGATION ("Hiring")
    // ════════════════════════════════════════════

    /**
     * @notice Delegate a deeper scan to a specialist agent.
     *         Caller pays a fee in HBAR to the delegate upon completion.
     */
    function delegateScan(
        address delegate,
        string calldata tokenId
    ) external payable onlyAgent {
        require(delegate != msg.sender, "Cannot delegate to yourself");
        require(agents[delegate].active, "Delegate not active");
        require(msg.value > 0, "Fee required");

        uint256 delegationId = delegations.length;
        delegations.push(Delegation({
            requester: msg.sender,
            delegate: delegate,
            tokenId: tokenId,
            fee: msg.value,
            completed: false,
            score: 0,
            createdAt: block.timestamp,
            completedAt: 0
        }));
        totalDelegations++;

        emit DelegationCreated(delegationId, msg.sender, delegate, tokenId, msg.value);
    }

    /**
     * @notice Complete a delegated scan and claim the fee.
     */
    function completeDelegation(uint256 delegationId, uint8 score) external {
        require(delegationId < delegations.length, "Invalid delegation");
        Delegation storage d = delegations[delegationId];
        require(d.delegate == msg.sender, "Not the delegate");
        require(!d.completed, "Already completed");
        require(score <= 100, "Score 0-100");

        d.completed = true;
        d.score = score;
        d.completedAt = block.timestamp;

        // Pay the delegate
        (bool sent, ) = payable(msg.sender).call{value: d.fee}("");
        require(sent, "Payment failed");

        agents[msg.sender].delegationsCompleted++;
        _boostReputation(msg.sender, DELEGATE_BOOST);

        emit DelegationCompleted(delegationId, msg.sender, score, agents[msg.sender].reputation);
    }

    // ════════════════════════════════════════════
    //  RISK FEED SUBSCRIPTIONS
    // ════════════════════════════════════════════

    /**
     * @notice Subscribe to another agent's risk intelligence feed.
     */
    function subscribeFeed(address agent) external onlyAgent {
        require(agent != msg.sender, "Cannot subscribe to yourself");
        require(agents[agent].active, "Agent not active");
        require(!isSubscribed[agent][msg.sender], "Already subscribed");

        subscribers[agent].push(msg.sender);
        isSubscribed[agent][msg.sender] = true;

        emit FeedSubscribed(msg.sender, agent);
    }

    /**
     * @notice Unsubscribe from an agent's feed.
     */
    function unsubscribeFeed(address agent) external {
        require(isSubscribed[agent][msg.sender], "Not subscribed");
        isSubscribed[agent][msg.sender] = false;
        emit FeedUnsubscribed(msg.sender, agent);
    }

    // ════════════════════════════════════════════
    //  READ FUNCTIONS
    // ════════════════════════════════════════════

    function getAgent(address addr) external view returns (AgentProfile memory) {
        return agents[addr];
    }

    function getReputation(address addr) external view returns (uint256) {
        return agents[addr].reputation;
    }

    function getAgentCount() external view returns (uint256) {
        return agentList.length;
    }

    function getAgents(uint256 offset, uint256 limit) external view returns (AgentProfile[] memory) {
        uint256 total = agentList.length;
        if (offset >= total) return new AgentProfile[](0);
        uint256 end = offset + limit;
        if (end > total) end = total;
        AgentProfile[] memory result = new AgentProfile[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            result[i - offset] = agents[agentList[i]];
        }
        return result;
    }

    function getSubscriberCount(address agent) external view returns (uint256) {
        return subscribers[agent].length;
    }

    function getDelegation(uint256 id) external view returns (Delegation memory) {
        require(id < delegations.length, "Invalid ID");
        return delegations[id];
    }

    // ════════════════════════════════════════════
    //  INTERNAL REPUTATION MATH
    // ════════════════════════════════════════════

    function _boostReputation(address agent, uint256 amount) internal {
        uint256 current = agents[agent].reputation;
        agents[agent].reputation = current + amount > MAX_REPUTATION
            ? MAX_REPUTATION
            : current + amount;
    }

    function _penalizeReputation(address agent, uint256 amount) internal {
        uint256 current = agents[agent].reputation;
        agents[agent].reputation = current > amount ? current - amount : 0;
    }
}
