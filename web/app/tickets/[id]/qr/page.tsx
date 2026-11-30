import { TicketQr } from "@/components/tickets/ticket-qr";

export default async function TicketQrPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketQr tokenId={id} />;
}
