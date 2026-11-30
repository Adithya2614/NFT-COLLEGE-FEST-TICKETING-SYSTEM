"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useEvents, type EventRecord } from "@/hooks/useEvents";
import { isContractsDeployed } from "@/lib/contracts";
import { formatDate, formatEth, timeUntil } from "@/lib/utils";
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui";

function eventState(event: EventRecord, now: number) {
  if (event.sold >= event.maxSupply) return { label: "Sold out", tone: "danger" as const };
  if (Number(event.salesDeadline) * 1000 < now) return { label: "Closed", tone: "neutral" as const };
  return { label: "On sale", tone: "success" as const };
}

function EventCard({ event }: { event: EventRecord }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const state = eventState(event, now);
  const progress = event.maxSupply ? Math.min(100, Number(event.sold * BigInt(100) / event.maxSupply)) : 0;
  return (
    <Link href={`/events/${event.eventId}`} className="event-card-link">
      <Card className="event-card">
        <div className="event-art"><span className="event-orbit">✳</span><span className="event-art-label">AFTERGLOW · LIVE</span></div>
        <div className="event-card-content">
          <div className="event-card-heading"><div><p className="event-id">EVENT {event.eventId.toString().padStart(2, "0")}</p><h3>{event.name}</h3></div><Badge tone={state.tone}>{state.label}</Badge></div>
          <div className="event-price">{formatEth(event.price)} <span>per pass</span></div>
          <div className="event-progress-meta"><span>{event.sold.toString()} / {event.maxSupply.toString()} claimed</span><span>{progress}%</span></div>
          <div className="progress-track" aria-label={`${progress}% of tickets sold`}><span style={{ width: `${progress}%` }} /></div>
          <div className="event-card-footer"><span>Sales close {formatDate(event.salesDeadline)}</span><span>{now ? `${timeUntil(event.salesDeadline, now)} left` : "Checking deadline…"}</span></div>
        </div>
      </Card>
    </Link>
  );
}

export function EventGrid() {
  const { data, isLoading, error } = useEvents();
  if (!isContractsDeployed) {
    return <EmptyState title="Contracts are not deployed here yet" description="Run the local deploy and seed commands. The steps are in docs/SETUP.md." />;
  }
  if (isLoading) return <div className="event-grid">{[0, 1, 2].map((item) => <Card key={item} className="p-4"><Skeleton className="h-44" /><Skeleton className="mt-5 h-6 w-2/3" /><Skeleton className="mt-3 h-4 w-1/3" /></Card>)}</div>;
  if (error) return <EmptyState title="Events could not load" description="Check that the selected RPC is running and that contracts are deployed. See docs/SETUP.md." />;
  if (!data?.length) return <EmptyState title="No events yet" description="The organiser has not published any events on this network." />;
  return <div className="event-grid">{data.map((event) => <EventCard key={event.eventId.toString()} event={event} />)}</div>;
}
