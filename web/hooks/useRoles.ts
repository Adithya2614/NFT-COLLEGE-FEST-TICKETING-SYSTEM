"use client";

import { keccak256, toBytes } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { isContractsDeployed, ticketAbi, ticketAddress } from "@/lib/contracts";

const organiserRole = keccak256(toBytes("ORGANISER_ROLE"));
const gateRole = keccak256(toBytes("GATE_OPERATOR_ROLE"));

export function useRoles() {
  const { address, isConnected } = useAccount();
  const enabled = isConnected && Boolean(address) && isContractsDeployed && Boolean(ticketAddress);
  const organiser = useReadContract({
    address: ticketAddress!, abi: ticketAbi, functionName: "hasRole", args: [organiserRole, address!],
    query: { enabled },
  });
  const gate = useReadContract({
    address: ticketAddress!, abi: ticketAbi, functionName: "hasRole", args: [gateRole, address!],
    query: { enabled },
  });
  const isOrganiser = Boolean(organiser.data);
  const isGateOperator = Boolean(gate.data);
  return {
    isOrganiser,
    isGateOperator,
    isAttendee: isConnected && !isOrganiser && !isGateOperator,
    isLoading: enabled && (organiser.isLoading || gate.isLoading),
    error: organiser.error ?? gate.error,
  };
}
