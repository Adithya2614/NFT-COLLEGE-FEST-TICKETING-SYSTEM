import { TicketDetail } from "@/components/tickets/ticket-detail";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let tokenId: bigint | undefined;
  try {
    tokenId = BigInt(id);
    if (tokenId <= BigInt(0)) throw new Error("Invalid token ID");
  } catch {
    return <main className="page-shell page-pad"><h1 className="page-title">Ticket not found</h1><p className="muted-copy">The token ID is not valid.</p></main>;
  }
  return <TicketDetail tokenId={tokenId} />;
}
