import { EventDetail } from "@/components/events/event-detail";

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let eventId: bigint;
  try {
    eventId = BigInt(id);
    if (eventId <= BigInt(0)) throw new Error("Invalid event id");
  } catch {
    return <main className="page-shell page-pad"><h1 className="page-title">Event not found</h1><p className="muted-copy">The event ID is not valid.</p></main>;
  }
  return <EventDetail eventId={eventId} />;
}
