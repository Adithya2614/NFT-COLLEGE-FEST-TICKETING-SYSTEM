import { MyTicketList } from "@/components/tickets/my-ticket-list";
import { EarningsPanel } from "@/components/tickets/earnings-panel";

export default function TicketsPage() {
  return <main className="page-shell page-pad">
    <p className="eyebrow">YOUR COLLECTION</p>
    <h1 className="page-title">My tickets</h1>
    <p className="page-intro">All your event passes, held in your wallet.</p>
    <EarningsPanel />
    <MyTicketList />
  </main>;
}
