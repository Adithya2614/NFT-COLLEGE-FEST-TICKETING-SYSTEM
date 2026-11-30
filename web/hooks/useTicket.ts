"use client";

import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { Address } from "viem";
import { activeChainId } from "@/lib/wagmi";
import { deployment, isContractsDeployed, marketplaceAbi, marketplaceAddress, ticketAbi, ticketAddress } from "@/lib/contracts";
import type { EventDetails } from "@/hooks/useEvents";

export type TicketDetails = {
  tokenId: bigint;
  eventId: bigint;
  owner: Address;
  redeemed: boolean;
  event: EventDetails;
  listing: { seller: Address; price: bigint; active: boolean };
};

export function useTicket(tokenId?: bigint) {
  const client = usePublicClient({ chainId: activeChainId });
  return useQuery({
    queryKey: ["ticket", activeChainId, tokenId?.toString(), deployment?.deployBlockNumber],
    enabled: Boolean(tokenId && client && isContractsDeployed && ticketAddress && marketplaceAddress),
    queryFn: async (): Promise<TicketDetails> => {
      if (!tokenId || !client || !ticketAddress || !marketplaceAddress) throw new Error("Contract is unavailable.");
      const [status, eventId, listing] = await Promise.all([
        client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "ticketStatus", args: [tokenId] }),
        client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "ticketEventId", args: [tokenId] }) as Promise<bigint>,
        client.readContract({ address: marketplaceAddress, abi: marketplaceAbi, functionName: "listings", args: [tokenId] }) as Promise<{ seller: Address; price: bigint; active: boolean }>,
      ]);
      const [owner, , redeemed] = status as [Address, bigint, boolean];
      const event = await client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "getEvent", args: [eventId] }) as unknown as EventDetails;
      return { tokenId, eventId, owner, redeemed, event, listing };
    },
  });
}
