"use client";

import { useQuery } from "@tanstack/react-query";
import { useAccount, usePublicClient } from "wagmi";
import type { Address } from "viem";
import { deployment, isContractsDeployed, marketplaceAbi, marketplaceAddress, ticketAbi, ticketAddress } from "@/lib/contracts";
import { activeChainId } from "@/lib/wagmi";
import type { EventDetails } from "@/hooks/useEvents";

export type TicketRecord = {
  tokenId: bigint;
  eventId: bigint;
  owner: Address;
  redeemed: boolean;
  event: EventDetails;
  listing?: { seller: Address; price: bigint; active: boolean };
};

export function useMyTickets() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: activeChainId });
  return useQuery({
    queryKey: ["my-tickets", activeChainId, address, deployment?.deployBlockNumber],
    enabled: Boolean(address && client && isContractsDeployed && ticketAddress && marketplaceAddress),
    queryFn: async (): Promise<TicketRecord[]> => {
      if (!address || !client || !ticketAddress || !marketplaceAddress) return [];
      const count = await client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "balanceOf", args: [address] }) as bigint;
      const ids = await Promise.all(Array.from({ length: Number(count) }, (_, index) =>
        client.readContract({ address: ticketAddress!, abi: ticketAbi, functionName: "tokenOfOwnerByIndex", args: [address, BigInt(index)] }) as Promise<bigint>,
      ));
      return Promise.all(ids.map(async (tokenId) => {
        const [status, eventId] = await Promise.all([
          client.readContract({ address: ticketAddress!, abi: ticketAbi, functionName: "ticketStatus", args: [tokenId] }),
          client.readContract({ address: ticketAddress!, abi: ticketAbi, functionName: "ticketEventId", args: [tokenId] }) as Promise<bigint>,
        ]);
        const [, , redeemed] = status as [Address, bigint, boolean];
        const event = await client.readContract({ address: ticketAddress!, abi: ticketAbi, functionName: "getEvent", args: [eventId] }) as unknown as EventDetails;
        const listing = await client.readContract({ address: marketplaceAddress!, abi: marketplaceAbi, functionName: "listings", args: [tokenId] }) as unknown as { seller: Address; price: bigint; active: boolean };
        return { tokenId, eventId, owner: address, redeemed, event, listing: listing.active ? listing : undefined };
      }));
    },
    staleTime: 5_000,
  });
}
