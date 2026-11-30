import { createPublicClient, createWalletClient, defineChain, http, type Abi } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import ticketJson from "../web/abi/TicketNFT.json" with { type: "json" };
import marketJson from "../web/abi/ResaleMarketplace.json" with { type: "json" };
import deployment from "../web/src/contracts/deployments/anvil.json" with { type: "json" };

const rpc = process.env.RPC_URL ?? "http://127.0.0.1:8545";
const chain = defineChain({ id: 31337, name: "Anvil Local", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [rpc] } } });
const publicClient = createPublicClient({ chain, transport: http(rpc) });
const ticketAbi = ticketJson as Abi;
const marketplaceAbi = marketJson as Abi;
const ticket = deployment.ticketNFT;
const market = deployment.resaleMarketplace;
const mnemonic = "test test test test test test test test test test test junk";
const sellerAccount = mnemonicToAccount(mnemonic, { addressIndex: 2 });
const buyerAccount = mnemonicToAccount(mnemonic, { addressIndex: 3 });
const organiserAccount = mnemonicToAccount(mnemonic, { addressIndex: 0 });
const seller = createWalletClient({ account: sellerAccount, chain, transport: http(rpc) });
const buyer = createWalletClient({ account: buyerAccount, chain, transport: http(rpc) });
const say = (label: string, ok: boolean, detail = "") => console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);

async function main() {
  const chainId = await publicClient.getChainId();
  if (chainId !== 31337) throw new Error(`Refusing to run on chain ${chainId}; local Anvil chain 31337 is required.`);
  if (deployment.chainId !== 31337) throw new Error("Anvil deployment file is not configured for chain 31337.");
  console.log(`Local marketplace e2e on chain ${chainId} (${rpc})`);
  try {
    const nextEventId = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "nextEventId" }) as bigint;
    const eventId = nextEventId - 1n;
    const event = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "getEvent", args: [eventId] }) as unknown as { price: bigint; resaleCapBps: number; commissionBps: number };
    const tokenId = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "nextTokenId" }) as bigint;
    const balanceBefore = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "balanceOf", args: [sellerAccount.address] }) as bigint;
    const buyHash = await seller.writeContract({ address: ticket, abi: ticketAbi, functionName: "buyTicket", args: [eventId], value: event.price });
    const buyReceipt = await publicClient.waitForTransactionReceipt({ hash: buyHash });
    if (buyReceipt.status !== "success") throw new Error("Initial ticket purchase reverted.");
    const ownerAfterBuy = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "ownerOf", args: [tokenId] });
    if (ownerAfterBuy.toLowerCase() !== sellerAccount.address.toLowerCase() || balanceBefore + 1n !== await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "balanceOf", args: [sellerAccount.address] })) throw new Error("Ticket purchase did not mint to the seller.");
    say("buy ticket", true, `token #${tokenId}`);

    const cap = event.price * BigInt(event.resaleCapBps) / 10_000n;
    const approveHash = await seller.writeContract({ address: ticket, abi: ticketAbi, functionName: "approve", args: [market, tokenId] });
    await publicClient.waitForTransactionReceipt({ hash: approveHash });
    let rejected = false;
    try {
      await publicClient.simulateContract({ account: sellerAccount, address: market, abi: marketplaceAbi, functionName: "list", args: [tokenId, cap + 1n] });
    } catch { rejected = true; }
    if (!rejected) throw new Error("Listing above the cap unexpectedly succeeded in simulation.");
    say("above-cap listing reverts", true, "PriceAboveCap simulation reverted");
    const listHash = await seller.writeContract({ address: market, abi: marketplaceAbi, functionName: "list", args: [tokenId, cap] });
    await publicClient.waitForTransactionReceipt({ hash: listHash });
    const listing = await publicClient.readContract({ address: market, abi: marketplaceAbi, functionName: "listings", args: [tokenId] }) as [string, bigint, boolean];
    if (!listing[2] || listing[1] !== cap) throw new Error("Ticket was not listed at the cap.");
    say("approve and list at cap", true, `${cap} wei`);

    const sellerBefore = await publicClient.readContract({ address: market, abi: marketplaceAbi, functionName: "pendingWithdrawal", args: [sellerAccount.address] }) as bigint;
    const organiserBefore = await publicClient.readContract({ address: market, abi: marketplaceAbi, functionName: "pendingWithdrawal", args: [organiserAccount.address] }) as bigint;
    const buyResaleHash = await buyer.writeContract({ address: market, abi: marketplaceAbi, functionName: "buy", args: [tokenId], value: cap });
    await publicClient.waitForTransactionReceipt({ hash: buyResaleHash });
    const commission = cap * BigInt(event.commissionBps) / 10_000n;
    const sellerAfter = await publicClient.readContract({ address: market, abi: marketplaceAbi, functionName: "pendingWithdrawal", args: [sellerAccount.address] }) as bigint;
    const organiserAfter = await publicClient.readContract({ address: market, abi: marketplaceAbi, functionName: "pendingWithdrawal", args: [organiserAccount.address] }) as bigint;
    const sellerShare = cap - commission;
    if (sellerAfter - sellerBefore !== sellerShare || organiserAfter - organiserBefore !== commission) throw new Error(`Wrong split: seller delta ${sellerAfter - sellerBefore}, organiser delta ${organiserAfter - organiserBefore}.`);
    const newOwner = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "ownerOf", args: [tokenId] });
    if (newOwner.toLowerCase() !== buyerAccount.address.toLowerCase()) throw new Error("Resale did not transfer the ticket to the buyer.");
    say("second account buys; commission and seller share match", true, `seller ${sellerShare} wei, organiser ${commission} wei`);

    const withdrawHash = await seller.writeContract({ address: market, abi: marketplaceAbi, functionName: "withdraw" });
    await publicClient.waitForTransactionReceipt({ hash: withdrawHash });
    const sellerPending = await publicClient.readContract({ address: market, abi: marketplaceAbi, functionName: "pendingWithdrawal", args: [sellerAccount.address] }) as bigint;
    if (sellerPending !== 0n) throw new Error(`Seller pending balance remains ${sellerPending} wei after withdraw.`);
    say("seller withdraws proceeds", true, "pending balance is zero");
    console.log("All Phase 7 local e2e steps passed.");
  } catch (error) {
    say("marketplace e2e", false, error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

void main();
