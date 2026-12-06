import { createPublicClient, defineChain, http, type Abi, type Address } from "viem";
import ticketJson from "../web/abi/TicketNFT.json" with { type: "json" };
import marketJson from "../web/abi/ResaleMarketplace.json" with { type: "json" };
import deployment from "../web/src/contracts/deployments/anvil.json" with { type: "json" };
import { aggregateDashboard, getChunkedLogs, type DashboardEvent, type Purchase, type Redemption, type Resale } from "../web/lib/dashboard-data";

const rpc = process.env.RPC_URL ?? "http://127.0.0.1:8545";
const chain = defineChain({ id: 31337, name: "Anvil Local", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [rpc] } } });
const client = createPublicClient({ chain, transport: http(rpc) });
const ticketAbi = ticketJson as Abi; const marketAbi = marketJson as Abi;
const ticket = deployment.ticketNFT as Address; const market = deployment.resaleMarketplace as Address;
const purchaseEvent = { type: "event", name: "TicketPurchased", inputs: [{ indexed: true, name: "eventId", type: "uint256" }, { indexed: true, name: "tokenId", type: "uint256" }, { indexed: true, name: "buyer", type: "address" }, { indexed: false, name: "price", type: "uint256" }] } as const;
const resaleEvent = { type: "event", name: "Sold", inputs: [{ indexed: true, name: "tokenId", type: "uint256" }, { indexed: true, name: "seller", type: "address" }, { indexed: true, name: "buyer", type: "address" }, { indexed: false, name: "price", type: "uint256" }, { indexed: false, name: "commission", type: "uint256" }] } as const;
const redemptionEvent = { type: "event", name: "TicketRedeemed", inputs: [{ indexed: true, name: "eventId", type: "uint256" }, { indexed: true, name: "tokenId", type: "uint256" }, { indexed: true, name: "operator", type: "address" }, { indexed: false, name: "timestamp", type: "uint256" }] } as const;
async function main() {
  if (await client.getChainId() !== 31337) throw new Error("Dashboard data e2e is Anvil-only.");
  const next = await client.readContract({ address: ticket, abi: ticketAbi, functionName: "nextEventId" }) as bigint;
  const head = await client.getBlockNumber(); const fromBlock = BigInt(deployment.deployBlockNumber);
  async function logs<T extends typeof purchaseEvent | typeof resaleEvent | typeof redemptionEvent>(address: Address, event: T) { return getChunkedLogs({ fromBlock, toBlock: head, initialChunkSize: 1_000n, getLogs: (fromBlock, toBlock) => client.getLogs({ address, event, fromBlock, toBlock }) }); }
  const [buys, sales, redeemed] = await Promise.all([logs(ticket, purchaseEvent), logs(market, resaleEvent), logs(ticket, redemptionEvent)]);
  const events: DashboardEvent[] = await Promise.all(Array.from({ length: Number(next - 1n) }, (_, i) => BigInt(i + 1)).map(async (id) => { const e = await client.readContract({ address: ticket, abi: ticketAbi, functionName: "getEvent", args: [id] }) as unknown as { name: string; price: bigint; maxSupply: bigint; salesDeadline: bigint; resaleCapBps: number; commissionBps: number; organiser: Address; sold: bigint; redeemedCount: bigint }; return { id, name: e.name, price: e.price, supply: e.maxSupply, sold: e.sold, redeemed: e.redeemedCount, deadline: e.salesDeadline, resaleCapBps: e.resaleCapBps, commissionBps: e.commissionBps, organiser: e.organiser }; }));
  const purchases: Purchase[] = await Promise.all(buys.map(async (l) => ({ eventId: l.args.eventId!, tokenId: l.args.tokenId!, price: l.args.price!, timestamp: (await client.getBlock({ blockNumber: l.blockNumber! })).timestamp, blockNumber: l.blockNumber! })));
  const resales: Resale[] = sales.map((l) => ({ tokenId: l.args.tokenId!, seller: l.args.seller!, buyer: l.args.buyer!, price: l.args.price!, commission: l.args.commission!, timestamp: 0n, blockNumber: l.blockNumber! }));
  const redemptions: Redemption[] = redeemed.map((l) => ({ eventId: l.args.eventId!, tokenId: l.args.tokenId!, operator: l.args.operator!, timestamp: l.args.timestamp!, blockNumber: l.blockNumber!, transactionHash: l.transactionHash! }));
  const calculated = aggregateDashboard(events, purchases, resales, redemptions);
  const direct = await Promise.all(events.map((e) => client.readContract({ address: ticket, abi: ticketAbi, functionName: "eventStats", args: [e.id] }) as Promise<[bigint, bigint]>));
  const directSold = direct.reduce((sum, item) => sum + item[0], 0n); const directRedeemed = direct.reduce((sum, item) => sum + item[1], 0n);
  const directRevenue = buys.reduce((sum, log) => sum + log.args.price!, 0n); const directResale = sales.reduce((sum, log) => sum + log.args.price!, 0n); const directCommission = sales.reduce((sum, log) => sum + log.args.commission!, 0n);
  for (const [label, left, right] of [["sold", calculated.sold, directSold], ["primary revenue", calculated.primaryRevenue, directRevenue], ["resale volume", calculated.resaleVolume, directResale], ["commission", calculated.commissionEarned, directCommission], ["checked in", BigInt(calculated.checkedIn), directRedeemed]] as const) { if (left !== right) throw new Error(`${label} mismatch: computed ${left}, direct ${right}`); console.log(`PASS dashboard ${label}: ${left}`); }
}
void main().catch((error) => { console.error(error); process.exitCode = 1; });
