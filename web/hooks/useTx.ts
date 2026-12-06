"use client";

import { useCallback, useRef, useState } from "react";
import { usePublicClient, useWriteContract } from "wagmi";
import type { Address, Abi } from "viem";
import { contractErrorMessage } from "@/lib/errors";
import { activeChainId } from "@/lib/wagmi";
import { marketplaceAbi, marketplaceAddress, ticketAbi, ticketAddress } from "@/lib/contracts";

export type TxStatus = "idle" | "signing" | "pending" | "confirmed" | "failed";
export type ContractWrite = {
  contract: "ticket" | "marketplace";
  functionName: string;
  args?: readonly unknown[];
  value?: bigint;
};

export function useTx() {
  const [status, setStatus] = useState<TxStatus>("idle");
  const [hash, setHash] = useState<`0x${string}`>();
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const { writeContractAsync } = useWriteContract();
  const client = usePublicClient({ chainId: activeChainId });

  const execute = useCallback(async (request: ContractWrite) => {
    if (inFlight.current) throw new Error("A transaction is already in progress.");
    const address = (request.contract === "ticket" ? ticketAddress : marketplaceAddress) as Address | undefined;
    const abi = (request.contract === "ticket" ? ticketAbi : marketplaceAbi) as Abi;
    if (!address || !client) throw new Error("This contract is not deployed on the selected network.");
    inFlight.current = true;
    setStatus("signing"); setError(undefined); setHash(undefined);
    try {
      const txHash = await writeContractAsync({
        address, abi, functionName: request.functionName,
        args: request.args as never,
        value: request.value,
        chainId: activeChainId,
      } as Parameters<typeof writeContractAsync>[0]);
      setHash(txHash);
      setStatus("pending");
      const receipt = await client.waitForTransactionReceipt({ hash: txHash });
      if (receipt.status !== "success") throw new Error("The transaction reverted.");
      setStatus("confirmed");
      return receipt;
    } catch (cause) {
      const message = contractErrorMessage(cause);
      setStatus("failed"); setError(message);
      throw new Error(message, { cause });
    } finally {
      inFlight.current = false;
    }
  }, [client, writeContractAsync]);

  const reset = useCallback(() => { setStatus("idle"); setHash(undefined); setError(undefined); }, []);
  return { execute, status, hash, error, reset };
}
