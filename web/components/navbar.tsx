"use client";

import Link from "next/link";
import { useAccount, useChainId, useSwitchChain } from "wagmi";
import { activeChainId, chains } from "@/lib/wagmi";
import { useRoles } from "@/hooks/useRoles";
import { ConnectButton } from "@/components/connect-button";
import { Badge, Button } from "@/components/ui";

const links = [
  { href: "/", label: "Events" },
  { href: "/tickets", label: "My Tickets" },
  { href: "/marketplace", label: "Marketplace" },
] as const;

export function Navbar() {
  const account = useAccount();
  const chainId = useChainId();
  const { switchChain, isPending } = useSwitchChain();
  const roles = useRoles();
  const wrongNetwork = account.isConnected && chainId !== activeChainId;
  const activeName = chains.find((chain) => chain.id === activeChainId)?.name ?? "Unknown network";

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <Link className="brand" href="/">AFTERGLOW<span>.</span></Link>
          <nav className="main-nav" aria-label="Main navigation">
            {links.map((link) => <Link href={link.href} key={link.href}>{link.label}</Link>)}
            {roles.isGateOperator && <Link href="/scanner">Scanner</Link>}
            {roles.isOrganiser && <Link href="/dashboard">Dashboard</Link>}
          </nav>
          <div className="wallet-controls">
            <Badge tone={chainId === activeChainId ? "success" : "warning"}>{activeName}</Badge>
            <ConnectButton />
          </div>
        </div>
        {wrongNetwork && (
          <div className="network-banner" role="status">
            <span>Wrong network. Switch to {activeName} to use Afterglow.</span>
            <Button size="sm" variant="outline" disabled={isPending} onClick={() => switchChain({ chainId: activeChainId })}>
              {isPending ? "Switching…" : "Switch network"}
            </Button>
          </div>
        )}
      </header>
    </>
  );
}
