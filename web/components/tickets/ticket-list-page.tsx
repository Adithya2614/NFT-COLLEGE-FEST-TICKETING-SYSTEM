"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAccount, useChainId } from "wagmi";
import { EmptyState, Spinner } from "@/components/ui";
import { ListTicketForm } from "@/components/tickets/list-ticket-form";
import { useTicket } from "@/hooks/useTicket";
import { activeChainId } from "@/lib/wagmi";
import { isContractsDeployed } from "@/lib/contracts";

export function TicketListPage({ tokenId: id }: { tokenId: string }) {
  const tokenId = /^\d+$/.test(id) ? BigInt(id) : undefined;
  const { data, isLoading, error, refetch } = useTicket(tokenId);
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const router = useRouter();
  if (!tokenId) return <main className="page-shell page-pad"><EmptyState title="Invalid ticket number" description="Use a numeric token id." /></main>;
  if (!isContractsDeployed) return <main className="page-shell page-pad"><EmptyState title="Contracts are not deployed" description="Deploy the local contracts before listing tickets." /></main>;
  if (isLoading) return <main className="page-shell page-pad"><Spinner label="Loading ticket details" /></main>;
  if (error || !data) return <main className="page-shell page-pad"><EmptyState title="Ticket not found" description="Check the token id and selected network." /></main>;
  if (!isConnected || chainId !== activeChainId || address?.toLowerCase() !== data.owner.toLowerCase()) return <main className="page-shell page-pad"><EmptyState title="Owner wallet required" description="Connect the ticket owner's wallet on the selected network." action={<Link className="ui-button button-outline button-md" href={`/tickets/${tokenId}`}>Back to ticket</Link>} /></main>;
  if (data.redeemed) return <main className="page-shell page-pad"><EmptyState title="Redeemed tickets cannot be listed" description="This ticket has already been used for entry." /></main>;
  if (data.listing.active) return <main className="page-shell page-pad"><EmptyState title="Ticket is already listed" description="Cancel its current listing before creating another." action={<Link className="ui-button button-outline button-md" href={`/tickets/${tokenId}`}>Manage listing</Link>} /></main>;
  return <main className="page-shell page-pad"><Link href={`/tickets/${tokenId}`} className="back-link">← Ticket details</Link><p className="eyebrow">{data.event.name}</p><h1 className="page-title">List ticket #{tokenId.toString()}</h1><p className="page-intro">The marketplace needs token approval before it can transfer a ticket after a sale.</p><ListTicketForm tokenId={tokenId} faceValue={data.event.price} resaleCapBps={data.event.resaleCapBps} commissionBps={data.event.commissionBps} onListed={() => { void refetch(); router.push(`/tickets/${tokenId}`); }} /></main>;
}
