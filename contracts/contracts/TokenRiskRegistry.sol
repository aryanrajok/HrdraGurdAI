// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title TokenRiskRegistry
 * @notice On-chain registry for HederGuard AI token risk verdicts.
 *         Each verdict stores a safety score (0–100), risk level, and summary
 *         for a Hedera token. Only the authorised agent can submit verdicts.
 * @dev    Deployed on Hedera Testnet (Chain ID 296) via Hashio JSON-RPC relay.
 */
contract TokenRiskRegistry {

    // ────────────────────────────────────────────
    //  Data Structures
    // ────────────────────────────────────────────

    enum RiskLevel { CRITICAL, HIGH, MEDIUM, LOW, SAFE }

    struct Verdict {
        string  tokenId;       // Hedera token ID, e.g. "0.0.731861"
        uint8   score;         // 0–100 safety score
        RiskLevel riskLevel;
        string  summary;       // AI-generated summary
        uint256 timestamp;     // block.timestamp when recorded
        uint64  hcsSequence;   // HCS attestation sequence number (0 if none)
    }

    // ────────────────────────────────────────────
    //  State
    // ────────────────────────────────────────────

    address public agent;                                      // authorised submitter
    mapping(string => Verdict) public latestVerdict;           // tokenId → latest verdict
    string[] public analyzedTokens;                            // list of all tokens ever analyzed
    mapping(string => bool) private _tokenIndexed;             // dedup helper
    uint256 public totalVerdicts;                              // total submissions

    // ────────────────────────────────────────────
    //  Events
    // ────────────────────────────────────────────

    event VerdictSubmitted(
        string  indexed tokenIdHash,
        string  tokenId,
        uint8   score,
        RiskLevel riskLevel,
        string  summary,
        uint256 timestamp,
        uint64  hcsSequence
    );

    event AgentTransferred(address indexed previousAgent, address indexed newAgent);

    // ────────────────────────────────────────────
    //  Modifiers
    // ────────────────────────────────────────────

    modifier onlyAgent() {
        require(msg.sender == agent, "TokenRiskRegistry: caller is not the agent");
        _;
    }

    // ────────────────────────────────────────────
    //  Constructor
    // ────────────────────────────────────────────

    constructor() {
        agent = msg.sender;
    }

    // ────────────────────────────────────────────
    //  Write Functions
    // ────────────────────────────────────────────

    /**
     * @notice Submit a new risk verdict for a token.
     * @param tokenId     Hedera token ID string (e.g. "0.0.731861")
     * @param score       Safety score 0–100 (100 = safest)
     * @param riskLevel   Enum: 0=CRITICAL, 1=HIGH, 2=MEDIUM, 3=LOW, 4=SAFE
     * @param summary     Short AI-generated risk summary
     * @param hcsSequence HCS attestation sequence number (0 if not yet logged)
     */
    function submitVerdict(
        string calldata tokenId,
        uint8 score,
        RiskLevel riskLevel,
        string calldata summary,
        uint64 hcsSequence
    ) external onlyAgent {
        require(score <= 100, "Score must be 0-100");
        require(bytes(tokenId).length > 0, "Token ID required");

        Verdict memory v = Verdict({
            tokenId: tokenId,
            score: score,
            riskLevel: riskLevel,
            summary: summary,
            timestamp: block.timestamp,
            hcsSequence: hcsSequence
        });

        latestVerdict[tokenId] = v;
        totalVerdicts++;

        // Track unique tokens
        if (!_tokenIndexed[tokenId]) {
            analyzedTokens.push(tokenId);
            _tokenIndexed[tokenId] = true;
        }

        emit VerdictSubmitted(
            tokenId,
            tokenId,
            score,
            riskLevel,
            summary,
            block.timestamp,
            hcsSequence
        );
    }

    /**
     * @notice Transfer agent role to a new address.
     */
    function transferAgent(address newAgent) external onlyAgent {
        require(newAgent != address(0), "Invalid agent address");
        emit AgentTransferred(agent, newAgent);
        agent = newAgent;
    }

    // ────────────────────────────────────────────
    //  Read Functions
    // ────────────────────────────────────────────

    /**
     * @notice Get the latest verdict for a token.
     */
    function getVerdict(string calldata tokenId)
        external
        view
        returns (
            uint8   score,
            RiskLevel riskLevel,
            string memory summary,
            uint256 timestamp,
            uint64  hcsSequence
        )
    {
        Verdict storage v = latestVerdict[tokenId];
        require(v.timestamp > 0, "No verdict for this token");
        return (v.score, v.riskLevel, v.summary, v.timestamp, v.hcsSequence);
    }

    /**
     * @notice Get the safety score only (gas-efficient).
     */
    function getScore(string calldata tokenId) external view returns (uint8) {
        Verdict storage v = latestVerdict[tokenId];
        require(v.timestamp > 0, "No verdict for this token");
        return v.score;
    }

    /**
     * @notice Check if a token has been analyzed.
     */
    function isAnalyzed(string calldata tokenId) external view returns (bool) {
        return latestVerdict[tokenId].timestamp > 0;
    }

    /**
     * @notice Get the count of unique tokens analyzed.
     */
    function getAnalyzedTokenCount() external view returns (uint256) {
        return analyzedTokens.length;
    }

    /**
     * @notice Get a page of analyzed token IDs.
     */
    function getAnalyzedTokens(uint256 offset, uint256 limit)
        external
        view
        returns (string[] memory)
    {
        uint256 total = analyzedTokens.length;
        if (offset >= total) {
            return new string[](0);
        }
        uint256 end = offset + limit;
        if (end > total) end = total;
        string[] memory result = new string[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            result[i - offset] = analyzedTokens[i];
        }
        return result;
    }
}
