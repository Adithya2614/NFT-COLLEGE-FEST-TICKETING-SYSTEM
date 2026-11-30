"use client";

import { useAccount, useConnect, useDisconnect } from "wagmi";
import { Button } from "@/components/ui";
import { shortAddress } from "@/lib/utils";

export function ConnectButton() {
  const account = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const connector = connectors[0];

  if (account.isConnected && account.address) {
    return <Button variant="outline" onClick={() => disconnect()}>{shortAddress(account.address)} · Disconnect</Button>;
  }
  return (
    <Button disabled={!connector || isPending} onClick={() => connector && connect({ connector })}>
      {isPending ? "Connecting…" : "Connect wallet"}
    </Button>
  );
}
