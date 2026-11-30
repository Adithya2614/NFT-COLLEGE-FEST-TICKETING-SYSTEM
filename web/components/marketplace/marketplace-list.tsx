"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useAccount, useChainId } from "wagmi";
import { AddressPill } from "@/components/ui/address-pill";
import { Badge, Button, Card, EmptyState, Spinner } from "@/components/ui";
import { useMarketplace } from "@/hooks/useMarketplace";
import { useTx } from "@/hooks/useTx";
import { activeChainId } from "@/lib/wagmi";
import { formatEth } from "@/lib/utils";
import { contractErrorMessage } from "@/lib/errors";

export function MarketplaceList() {
  const { data, isLoading, error, refetch } = useMarketplace();
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const tx = useTx();
  const queryClient = useQueryClient();
  if (isLoading) return <Spinner label="Loading current resale listings" />;
  if (error) return <EmptyState title="Listings could not load" description="Check the RPC connection and refresh the marketplace." action={<Button variant="outline" onClick={() => refetch()}>Refresh</Button>} />;
  if (!data?.length) return <EmptyState title="No active resale listings" description="Tickets listed by their owners will appear here." />;
  return <div className="listing-grid">{data.map((listing) => {
    const own = address?.toLowerCase() === listing.seller.toLowerCase();
    const wrongNetwork = isConnected && chainId !== activeChainId;
    const disabledReason = wrongNetwork ? "Switch to the selected network to buy." : !isConnected ? "Connect your wallet to buy." : own ? "You cannot buy your own listing." : undefined;
    const percent = listing.cap > BigInt(0) ? Number(listing.price * BigInt(100) / listing.cap) : 0;
    return <Card key={listing.tokenId.toString()} className="listing-card">
      <div className="listing-card-head"><div><p className="eyebrow">{listing.event.name}</p><h2>Ticket #{listing.tokenId.toString()}</h2></div><Badge tone="success">Active</Badge></div>
      <div className="listing-facts">
        <div><span>Seller</span><AddressPill address={listing.seller} /></div><div><span>Price</span><strong>{formatEth(listing.price)}</strong></div>
        <div><span>Face value</span><strong>{formatEth(listing.faceValue)}</strong></div><div><span>Resale cap</span><strong>{formatEth(listing.cap)}</strong></div>
        <div><span>Cap used</span><strong>{percent}%</strong></div>
      </div>
      <Button className="buy-button" disabled={Boolean(disabledReason) || tx.status === "signing" || tx.status === "pending"} onClick={async () => {
        try {
          await tx.execute({ contract: "marketplace", functionName: "buy", args: [listing.tokenId], value: listing.price });
          await Promise.all([refetch(), queryClient.invalidateQueries({ queryKey: ["my-tickets"] }), queryClient.invalidateQueries({ queryKey: ["ticket"] })]);
        } catch { /* useTx exposes the friendly error below */ }
      }}>{tx.status === "signing" ? "Confirm in wallet…" : tx.status === "pending" ? "Buying…" : `Buy for ${formatEth(listing.price)}`}</Button>
      {disabledReason && <p className="buy-reason">{disabledReason}</p>}
      {tx.error && <p className="inline-error">{contractErrorMessage(new Error(tx.error))}</p>}
      {tx.status === "confirmed" && <p className="purchase-success"><strong>Purchase confirmed</strong><Link href="/tickets">View My Tickets →</Link><Button size="sm" variant="ghost" onClick={() => tx.reset()}>Dismiss</Button></p>}
    </Card>;
  })}</div>;
}
