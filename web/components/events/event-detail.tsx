"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { decodeEventLog } from "viem";
import { useAccount, useChainId, useReadContract } from "wagmi";
import { Badge, Button, Card, EmptyState, Spinner, StatCard } from "@/components/ui";
import { useEvent } from "@/hooks/useEvents";
import { useTx } from "@/hooks/useTx";
import { useToast } from "@/components/ui/toast";
import { activeChainId } from "@/lib/wagmi";
import { isContractsDeployed, ticketAbi, ticketAddress } from "@/lib/contracts";
import { formatDate, formatEth, timeUntil } from "@/lib/utils";

export function EventDetail({ eventId }: { eventId: bigint }) {
  const { data: event, isLoading, error } = useEvent(eventId);
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const tx = useTx();
  const [newTokenId, setNewTokenId] = useState<bigint>();
  const [now, setNow] = useState(0);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (tx.status === "pending") toast("Transaction submitted. Waiting for confirmation…", "info");
  }, [toast, tx.status]);
  const purchaseCount = useReadContract({
    address: ticketAddress!, abi: ticketAbi, functionName: "walletPurchases", args: [eventId, address!],
    query: { enabled: Boolean(address && isContractsDeployed) },
  });
  const walletLimit = useReadContract({
    address: ticketAddress!, abi: ticketAbi, functionName: "MAX_TICKETS_PER_WALLET",
    query: { enabled: isContractsDeployed },
  });

  if (!isContractsDeployed) return <EmptyState title="Event contracts are not deployed" description="Deploy the local contracts with scripts/dev.sh all. See docs/SETUP.md." />;
  if (isLoading) return <div className="page-shell page-pad"><Spinner label="Loading event" /></div>;
  if (error || !event) return <EmptyState title="Event not found" description="This event could not be read from the selected network." />;
  const loadedEvent = event;

  const soldOut = event.sold >= event.maxSupply;
  const closed = now > Number(event.salesDeadline) * 1000;
  const wrongNetwork = isConnected && chainId !== activeChainId;
  const limitReached = isConnected && purchaseCount.data !== undefined && walletLimit.data !== undefined && BigInt(purchaseCount.data as bigint) >= BigInt(walletLimit.data as bigint);
  const limitCheckPending = isConnected && (purchaseCount.isLoading || walletLimit.isLoading);
  const reason = soldOut ? "This event has sold out." : closed ? "Ticket sales are closed." : wrongNetwork ? "Switch to the selected network to buy." : limitReached ? "This wallet has reached its purchase limit." : !isConnected ? "Connect your wallet to continue." : limitCheckPending ? "Checking this wallet's purchase limit…" : purchaseCount.error || walletLimit.error ? "Could not verify this wallet's purchase limit." : undefined;

  async function buy() {
    try {
      toast("Confirm the ticket purchase in your wallet.", "info");
      const receipt = await tx.execute({ contract: "ticket", functionName: "buyTicket", args: [eventId], value: loadedEvent.price });
      const log = receipt.logs.find((entry) => entry.address.toLowerCase() === ticketAddress?.toLowerCase() && entry.topics.length === 4);
      if (log) {
        const parsed = decodeEventLog({ abi: ticketAbi, data: log.data, topics: log.topics, strict: false }) as { eventName: string; args: { tokenId?: bigint } };
        if (parsed.eventName === "TicketPurchased" && parsed.args.tokenId !== undefined) setNewTokenId(parsed.args.tokenId);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["event", activeChainId, eventId.toString()] }),
        queryClient.invalidateQueries({ queryKey: ["my-tickets"] }),
      ]);
      toast("Ticket purchase confirmed.", "success");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "Purchase failed.", "error");
    }
  }

  const progress = event.maxSupply ? Number(event.sold * BigInt(100) / event.maxSupply) : 0;
  const status = soldOut ? { label: "Sold out", tone: "danger" as const } : closed ? { label: "Closed", tone: "neutral" as const } : { label: "On sale", tone: "success" as const };

  return (
    <main className="page-shell page-pad">
      <Link href="/" className="back-link">← All events</Link>
      <div className="detail-layout">
        <section>
          <p className="eyebrow">AFTERGLOW EVENT · #{eventId.toString().padStart(2, "0")}</p>
          <h1 className="page-title">{event.name}</h1>
          <div className="detail-tags"><Badge tone={status.tone}>{status.label}</Badge><span>Sales close {formatDate(event.salesDeadline)}</span><span>{timeUntil(event.salesDeadline)} remaining</span></div>
          <Card className="detail-panel">
            <h2>Event access</h2>
            <p>One ticket is minted directly to your wallet. Bring it to the gate for a one-time check-in.</p>
            <div className="progress-label"><span>{event.sold.toString()} of {event.maxSupply.toString()} tickets claimed</span><strong>{progress}%</strong></div>
            <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
          </Card>
          <div className="stats-grid">
            <StatCard label="Resale cap" value={`${(Number(event.resaleCapBps) / 100).toFixed(0)}%`} detail="of the original ticket price" />
            <StatCard label="Organiser commission" value={`${(Number(event.commissionBps) / 100).toFixed(1)}%`} detail="on marketplace resales" />
          </div>
        </section>
        <aside>
          <Card className="buy-panel">
            <p className="eyebrow">YOUR PASS</p>
            <p className="buy-price">{formatEth(event.price)}</p>
            <p className="muted-copy">One ticket · exact payment required</p>
            <Button className="buy-button" disabled={Boolean(reason) || tx.status === "signing" || tx.status === "pending"} onClick={() => void buy()}>
              {tx.status === "signing" ? "Confirm in wallet…" : tx.status === "pending" ? "Waiting for confirmation…" : "Buy ticket"}
            </Button>
            {reason && <p className="buy-reason">{reason}</p>}
            {tx.error && <p className="inline-error">{tx.error}</p>}
            {tx.hash && chainId === 11155111 && <a className="explorer-link" href={`https://sepolia.etherscan.io/tx/${tx.hash}`} target="_blank" rel="noreferrer">View transaction on Etherscan ↗</a>}
            {newTokenId !== undefined && <div className="purchase-success"><Badge tone="success">Ticket minted</Badge><Link href={`/tickets/${newTokenId}`}>View ticket #{newTokenId.toString()} →</Link></div>}
            <p className="wallet-count">Wallet purchases: {purchaseCount.data?.toString() ?? (isConnected ? "Loading…" : "Connect to check")}{walletLimit.data !== undefined ? ` / ${String(walletLimit.data)}` : ""}</p>
          </Card>
        </aside>
      </div>
    </main>
  );
}
