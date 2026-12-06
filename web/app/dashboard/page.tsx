"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { formatEther, isAddress, parseEther, type Address } from "viem";
import { useAccount, useChainId, usePublicClient } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card } from "@/components/ui";
import { ConnectButton } from "@/components/connect-button";
import { useTx } from "@/hooks/useTx";
import { activeChainId } from "@/lib/wagmi";
import { deployment, isContractsDeployed, marketplaceAbi, marketplaceAddress, ticketAbi, ticketAddress } from "@/lib/contracts";
import { aggregateDashboard, getChunkedLogs, type DashboardEvent, type Purchase, type Redemption, type Resale } from "@/lib/dashboard-data";

const roleAbi = [
  { type: "function", name: "ORGANISER_ROLE", stateMutability: "view", inputs: [], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "GATE_OPERATOR_ROLE", stateMutability: "view", inputs: [], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "hasRole", stateMutability: "view", inputs: [{ name: "role", type: "bytes32" }, { name: "account", type: "address" }], outputs: [{ type: "bool" }] },
] as const;
const eventDefinitions = {
  purchase: { type: "event", name: "TicketPurchased", inputs: [{ indexed: true, name: "eventId", type: "uint256" }, { indexed: true, name: "tokenId", type: "uint256" }, { indexed: true, name: "buyer", type: "address" }, { indexed: false, name: "price", type: "uint256" }] },
  resale: { type: "event", name: "Sold", inputs: [{ indexed: true, name: "tokenId", type: "uint256" }, { indexed: true, name: "seller", type: "address" }, { indexed: true, name: "buyer", type: "address" }, { indexed: false, name: "price", type: "uint256" }, { indexed: false, name: "commission", type: "uint256" }] },
  redemption: { type: "event", name: "TicketRedeemed", inputs: [{ indexed: true, name: "eventId", type: "uint256" }, { indexed: true, name: "tokenId", type: "uint256" }, { indexed: true, name: "operator", type: "address" }, { indexed: false, name: "timestamp", type: "uint256" }] },
  listed: { type: "event", name: "Listed", inputs: [{ indexed: true, name: "tokenId", type: "uint256" }, { indexed: true, name: "seller", type: "address" }, { indexed: false, name: "price", type: "uint256" }] },
  cancelled: { type: "event", name: "ListingCancelled", inputs: [{ indexed: true, name: "tokenId", type: "uint256" }, { indexed: true, name: "seller", type: "address" }] },
  granted: { type: "event", name: "OperatorGranted", inputs: [{ indexed: true, name: "operator", type: "address" }, { indexed: true, name: "organiser", type: "address" }] },
  revoked: { type: "event", name: "OperatorRevoked", inputs: [{ indexed: true, name: "operator", type: "address" }, { indexed: true, name: "organiser", type: "address" }] },
} as const;
function eth(value: bigint) { return `${Number(formatEther(value)).toFixed(4)} ETH`; }

export default function DashboardPage() {
  const { address, isConnected } = useAccount(); const chainId = useChainId();
  const client = usePublicClient({ chainId: activeChainId }); const queryClient = useQueryClient();
  const [selectedEvent, setSelectedEvent] = useState("all"); const [operatorInput, setOperatorInput] = useState(""); const [lookupId, setLookupId] = useState(""); const [feedback, setFeedback] = useState("");
  const [eventForm, setEventForm] = useState({ name: "", price: "0.02", supply: "100", deadline: "", cap: "150", commission: "10", organiser: "" });
  const eventTx = useTx(); const roleTx = useTx(); const withdrawTicketTx = useTx(); const withdrawMarketTx = useTx();
  const roleQuery = useQuery({ queryKey: ["dashboard-role", chainId, address, ticketAddress], enabled: Boolean(client && address && isContractsDeployed && chainId === activeChainId), queryFn: async () => { const role = await client!.readContract({ address: ticketAddress!, abi: roleAbi, functionName: "ORGANISER_ROLE" }); return client!.readContract({ address: ticketAddress!, abi: roleAbi, functionName: "hasRole", args: [role, address!] }); } });
  const dataQuery = useQuery({ queryKey: ["dashboard-data", chainId, ticketAddress, marketplaceAddress], enabled: Boolean(client && address && roleQuery.data && isContractsDeployed && chainId === activeChainId), refetchInterval: 10_000, queryFn: async () => {
    const [nextEventId, head, ticketPending, marketPending] = await Promise.all([
      client!.readContract({ address: ticketAddress!, abi: ticketAbi, functionName: "nextEventId" }) as Promise<bigint>, client!.getBlockNumber(),
      client!.readContract({ address: ticketAddress!, abi: ticketAbi, functionName: "pendingWithdrawal", args: [address!] }) as Promise<bigint>,
      client!.readContract({ address: marketplaceAddress!, abi: marketplaceAbi, functionName: "pendingWithdrawal", args: [address!] }) as Promise<bigint>,
    ]);
    const ids = Array.from({ length: Number(nextEventId > BigInt("1") ? nextEventId - BigInt("1") : BigInt("0")) }, (_, i) => BigInt(i + 1));
    const events: DashboardEvent[] = await Promise.all(ids.map(async (id) => { const raw = await client!.readContract({ address: ticketAddress!, abi: ticketAbi, functionName: "getEvent", args: [id] }) as unknown as { name: string; price: bigint; maxSupply: bigint; salesDeadline: bigint; resaleCapBps: number; commissionBps: number; organiser: Address; sold: bigint; redeemedCount: bigint }; return { id, name: raw.name, price: raw.price, supply: raw.maxSupply, sold: raw.sold, redeemed: raw.redeemedCount, deadline: raw.salesDeadline, resaleCapBps: raw.resaleCapBps, commissionBps: raw.commissionBps, organiser: raw.organiser }; }));
    const deployBlock = BigInt(deployment?.deployBlockNumber ?? 0);
    async function logs<T extends keyof typeof eventDefinitions>(contract: Address, name: T) { const event = eventDefinitions[name]; return getChunkedLogs({ fromBlock: deployBlock, toBlock: head, initialChunkSize: BigInt("2000"), getLogs: (fromBlock, toBlock) => client!.getLogs({ address: contract, event, fromBlock, toBlock }) }); }
    const [buyLogs, soldLogs, redeemedLogs, listedLogs, cancelledLogs, grantedLogs, revokedLogs] = await Promise.all([logs(ticketAddress!, "purchase"), logs(marketplaceAddress!, "resale"), logs(ticketAddress!, "redemption"), logs(marketplaceAddress!, "listed"), logs(marketplaceAddress!, "cancelled"), logs(ticketAddress!, "granted"), logs(ticketAddress!, "revoked")]);
    const purchases: Purchase[] = buyLogs.map((log) => ({ eventId: log.args.eventId!, tokenId: log.args.tokenId!, price: log.args.price!, timestamp: BigInt("0"), blockNumber: log.blockNumber! }));
    const purchaseBlocks = [...new Set(buyLogs.map((log) => log.blockNumber!))]; const times = await Promise.all(purchaseBlocks.map(async (block) => [block, (await client!.getBlock({ blockNumber: block })).timestamp] as const)); const timesByBlock = new Map(times); purchases.forEach((p) => { p.timestamp = timesByBlock.get(p.blockNumber) ?? BigInt("0"); });
    const resales: Resale[] = soldLogs.map((log) => ({ tokenId: log.args.tokenId!, seller: log.args.seller!, buyer: log.args.buyer!, price: log.args.price!, commission: log.args.commission!, timestamp: BigInt("0"), blockNumber: log.blockNumber! }));
    const redemptions: Redemption[] = redeemedLogs.map((log) => ({ eventId: log.args.eventId!, tokenId: log.args.tokenId!, operator: log.args.operator!, timestamp: log.args.timestamp!, blockNumber: log.blockNumber!, transactionHash: log.transactionHash! }));
    const active = new Map<bigint, { tokenId: bigint; seller: Address; price: bigint }>();
    for (const log of [...listedLogs, ...cancelledLogs].sort((a, b) => Number(a.blockNumber! - b.blockNumber!))) { if ("price" in log.args && log.args.price !== undefined) active.set(log.args.tokenId!, { tokenId: log.args.tokenId!, seller: log.args.seller!, price: log.args.price }); else active.delete(log.args.tokenId!); }
    const operatorSet = new Set<Address>();
    for (const log of [...grantedLogs.map((entry) => ({ entry, granted: true })), ...revokedLogs.map((entry) => ({ entry, granted: false }))].sort((a, b) => Number(a.entry.blockNumber! - b.entry.blockNumber!))) { if (log.granted) operatorSet.add(log.entry.args.operator!); else operatorSet.delete(log.entry.args.operator!); }
    const gateRole = await client!.readContract({ address: ticketAddress!, abi: roleAbi, functionName: "GATE_OPERATOR_ROLE" }); const operators = await Promise.all([...operatorSet].map(async (operator) => [operator, await client!.readContract({ address: ticketAddress!, abi: roleAbi, functionName: "hasRole", args: [gateRole, operator] })] as const));
    return { events, purchases, resales, redemptions, activeListings: [...active.values()], operators: operators.filter((entry) => entry[1]).map((entry) => entry[0]), ticketPending, marketPending, head };
  } });
  const refresh = useCallback(() => { void queryClient.invalidateQueries({ queryKey: ["dashboard-data"] }); }, [queryClient]);
  useEffect(() => { if (!client || !ticketAddress) return; return client.watchContractEvent({ address: ticketAddress, abi: ticketAbi, onLogs: refresh, onError: refresh }); }, [client, refresh]);
  useEffect(() => { if (!client || !marketplaceAddress) return; return client.watchContractEvent({ address: marketplaceAddress, abi: marketplaceAbi, onLogs: refresh, onError: refresh }); }, [client, refresh]);
  const selectedId = selectedEvent === "all" ? undefined : BigInt(selectedEvent);
  const stats = useMemo(() => dataQuery.data ? aggregateDashboard(dataQuery.data.events, dataQuery.data.purchases, dataQuery.data.resales, dataQuery.data.redemptions, selectedId) : undefined, [dataQuery.data, selectedId]);
  const visibleEvents = dataQuery.data?.events.filter((event) => selectedId === undefined || event.id === selectedId) ?? [];
  async function createEvent(event: FormEvent) { event.preventDefault(); setFeedback(""); const price = Number(eventForm.price); const supply = Number(eventForm.supply); const deadline = Number(eventForm.deadline); const capBps = Math.round(Number(eventForm.cap) * 100); const commissionBps = Math.round(Number(eventForm.commission) * 100); if (!address || !eventForm.organiser || !isAddress(eventForm.organiser) || !eventForm.name.trim() || !Number.isFinite(price) || price < 0 || !Number.isSafeInteger(supply) || supply <= 0 || !Number.isSafeInteger(deadline) || deadline <= Date.now() / 1000 || !Number.isInteger(capBps) || capBps <= 0 || capBps > 65_535 || !Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 10_000) return setFeedback("Check event name, non-negative price, positive supply, future deadline, valid resale cap and commission."); try { await eventTx.execute({ contract: "ticket", functionName: "createEvent", args: [eventForm.name.trim(), parseEther(eventForm.price), BigInt(eventForm.supply), BigInt(eventForm.deadline), capBps, commissionBps, eventForm.organiser as Address] }); refresh(); setFeedback("Event created."); } catch (error) { setFeedback((error as Error).message); } }
  async function changeOperator(grant: boolean, operator = operatorInput) { if (!isAddress(operator)) return setFeedback("Enter a valid operator address."); try { await roleTx.execute({ contract: "ticket", functionName: grant ? "grantGateOperator" : "revokeGateOperator", args: [operator] }); setOperatorInput(""); refresh(); } catch (error) { setFeedback((error as Error).message); } }
  async function withdraw(contract: "ticket" | "marketplace", tx: ReturnType<typeof useTx>) { try { await tx.execute({ contract, functionName: "withdraw" }); refresh(); } catch (error) { setFeedback((error as Error).message); } }
  if (!isConnected) return <main className="page-shell"><section className="section-heading"><p className="eyebrow">ORGANISER PORTAL</p><h1>Dashboard</h1><p>Connect the organiser wallet to continue.</p><ConnectButton /></section></main>;
  if (chainId !== activeChainId) return <main className="page-shell"><Card><h1>Wrong network</h1><p>Switch to the configured network to view organiser data.</p></Card></main>;
  if (!isContractsDeployed) return <main className="page-shell"><Card><h1>Contracts not deployed</h1><p>This network has no configured ticketing deployment.</p></Card></main>;
  if (roleQuery.isLoading) return <main className="page-shell"><Card><p>Checking organiser permissions…</p></Card></main>;
  if (roleQuery.isError) return <main className="page-shell"><Card><h1>Could not load permissions</h1><p>{(roleQuery.error as Error).message}</p><Button onClick={() => void roleQuery.refetch()}>Retry</Button></Card></main>;
  if (!roleQuery.data) return <main className="page-shell"><Card><h1>Not authorised</h1><p>This wallet does not have the organiser role.</p></Card></main>;
  return <main className="page-shell dashboard-page">
    <header className="dashboard-header"><div><p className="eyebrow">ORGANISER PORTAL · {activeChainId === 11155111 ? "SEPOLIA" : "ANVIL"}</p><h1>Festival dashboard</h1><p>{address} · Organiser</p></div><div><span>Chain {chainId}</span><Button onClick={refresh}>Refresh</Button></div></header>
    {dataQuery.isError && <Card className="error-card"><p>Dashboard refresh failed: {(dataQuery.error as Error).message}</p><Button onClick={() => void dataQuery.refetch()}>Retry</Button></Card>}
    <div className="dashboard-toolbar"><label>Event<select value={selectedEvent} onChange={(e) => setSelectedEvent(e.target.value)}><option value="all">All events</option>{(dataQuery.data?.events ?? []).map((event) => <option key={String(event.id)} value={String(event.id)}>{event.name}</option>)}</select></label><p>Last updated: {dataQuery.dataUpdatedAt ? new Date(dataQuery.dataUpdatedAt).toLocaleTimeString() : "Loading"}</p></div>
    {dataQuery.isLoading ? <Card><p>Loading on-chain event history…</p></Card> : <>
      <section className="dashboard-kpis">{[["Tickets sold", `${stats?.sold ?? BigInt("0")} / ${stats?.supply ?? BigInt("0")}`], ["Primary revenue", eth(stats?.primaryRevenue ?? BigInt("0"))], ["Resale volume", eth(stats?.resaleVolume ?? BigInt("0"))], ["Commission earned", eth(stats?.commissionEarned ?? BigInt("0"))], ["Checked in", String(stats?.checkedIn ?? 0)], ["Attendance", `${((stats?.attendanceBps ?? 0) / 100).toFixed(1)}%`]].map(([label, value]) => <Card key={label} className="kpi-card"><span>{label}</span><strong>{value}</strong></Card>)}</section>
      <div className="dashboard-grid">
        <Card><p className="eyebrow">EVENTS</p><h2>Create event</h2><form className="dashboard-form" onSubmit={createEvent}><label>Name<input required value={eventForm.name} onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })} /></label><label>Price (ETH)<input required type="number" min="0" step="0.0001" value={eventForm.price} onChange={(e) => setEventForm({ ...eventForm, price: e.target.value })} /></label><label>Supply<input required type="number" min="1" value={eventForm.supply} onChange={(e) => setEventForm({ ...eventForm, supply: e.target.value })} /></label><label>Sales deadline (Unix seconds)<input required type="number" value={eventForm.deadline} onChange={(e) => setEventForm({ ...eventForm, deadline: e.target.value })} /></label><label>Resale cap (%)<input required type="number" min="0.01" step="0.01" value={eventForm.cap} onChange={(e) => setEventForm({ ...eventForm, cap: e.target.value })} /></label><label>Commission (%)<input required type="number" min="0" max="100" step="0.01" value={eventForm.commission} onChange={(e) => setEventForm({ ...eventForm, commission: e.target.value })} /></label><label>Organiser address<input required value={eventForm.organiser || address || ""} onChange={(e) => setEventForm({ ...eventForm, organiser: e.target.value })} /></label><Button type="submit" disabled={eventTx.status === "signing" || eventTx.status === "pending"}>{eventTx.status === "pending" ? "Creating…" : "Create event"}</Button></form></Card>
        <Card><p className="eyebrow">EVENT LIST</p><h2>Events</h2>{visibleEvents.length ? <div className="table-wrap"><table><thead><tr><th>Event</th><th>Sold</th><th>Supply</th><th>Deadline</th><th>Status</th></tr></thead><tbody>{visibleEvents.slice(-20).reverse().map((event) => <tr key={String(event.id)}><td>{event.name}</td><td>{event.sold}</td><td>{event.supply}</td><td>{new Date(Number(event.deadline) * 1000).toLocaleDateString()}</td><td>{event.sold >= event.supply ? "Sold out" : "Sales open / deadline controls contract sales"}</td></tr>)}</tbody></table></div> : <p>No events yet. Create the first event above.</p>}</Card>
        <Card><p className="eyebrow">SALES OVER TIME</p><h2>Daily primary revenue</h2>{stats?.salesByDay.length ? <div className="chart-bars">{stats.salesByDay.map((item) => <div className="chart-bar" key={item.date}><span>{item.date}</span><i style={{ height: `${Math.max(12, Math.min(160, Number(item.value / BigInt("10") ** BigInt("14"))))}px` }} /><b>{eth(item.value)}</b></div>)}</div> : <p>No sales recorded yet.</p>}</Card>
        <Card><p className="eyebrow">RESALE ACTIVITY</p><h2>Listings and sales</h2><p>{dataQuery.data?.activeListings.length ?? 0} active listings</p><div className="table-wrap"><table><thead><tr><th>Ticket</th><th>Seller</th><th>Price</th><th>Commission</th></tr></thead><tbody>{(stats?.recentResales ?? []).slice(0, 20).map((sale) => <tr key={String(sale.tokenId)}><td>#{sale.tokenId}</td><td>{sale.seller.slice(0, 8)}…</td><td>{eth(sale.price)}</td><td>{eth(sale.commission)}</td></tr>)}</tbody></table></div></Card>
        <Card><p className="eyebrow">LIVE CHECK-INS</p><h2>Gate feed</h2>{stats?.recentCheckins.length ? stats.recentCheckins.map((scan) => <p key={scan.transactionHash}>Ticket #{scan.tokenId} · Event {scan.eventId} · {new Date(Number(scan.timestamp) * 1000).toLocaleTimeString()} · {scan.operator.slice(0, 8)}… {activeChainId === 11155111 ? <a href={`https://sepolia.etherscan.io/tx/${scan.transactionHash}`} target="_blank" rel="noreferrer">View transaction</a> : <code>{scan.transactionHash.slice(0, 10)}…</code>}</p>) : <p>No check-ins yet.</p>}</Card>
        <Card><p className="eyebrow">GATE OPERATORS</p><h2>Operators</h2>{dataQuery.data?.operators.length ? dataQuery.data.operators.slice(0, 20).map((operator) => <p key={operator}>{operator} <Button disabled={roleTx.status === "pending" || roleTx.status === "signing"} onClick={() => void changeOperator(false, operator)}>Revoke</Button></p>) : <p>No active operators.</p>}<label>Add operator<input value={operatorInput} onChange={(e) => setOperatorInput(e.target.value)} /></label><Button disabled={roleTx.status === "pending" || roleTx.status === "signing"} onClick={() => void changeOperator(true)}>Grant operator</Button></Card>
        <Card><p className="eyebrow">TICKET LOOKUP</p><h2>Find ticket</h2><label>Token ID<input value={lookupId} onChange={(e) => setLookupId(e.target.value)} inputMode="numeric" /></label>{lookupId && <TicketLookup tokenId={lookupId} client={client} />}</Card>
        <Card><p className="eyebrow">ORGANISER EARNINGS</p><h2>Withdraw</h2><p>Primary sales: {eth(dataQuery.data?.ticketPending ?? BigInt("0"))}</p><Button disabled={!dataQuery.data?.ticketPending || withdrawTicketTx.status === "pending" || withdrawTicketTx.status === "signing"} onClick={() => void withdraw("ticket", withdrawTicketTx)}>Withdraw ticket balance</Button><p>Resale commission: {eth(dataQuery.data?.marketPending ?? BigInt("0"))}</p><Button disabled={!dataQuery.data?.marketPending || withdrawMarketTx.status === "pending" || withdrawMarketTx.status === "signing"} onClick={() => void withdraw("marketplace", withdrawMarketTx)}>Withdraw marketplace balance</Button></Card>
      </div>{feedback && <p role="status" className="inline-error">{feedback}</p>}
    </>}
  </main>;
}
function TicketLookup({ tokenId, client }: { tokenId: string; client: ReturnType<typeof usePublicClient> }) {
  const query = useQuery({ queryKey: ["dashboard-ticket", tokenId], enabled: Boolean(client && /^\d+$/.test(tokenId) && ticketAddress), queryFn: async () => {
    const id = BigInt(tokenId);
    const [[owner, eventId, redeemed], listing, head] = await Promise.all([
      client!.readContract({ address: ticketAddress!, abi: ticketAbi, functionName: "ticketStatus", args: [id] }) as Promise<[Address, bigint, boolean]>,
      client!.readContract({ address: marketplaceAddress!, abi: marketplaceAbi, functionName: "listings", args: [id] }) as Promise<[Address, bigint, boolean]>,
      client!.getBlockNumber(),
    ]);
    const [buys, listings, cancelled, sold, redeemedLogs] = await Promise.all([
      client!.getLogs({ address: ticketAddress!, event: { type: "event", name: "TicketPurchased", inputs: [{ indexed: true, name: "eventId", type: "uint256" }, { indexed: true, name: "tokenId", type: "uint256" }, { indexed: true, name: "buyer", type: "address" }, { indexed: false, name: "price", type: "uint256" }] }, args: { tokenId: id }, fromBlock: BigInt(deployment?.deployBlockNumber ?? 0), toBlock: head }),
      client!.getLogs({ address: marketplaceAddress!, event: eventDefinitions.listed, args: { tokenId: id }, fromBlock: BigInt(deployment?.deployBlockNumber ?? 0), toBlock: head }),
      client!.getLogs({ address: marketplaceAddress!, event: eventDefinitions.cancelled, args: { tokenId: id }, fromBlock: BigInt(deployment?.deployBlockNumber ?? 0), toBlock: head }),
      client!.getLogs({ address: marketplaceAddress!, event: eventDefinitions.resale, args: { tokenId: id }, fromBlock: BigInt(deployment?.deployBlockNumber ?? 0), toBlock: head }),
      client!.getLogs({ address: ticketAddress!, event: eventDefinitions.redemption, args: { tokenId: id }, fromBlock: BigInt(deployment?.deployBlockNumber ?? 0), toBlock: head }),
    ]);
    return { owner, eventId, redeemed, listing, history: [...buys, ...listings, ...cancelled, ...sold, ...redeemedLogs].sort((a, b) => Number(a.blockNumber! - b.blockNumber!)).slice(-20).reverse() };
  } });
  if (query.isError) return <p role="status">Ticket not found or RPC request failed. <button type="button" onClick={() => void query.refetch()}>Retry</button></p>;
  if (!query.data) return <p>Loading ticket…</p>;
  return <><p>Owner {query.data.owner} · Event {query.data.eventId} · {query.data.redeemed ? "Redeemed" : "Valid"} · {query.data.listing?.[2] ? `Listed ${eth(query.data.listing[1])}` : "Not listed"}</p><h3>Ticket history</h3>{query.data.history.length ? query.data.history.map((log) => <p key={`${log.transactionHash}-${log.logIndex}`}>{log.eventName} · Block {log.blockNumber} · <code>{log.transactionHash}</code></p>) : <p>No ticket history found.</p>}</>;
}
