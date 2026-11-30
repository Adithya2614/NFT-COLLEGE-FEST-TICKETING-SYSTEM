"use client";

import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { parseAbiItem, type Address } from "viem";
import { activeChainId } from "@/lib/wagmi";
import { deployment, isContractsDeployed, marketplaceAbi, marketplaceAddress, ticketAbi, ticketAddress } from "@/lib/contracts";
import type { EventDetails } from "@/hooks/useEvents";

export type ActiveListing = { tokenId: bigint; seller: Address; price: bigint; eventId: bigint; event: EventDetails; faceValue: bigint; cap: bigint; redeemed: boolean };

export function useMarketplace() {
  const client = usePublicClient({ chainId: activeChainId });
  return useQuery({
    queryKey: ["marketplace", activeChainId, deployment?.deployBlockNumber],
    enabled: Boolean(client && isContractsDeployed && marketplaceAddress && ticketAddress),
    queryFn: async (): Promise<ActiveListing[]> => {
      if (!client || !marketplaceAddress || !ticketAddress) return [];
      const marketAddress = marketplaceAddress;
      const nftAddress = ticketAddress;
      const start = BigInt(deployment?.deployBlockNumber ?? 0);
      const latest = await client.getBlockNumber();
      const logs = [];
      const listedEvent = parseAbiItem("event Listed(uint256 indexed tokenId, address indexed seller, uint256 price)");
      // Keep each eth_getLogs request bounded for hosted RPCs with range limits.
      for (let from = start; from <= latest; from += BigInt(2_000)) {
        const to = from + BigInt(1_999) < latest ? from + BigInt(1_999) : latest;
        logs.push(...await client.getLogs({ address: marketAddress, event: listedEvent, fromBlock: from, toBlock: to, strict: true }));
      }
      const tokenIds = [...new Set(logs.flatMap((log) => log.args.tokenId === undefined ? [] : [log.args.tokenId.toString()]))].map(BigInt);
      const current = await Promise.all(tokenIds.map(async (tokenId) => {
        try {
          const [listing, status, eventId] = await Promise.all([
            client.readContract({ address: marketAddress, abi: marketplaceAbi, functionName: "listings", args: [tokenId] }),
            client.readContract({ address: nftAddress, abi: ticketAbi, functionName: "ticketStatus", args: [tokenId] }),
            client.readContract({ address: nftAddress, abi: ticketAbi, functionName: "ticketEventId", args: [tokenId] }),
          ]);
          const [seller, price, active] = listing as [Address, bigint, boolean];
          const [owner, , redeemed] = status as [Address, bigint, boolean];
          if (!active || redeemed || owner.toLowerCase() !== seller.toLowerCase()) return undefined;
          const event = await client.readContract({ address: nftAddress, abi: ticketAbi, functionName: "getEvent", args: [eventId as bigint] }) as unknown as EventDetails;
          return { tokenId, seller, price, eventId: eventId as bigint, event, faceValue: event.price, cap: event.price * BigInt(event.resaleCapBps) / BigInt(10_000), redeemed };
        } catch { return undefined; }
      }));
      return (current.filter((item) => item !== undefined) as ActiveListing[]).sort((a, b) => Number(b.tokenId - a.tokenId));
    },
    staleTime: 5_000,
  });
}
