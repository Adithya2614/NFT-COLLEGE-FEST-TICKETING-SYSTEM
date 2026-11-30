"use client";

import Link from "next/link";
import { useAccount, useChainId } from "wagmi";
import { AddressPill, Badge, Button, Card, EmptyState, Spinner } from "@/components/ui";
import { useTicket } from "@/hooks/useTicket";
import { activeChainId } from "@/lib/wagmi";
import { isContractsDeployed } from "@/lib/contracts";
import { formatDate, formatEth } from "@/lib/utils";
import { useTx } from "@/hooks/useTx";
import { useQueryClient } from "@tanstack/react-query";

export function TicketDetail({ tokenId }: { tokenId: bigint }) {
  const { data: ticket, isLoading, error } = useTicket(tokenId);
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const tx = useTx();
  const queryClient = useQueryClient();
  if (!isContractsDeployed) return <EmptyState title="Ticket contracts are not deployed" description="Deploy the local contracts using the commands in docs/SETUP.md." />;
  if (isLoading) return <div className="page-shell page-pad"><Spinner label="Loading ticket" /></div>;
  if (error || !ticket) return <EmptyState title="Ticket not found" description="The token may not exist on this network, or the RPC could not be reached." />;

  const status = ticket.redeemed ? { label: "Redeemed", tone: "neutral" as const } : ticket.listing.active ? { label: "Listed", tone: "accent" as const } : { label: "Valid", tone: "success" as const };
  const wrongNetwork = isConnected && chainId !== activeChainId;
  const isOwner = address?.toLowerCase() === ticket.owner.toLowerCase();

  return <main className="page-shell page-pad">
    <Link href="/tickets" className="back-link">← My tickets</Link>
    <div className="ticket-detail-layout">
      <Card className="ticket-display">
        <div className="ticket-detail-art"><span>AFTERGLOW FESTIVAL</span><strong>PASS<br />#{tokenId.toString().padStart(4, "0")}</strong><small>ONE NIGHT · YOUR ENTRY</small></div>
      </Card>
      <section className="ticket-info">
        <p className="eyebrow">YOUR ACCESS PASS</p>
        <h1 className="page-title">{ticket.event.name}</h1>
        <div className="detail-tags"><Badge tone={status.tone}>{status.label}</Badge><span>Token #{tokenId.toString()}</span></div>
        <Card className="detail-panel ticket-facts">
          <div><span>Current owner</span><AddressPill address={ticket.owner} /></div>
          <div><span>Event</span><Link href={`/events/${ticket.eventId}`}>{ticket.event.name} · #{ticket.eventId.toString()}</Link></div>
          <div><span>Ticket price</span><strong>{formatEth(ticket.event.price)}</strong></div>
          <div><span>Sales closed</span><strong>{formatDate(ticket.event.salesDeadline)}</strong></div>
          {ticket.listing.active && <div><span>Listing price</span><strong>{formatEth(ticket.listing.price)}</strong></div>}
        </Card>
        {wrongNetwork && <p className="inline-warning">Switch to the selected network before using this ticket.</p>}
        {!isOwner && <p className="muted-copy">This wallet is not the current owner. Ticket actions are available to the owner.</p>}
        <div className="ticket-actions">
          {!ticket.listing.active ? <Link className="ui-button button-outline button-md" aria-disabled={!isOwner || ticket.redeemed || wrongNetwork} href={isOwner && !ticket.redeemed && !wrongNetwork ? `/tickets/${tokenId}/list` : "#"}>List for resale</Link> : <Button variant="outline" disabled={!isOwner || ticket.redeemed || wrongNetwork || tx.status === "signing" || tx.status === "pending"} onClick={async () => { try { await tx.execute({ contract: "marketplace", functionName: "cancel", args: [tokenId] }); await queryClient.invalidateQueries({ queryKey: ["ticket"] }); await queryClient.invalidateQueries({ queryKey: ["my-tickets"] }); } catch { /* The transaction hook exposes the failure. */ } }}>{tx.status === "pending" ? "Cancelling…" : "Cancel listing"}</Button>}
          <Link className={`ui-button button-primary button-md${!isOwner || ticket.redeemed || wrongNetwork ? " link-disabled" : ""}`} aria-disabled={!isOwner || ticket.redeemed || wrongNetwork} href={isOwner && !ticket.redeemed && !wrongNetwork ? `/tickets/${tokenId}/qr` : "#"}>Show QR</Link>
        </div>
        {tx.error && <p className="inline-error">{tx.error}</p>}{tx.status === "confirmed" && <p className="success-copy">Listing action confirmed.</p>}
      </section>
    </div>
  </main>;
}
