/**
 * HederGuard AI – Create GUARD HTS Token
 *
 * Creates a fungible token on Hedera Testnet for:
 *   • Scan fee payments (micro-GUARD per analysis)
 *   • Reputation staking (agents stake GUARD to register)
 *   • Community rewards (risk reporters earn GUARD)
 *
 * Usage: npx tsx src/scripts/create-guard-token.ts
 */

import 'dotenv/config';
import {
    Client,
    TokenCreateTransaction,
    TokenType,
    TokenSupplyType,
    PrivateKey,
    AccountId,
    Hbar,
} from '@hashgraph/sdk';
import * as fs from 'fs';
import * as path from 'path';

async function main() {
    // ── Load credentials ─────────────────────────
    const accountId = process.env.HEDERA_ACCOUNT_ID;
    const privateKeyStr = process.env.HEDERA_PRIVATE_KEY;

    if (!accountId || !privateKeyStr) {
        console.error('❌ Set HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY in .env');
        process.exit(1);
    }

    const client = Client.forTestnet();
    const operatorKey = PrivateKey.fromStringDer(privateKeyStr);
    client.setOperator(AccountId.fromString(accountId), operatorKey);

    console.log('\n🪙  Creating GUARD Token on Hedera Testnet...');
    console.log(`   Operator: ${accountId}\n`);

    // ── Create token ─────────────────────────────
    const tokenTx = new TokenCreateTransaction()
        .setTokenName('HederGuard AI Token')
        .setTokenSymbol('GUARD')
        .setTokenType(TokenType.FungibleCommon)
        .setSupplyType(TokenSupplyType.Finite)
        .setMaxSupply(100_000_000)              // 100M max supply
        .setInitialSupply(10_000_000)           // 10M initial supply
        .setDecimals(2)                         // 2 decimal places (100 = 1.00 GUARD)
        .setTreasuryAccountId(AccountId.fromString(accountId))
        .setAdminKey(operatorKey.publicKey)
        .setSupplyKey(operatorKey.publicKey)
        .setFreezeDefault(false)
        .setTokenMemo('HederGuard AI – Risk analysis token for multi-agent network');

    const tokenResponse = await tokenTx.execute(client);
    const tokenReceipt = await tokenResponse.getReceipt(client);
    const tokenId = tokenReceipt.tokenId!;

    console.log('  ✅ GUARD Token created!');
    console.log(`  Token ID:       ${tokenId.toString()}`);
    console.log(`  Symbol:         GUARD`);
    console.log(`  Decimals:       2`);
    console.log(`  Max Supply:     100,000,000.00 GUARD`);
    console.log(`  Initial Supply: 10,000,000.00 GUARD`);
    console.log(`  Treasury:       ${accountId}`);
    console.log(`\n  🔍 HashScan: https://hashscan.io/testnet/token/${tokenId.toString()}`);

    // ── Save to .env ─────────────────────────────
    const envPath = path.resolve(__dirname, '../../.env');
    if (fs.existsSync(envPath)) {
        let envContent = fs.readFileSync(envPath, 'utf8');
        if (envContent.includes('GUARD_TOKEN_ID=')) {
            envContent = envContent.replace(/GUARD_TOKEN_ID=.*/, `GUARD_TOKEN_ID=${tokenId.toString()}`);
        } else {
            envContent += `\n# --- GUARD Token (HTS) ---\nGUARD_TOKEN_ID=${tokenId.toString()}\n`;
        }
        fs.writeFileSync(envPath, envContent);
        console.log('\n  📝 Added GUARD_TOKEN_ID to backend/.env');
    }

    // ── Tokenomics Summary ───────────────────────
    console.log('\n  📊 GUARD Tokenomics:');
    console.log('  ┌─────────────────────────────────────────┐');
    console.log('  │  Allocation        | Amount    | %      │');
    console.log('  ├─────────────────────────────────────────┤');
    console.log('  │  Agent Rewards     | 4,000,000 | 40%    │');
    console.log('  │  Scan Fee Pool     | 2,000,000 | 20%    │');
    console.log('  │  Community Reports | 2,000,000 | 20%    │');
    console.log('  │  Staking Reserve   | 1,000,000 | 10%    │');
    console.log('  │  Development       | 1,000,000 | 10%    │');
    console.log('  └─────────────────────────────────────────┘');

    console.log('\n  ✨ Token ready for multi-agent network!\n');
    client.close();
}

main().catch(console.error);
