import { TicketListPage } from "@/components/tickets/ticket-list-page";

export default async function ListTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketListPage tokenId={id} />;
}
