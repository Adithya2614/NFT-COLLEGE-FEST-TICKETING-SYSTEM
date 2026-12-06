import { createPublicClient, createWalletClient, defineChain, http, type Abi } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { randomBytes } from "node:crypto";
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
const gateAccount = mnemonicToAccount(mnemonic, { addressIndex: 1 });
const seller = createWalletClient({ account: sellerAccount, chain, transport: http(rpc) });
const buyer = createWalletClient({ account: buyerAccount, chain, transport: http(rpc) });
const gate = createWalletClient({ account: gateAccount, chain, transport: http(rpc) });
const say = (label: string, ok: boolean, detail = "") => console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
const ticketTypes = { Ticket: [
  { name: "eventId", type: "uint256" },
  { name: "tokenId", type: "uint256" },
  { name: "expiry", type: "uint64" },
  { name: "nonce", type: "bytes32" },
] } as const;

async function signTicket(account: typeof buyerAccount, eventId: bigint, tokenId: bigint, expiry: bigint) {
  const nonce = `0x${randomBytes(32).toString("hex")}` as `0x${string}`;
  const message = { eventId, tokenId, expiry, nonce };
  const signature = await account.signTypedData({
    domain: { name: "Afterglow Fest Ticket", version: "1", chainId: 31337, verifyingContract: ticket },
    types: ticketTypes,
    primaryType: "Ticket",
    message,
  });
  return { message, signature };
}

async function expectRevert(label: string, action: () => Promise<unknown>) {
  let reverted = false;
  try { await action(); } catch { reverted = true; }
  if (!reverted) throw new Error(`${label} unexpectedly succeeded.`);
  say(label, true, "reverted as expected");
}

async function main() {
  const chainId = await publicClient.getChainId();
  if (chainId !== 31337) throw new Error(`Refusing to run on chain ${chainId}; local Anvil chain 31337 is required.`);
  if (deployment.chainId !== 31337) throw new Error("Anvil deployment file is not configured for chain 31337.");
  console.log(`Local marketplace e2e on chain ${chainId} (${rpc})`);
  try {
    const nextEventId = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "nextEventId" }) as bigint;
    const eventId = nextEventId > 1n ? nextEventId - 1n : 1n;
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

    const eventIdForMint = eventId;
    const eventTokenId = tokenId;
    const latest = await publicClient.getBlock({ blockTag: "latest" });
    const validExpiry = latest.timestamp + 120n;
    const validTicket = await signTicket(buyerAccount, eventIdForMint, eventTokenId, validExpiry);
    const validStatus = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "verifyTicket", args: [validTicket.message, validTicket.signature] }) as number;
    if (Number(validStatus) !== 0) throw new Error(`Expected VALID status 0, received ${validStatus}.`);
    say("sign typed data; verifyTicket returns VALID", true, `token #${eventTokenId}`);

    const redeemHash = await gate.writeContract({ address: ticket, abi: ticketAbi, functionName: "redeem", args: [validTicket.message, validTicket.signature] });
    await publicClient.waitForTransactionReceipt({ hash: redeemHash });
    const redeemed = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "isRedeemed", args: [eventTokenId] }) as boolean;
    if (!redeemed) throw new Error("Valid ticket redemption did not set the redeemed flag.");
    say("gate operator redeems valid ticket", true, "redeemed flag is true");
    await expectRevert("second redemption is rejected", () => publicClient.simulateContract({ account: gateAccount, address: ticket, abi: ticketAbi, functionName: "redeem", args: [validTicket.message, validTicket.signature] }));

    const nextTicketId = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "nextTokenId" }) as bigint;
    const newBuyHash = await buyer.writeContract({ address: ticket, abi: ticketAbi, functionName: "buyTicket", args: [eventIdForMint], value: event.price });
    await publicClient.waitForTransactionReceipt({ hash: newBuyHash });
    const newEventId = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "ticketEventId", args: [nextTicketId] }) as bigint;
    if (newEventId !== eventIdForMint) throw new Error("Fresh ticket event id did not match the chosen event.");
    const currentBlock = await publicClient.getBlock({ blockTag: "latest" });
    const expiryTicket = await signTicket(buyerAccount, newEventId, nextTicketId, currentBlock.timestamp + 120n);
    await publicClient.request({ method: "evm_increaseTime", params: [121] } as never);
    await publicClient.request({ method: "evm_mine", params: [] } as never);
    await expectRevert("expired ticket redemption is rejected", () => publicClient.simulateContract({ account: gateAccount, address: ticket, abi: ticketAbi, functionName: "redeem", args: [expiryTicket.message, expiryTicket.signature] }));

    const afterTimeTravel = await publicClient.getBlock({ blockTag: "latest" });
    const nonOwnerTicket = await signTicket(sellerAccount, newEventId, nextTicketId, afterTimeTravel.timestamp + 120n);
    const nonOwnerStatus = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "verifyTicket", args: [nonOwnerTicket.message, nonOwnerTicket.signature] }) as number;
    const currentOwner = await publicClient.readContract({ address: ticket, abi: ticketAbi, functionName: "ownerOf", args: [nextTicketId] }) as string;
    if (currentOwner.toLowerCase() === sellerAccount.address.toLowerCase() || Number(nonOwnerStatus) === 0) throw new Error(`Non-owner test is invalid: current owner ${currentOwner}, status ${nonOwnerStatus}.`);
    say("signature from a different account is rejected", true, `verifyTicket status ${nonOwnerStatus}`);
    await expectRevert("non-owner signature redemption is rejected", () => publicClient.simulateContract({ account: gateAccount, address: ticket, abi: ticketAbi, functionName: "redeem", args: [nonOwnerTicket.message, nonOwnerTicket.signature] }));
    console.log("All Phase 7 and Phase 8 local e2e steps passed.");
  } catch (error) {
    say("marketplace e2e", false, error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

void main();
