"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount, usePublicClient } from "wagmi";
import { Button, Card, Spinner } from "@/components/ui";
import { useTx } from "@/hooks/useTx";
import { activeChainId } from "@/lib/wagmi";
import { deployment, isContractsDeployed, marketplaceAbi, marketplaceAddress, ticketAbi, ticketAddress } from "@/lib/contracts";
import { formatEth } from "@/lib/utils";

export function EarningsPanel() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: activeChainId });
  const qc = useQueryClient();
  const tx = useTx();
  const balances = useQuery({
    queryKey: ["earnings", activeChainId, address, deployment?.deployBlockNumber],
    enabled: Boolean(address && client && isContractsDeployed && ticketAddress && marketplaceAddress),
    queryFn: async () => {
      if (!address || !client || !ticketAddress || !marketplaceAddress) return { ticket: BigInt(0), resale: BigInt(0) };
      const [ticket, resale] = await Promise.all([
        client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "pendingWithdrawal", args: [address] }) as Promise<bigint>,
        client.readContract({ address: marketplaceAddress, abi: marketplaceAbi, functionName: "pendingWithdrawal", args: [address] }) as Promise<bigint>,
      ]);
      return { ticket, resale };
    }, staleTime: 5_000,
  });
  async function withdraw(contract: "ticket" | "marketplace") {
    try { await tx.execute({ contract, functionName: "withdraw" }); await balances.refetch(); await qc.invalidateQueries({ queryKey: ["earnings"] }); }
    catch { /* The transaction hook exposes the decoded reason. */ }
  }
  if (!address) return null;
  if (balances.isLoading) return <Card className="earnings-panel"><Spinner label="Loading pending earnings" /></Card>;
  return <Card className="earnings-panel"><div><p className="eyebrow">PENDING PAYOUTS</p><h2>Earnings</h2></div>
    <div className="earnings-row"><div><strong>Primary ticket sales</strong><span>{formatEth(balances.data?.ticket ?? BigInt(0))}</span></div><Button size="sm" variant="outline" disabled={!balances.data?.ticket || tx.status === "signing" || tx.status === "pending"} onClick={() => withdraw("ticket")}>Withdraw</Button></div>
    <div className="earnings-row"><div><strong>Resale proceeds and commission</strong><span>{formatEth(balances.data?.resale ?? BigInt(0))}</span></div><Button size="sm" variant="outline" disabled={!balances.data?.resale || tx.status === "signing" || tx.status === "pending"} onClick={() => withdraw("marketplace")}>Withdraw</Button></div>
    {tx.status === "signing" && <p className="muted-copy">Confirm withdrawal in your wallet…</p>}{tx.status === "pending" && <p className="muted-copy">Withdrawal transaction pending…</p>}{tx.status === "confirmed" && <p className="success-copy">Withdrawal confirmed.</p>}{tx.error && <p className="inline-error">{tx.error}</p>}
  </Card>;
}
