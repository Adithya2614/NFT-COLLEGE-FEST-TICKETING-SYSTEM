"use client";

import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { Address } from "viem";
import { deployment, isContractsDeployed, ticketAbi, ticketAddress } from "@/lib/contracts";
import { activeChainId } from "@/lib/wagmi";

export type EventDetails = {
  name: string;
  price: bigint;
  maxSupply: bigint;
  salesDeadline: bigint;
  resaleCapBps: number;
  commissionBps: number;
  organiser: Address;
  sold: bigint;
  redeemedCount: bigint;
  exists: boolean;
};
export type EventRecord = EventDetails & { eventId: bigint };

async function readEvent(client: NonNullable<ReturnType<typeof usePublicClient>>, eventId: bigint): Promise<EventRecord> {
  const result = await client.readContract({
    address: ticketAddress!, abi: ticketAbi, functionName: "getEvent", args: [eventId],
  });
  return { ...(result as unknown as EventDetails), eventId };
}

export function useEvents() {
  const client = usePublicClient({ chainId: activeChainId });
  return useQuery({
    queryKey: ["events", activeChainId, deployment?.deployBlockNumber],
    enabled: Boolean(client && isContractsDeployed && ticketAddress),
    queryFn: async () => {
      if (!client || !ticketAddress) return [];
      const nextId = await client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "nextEventId" }) as bigint;
      const ids = Array.from({ length: Math.max(0, Number(nextId - BigInt(1))) }, (_, index) => BigInt(index + 1));
      return Promise.all(ids.map((id) => readEvent(client, id)));
    },
    staleTime: 10_000,
  });
}

export function useEvent(eventId?: bigint | number | string) {
  const client = usePublicClient({ chainId: activeChainId });
  const id = eventId === undefined || eventId === "" ? undefined : BigInt(eventId);
  return useQuery({
    queryKey: ["event", activeChainId, id?.toString()],
    enabled: Boolean(id && client && isContractsDeployed),
    queryFn: async () => {
      if (id === undefined || !client) return undefined;
      return readEvent(client, id);
    },
    staleTime: 10_000,
  });
}
