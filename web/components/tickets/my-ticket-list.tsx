"use client";

import Link from "next/link";
import { useAccount, useChainId } from "wagmi";
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui";
import { useMyTickets } from "@/hooks/useMyTickets";
import { activeChainId } from "@/lib/wagmi";
import { isContractsDeployed } from "@/lib/contracts";
import { formatEth } from "@/lib/utils";

export function MyTicketList() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { data, isLoading, error } = useMyTickets();

  if (!isConnected) return <EmptyState title="Connect your wallet" description="Your tickets belong to your wallet. Connect to see your passes." />;
  if (chainId !== activeChainId) return <EmptyState title="Switch to the selected network" description="Use the network switcher above to view tickets on this deployment." />;
  if (!isContractsDeployed) return <EmptyState title="Contracts are not deployed here" description="Run scripts/dev.sh all and see docs/SETUP.md for setup instructions." />;
  if (isLoading) return <div className="ticket-grid">{[0, 1, 2].map((i) => <Card key={i} className="p-5"><Skeleton className="h-32" /><Skeleton className="mt-5 h-5 w-2/3" /><Skeleton className="mt-3 h-4 w-1/3" /></Card>)}</div>;
  if (error) return <EmptyState title="Tickets could not load" description="Check your RPC connection and refresh the page." />;
  if (!data?.length) return <EmptyState title="No tickets yet" description="Find an event and claim your first pass." action={<Link className="ui-button button-primary button-md" href="/#events">Browse events</Link>} />;

  return (
    <div className="ticket-grid">
      {data.map((ticket) => {
        const status = ticket.redeemed ? { label: "Redeemed", tone: "neutral" as const } : ticket.listing ? { label: "Listed", tone: "accent" as const } : { label: "Valid", tone: "success" as const };
        return <Link key={ticket.tokenId.toString()} href={`/tickets/${ticket.tokenId}`} className="ticket-card-link">
          <Card className="ticket-card">
            <div className="ticket-card-art"><span>AFTERGLOW PASS</span><strong>#{ticket.tokenId.toString().padStart(4, "0")}</strong></div>
            <div className="ticket-card-body">
              <div className="ticket-card-heading"><h3>{ticket.event.name}</h3><Badge tone={status.tone}>{status.label}</Badge></div>
              <p>Event #{ticket.eventId.toString()} · {formatEth(ticket.event.price)}</p>
              {ticket.listing && <p>Listed for {formatEth(ticket.listing.price)}</p>}
              <span className="ticket-card-cta">View ticket →</span>
            </div>
          </Card>
        </Link>;
      })}
      <span className="sr-only">Tickets for {address}</span>
    </div>
  );
}
