"use client";

import { useState } from "react";
import { parseEther } from "viem";
import { useAccount, useChainId, usePublicClient } from "wagmi";
import { Button, Card } from "@/components/ui";
import { useTx } from "@/hooks/useTx";
import { activeChainId } from "@/lib/wagmi";
import { marketplaceAddress, ticketAbi, ticketAddress } from "@/lib/contracts";
import { formatEth } from "@/lib/utils";

export function ListTicketForm({ tokenId, faceValue, resaleCapBps, commissionBps, onListed }: { tokenId: bigint; faceValue: bigint; resaleCapBps: number; commissionBps: number; onListed: () => void }) {
  const [priceInput, setPriceInput] = useState("");
  const [localError, setLocalError] = useState<string>();
  const [step, setStep] = useState<"approve" | "list">("approve");
  const tx = useTx();
  const { address } = useAccount();
  const chainId = useChainId();
  const client = usePublicClient({ chainId: activeChainId });
  const cap = faceValue * BigInt(resaleCapBps) / BigInt(10_000);
  let price = BigInt(0);
  try { if (priceInput) price = parseEther(priceInput); } catch { /* Input validation below. */ }
  const priceValid = price > BigInt(0) && price <= cap;
  const commission = price * BigInt(commissionBps) / BigInt(10_000);

  async function list() {
    setLocalError(undefined);
    if (!priceValid) { setLocalError("Enter a price greater than zero and no higher than the resale cap."); return; }
    if (!client || !address || !ticketAddress || !marketplaceAddress || chainId !== activeChainId) { setLocalError("Connect the owner wallet to the selected network."); return; }
    try {
      const [approved, approvedForAll] = await Promise.all([
        client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "getApproved", args: [tokenId] }) as Promise<`0x${string}`>,
        client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "isApprovedForAll", args: [address, marketplaceAddress] }) as Promise<boolean>,
      ]);
      if (approved.toLowerCase() !== marketplaceAddress.toLowerCase() && !approvedForAll) {
        setStep("approve");
        await tx.execute({ contract: "ticket", functionName: "approve", args: [marketplaceAddress, tokenId] });
      }
      setStep("list");
      await tx.execute({ contract: "marketplace", functionName: "list", args: [tokenId, price] });
      onListed();
    } catch (cause) {
      setLocalError((cause as Error).message);
    }
  }

  return <Card className="list-form">
    <p className="eyebrow">SELL THIS TICKET</p>
    <h2>List for resale</h2>
    <div className="listing-facts"><div><span>Face value</span><strong>{formatEth(faceValue)}</strong></div><div><span>Maximum price</span><strong>{formatEth(cap)}</strong></div><div><span>Organiser commission</span><strong>{(commissionBps / 100).toFixed(2)}%</strong></div></div>
    <label className="form-label">Price in ETH<input inputMode="decimal" placeholder="0.025" value={priceInput} onChange={(event) => setPriceInput(event.target.value)} aria-describedby="price-help" /></label>
    <p id="price-help" className="muted-copy">{priceValid ? `You receive ${formatEth(price - commission)} · Organiser commission ${formatEth(commission)}` : `Price must be greater than 0 and at most ${formatEth(cap)}.`}</p>
    <Button disabled={!priceValid || tx.status === "signing" || tx.status === "pending"} onClick={list}>{tx.status === "signing" ? `Approve step: confirm in wallet…` : tx.status === "pending" ? `${step === "approve" ? "Approval" : "Listing"} transaction pending…` : "Approve and list"}</Button>
    {tx.hash && <p className="muted-copy">{step === "approve" ? "Approval" : "Listing"} transaction: <code>{tx.hash}</code></p>}
    {localError && <p className="inline-error">{localError}</p>}
    {tx.status === "confirmed" && <p className="success-copy">Listing transaction confirmed.</p>}
  </Card>;
}
