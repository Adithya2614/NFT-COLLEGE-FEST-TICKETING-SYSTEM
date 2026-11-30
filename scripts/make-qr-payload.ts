import { createPublicClient, defineChain, http, type Abi } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { randomBytes } from "node:crypto";
import ticketJson from "../web/abi/TicketNFT.json" with { type: "json" };
import deployment from "../web/src/contracts/deployments/anvil.json" with { type: "json" };
import { encodeTicketPayload } from "../web/lib/ticket-payload";

const rpc = process.env.RPC_URL ?? "http://127.0.0.1:8545";
const chain = defineChain({ id: 31337, name: "Anvil Local", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [rpc] } } });
const client = createPublicClient({ chain, transport: http(rpc) });
const ticketAbi = ticketJson as Abi;
const ticket = deployment.ticketNFT;
const mnemonic = "test test test test test test test test test test test junk";
const ticketTypes = { Ticket: [
  { name: "eventId", type: "uint256" },
  { name: "tokenId", type: "uint256" },
  { name: "expiry", type: "uint64" },
  { name: "nonce", type: "bytes32" },
] } as const;

async function main() {
  if (await client.getChainId() !== 31337 || deployment.chainId !== 31337) throw new Error("Refusing to sign: this utility only runs against chain 31337.");
  const [tokenArg, indexArg] = process.argv.slice(2);
  if (!tokenArg || !/^\d+$/.test(tokenArg) || !indexArg || !/^\d+$/.test(indexArg)) throw new Error("Usage: npm run make:qr -- <tokenId> <attendeeIndex: 2|3|4>");
  const tokenId = BigInt(tokenArg);
  const index = Number(indexArg);
  if (![2, 3, 4].includes(index)) throw new Error("Attendee test-key index must be 2, 3, or 4.");
  const account = mnemonicToAccount(mnemonic, { addressIndex: index });
  const [status, eventId, owner, latest] = await Promise.all([
    client.readContract({ address: ticket, abi: ticketAbi, functionName: "ticketStatus", args: [tokenId] }) as Promise<[`0x${string}`, bigint, boolean]>,
    client.readContract({ address: ticket, abi: ticketAbi, functionName: "ticketEventId", args: [tokenId] }) as Promise<bigint>,
    client.readContract({ address: ticket, abi: ticketAbi, functionName: "ownerOf", args: [tokenId] }) as Promise<`0x${string}`>,
    client.getBlock({ blockTag: "latest" }),
  ]);
  const [currentOwner, , redeemed] = status;
  if (redeemed) throw new Error(`Token ${tokenId} is already redeemed.`);
  if (owner.toLowerCase() !== account.address.toLowerCase() || currentOwner.toLowerCase() !== account.address.toLowerCase()) throw new Error(`Token ${tokenId} is not owned by attendee key index ${index} (${account.address}).`);
  const expiry = BigInt(Math.max(Math.floor(Date.now() / 1000), Number(latest.timestamp)) + 120);
  const nonce = `0x${randomBytes(32).toString("hex")}` as `0x${string}`;
  const message = { eventId, tokenId, expiry, nonce };
  const signature = await account.signTypedData({
    domain: { name: "Afterglow Fest Ticket", version: "1", chainId: 31337, verifyingContract: ticket },
    types: ticketTypes,
    primaryType: "Ticket",
    message,
  });
  console.log(encodeTicketPayload({ ...message, signature }));
}

void main().catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
