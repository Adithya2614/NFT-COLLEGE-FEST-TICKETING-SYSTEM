"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { bytesToHex, type Address } from "viem";
import { useAccount, useChainId, usePublicClient, useSignTypedData } from "wagmi";
import { Button, Card, EmptyState, Spinner } from "@/components/ui";
import { useTicket } from "@/hooks/useTicket";
import { activeChainId } from "@/lib/wagmi";
import { isContractsDeployed, ticketAddress } from "@/lib/contracts";
import { encodeTicketPayload } from "@/lib/ticket-payload";
import { contractErrorMessage } from "@/lib/errors";

type SignedTicket = { payload: string; expiry: number; clockOrigin: number; wallOrigin: number };

export function TicketQr({ tokenId: id }: { tokenId: string }) {
  const tokenId = /^\d+$/.test(id) ? BigInt(id) : undefined;
  const { data: ticket, isLoading, error } = useTicket(tokenId);
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const client = usePublicClient({ chainId: activeChainId });
  const signing = useSignTypedData();
  const [signed, setSigned] = useState<SignedTicket>();
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [message, setMessage] = useState<string>();
  const [copied, setCopied] = useState(false);
  const isOwner = Boolean(address && ticket && address.toLowerCase() === ticket.owner.toLowerCase());
  const wrongNetwork = isConnected && chainId !== activeChainId;
  const countdownNow = signed ? Math.max(now, signed.clockOrigin + (now - signed.wallOrigin)) : now;
  const secondsLeft = signed ? Math.max(0, signed.expiry - countdownNow) : 0;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 500);
    return () => window.clearInterval(timer);
  }, []);

  async function createQr() {
    setMessage(undefined); setCopied(false);
    if (!ticket || !client || !ticketAddress || !address || !isOwner || wrongNetwork) return;
    try {
      const latest = await client.getBlock({ blockTag: "latest" });
      // Anvil's latest block can have an old timestamp until another transaction is mined.
      const wallOrigin = Math.floor(Date.now() / 1000);
      const clockOrigin = Math.max(wallOrigin, Number(latest.timestamp));
      const expiry = clockOrigin + 120;
      const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
      const signature = await signing.signTypedDataAsync({
        domain: { name: "Afterglow Fest Ticket", version: "1", chainId: activeChainId, verifyingContract: ticketAddress },
        primaryType: "Ticket",
        types: { Ticket: [
          { name: "eventId", type: "uint256" },
          { name: "tokenId", type: "uint256" },
          { name: "expiry", type: "uint64" },
          { name: "nonce", type: "bytes32" },
        ] },
        message: { eventId: ticket.eventId, tokenId: ticket.tokenId, expiry: BigInt(expiry), nonce },
      });
      const payload = encodeTicketPayload({ eventId: ticket.eventId, tokenId: ticket.tokenId, expiry: BigInt(expiry), nonce, signature });
      setSigned({ payload, expiry, clockOrigin, wallOrigin });
    } catch (cause) {
      setMessage(contractErrorMessage(cause));
    }
  }

  async function copyPayload() {
    if (!signed) return;
    try { await navigator.clipboard.writeText(signed.payload); setCopied(true); }
    catch { setMessage("Clipboard access is unavailable. You can select and copy the payload below."); }
  }

  if (!tokenId) return <main className="page-shell page-pad"><EmptyState title="Invalid ticket number" description="Use a numeric token id." /></main>;
  if (!isContractsDeployed) return <main className="page-shell page-pad"><EmptyState title="Ticket contracts are not deployed" description="Deploy the local contracts before generating a QR ticket." /></main>;
  if (isLoading) return <main className="page-shell page-pad"><Spinner label="Loading ticket" /></main>;
  if (error || !ticket) return <main className="page-shell page-pad"><EmptyState title="Ticket not found" description="Check the token id and selected network." /></main>;
  if (!isConnected || !isOwner) return <main className="page-shell page-pad"><EmptyState title="Owner wallet required" description="Only the current ticket owner can create a gate QR." action={<Link className="ui-button button-outline button-md" href={`/tickets/${tokenId}`}>Back to ticket</Link>} /></main>;
  if (ticket.redeemed) return <main className="page-shell page-pad"><EmptyState title="This ticket has already been redeemed" description="Redeemed tickets cannot be used for entry again." /></main>;

  return <main className="page-shell page-pad qr-page">
    <Link href={`/tickets/${tokenId}`} className="back-link">← Ticket details</Link>
    <p className="eyebrow">GATE ENTRY PASS</p><h1 className="page-title">{ticket.event.name}</h1>
    <p className="page-intro">Ticket #{tokenId.toString()} · Owner <span className="mono-address">{address as Address}</span></p>
    {wrongNetwork && <p className="inline-warning">Switch to the selected network before signing.</p>}
    <Card className="qr-card">
      {!signed ? <div className="qr-empty"><p>Your gate QR expires after two minutes. Generate it when you reach the entrance.</p><Button disabled={wrongNetwork || signing.isPending} onClick={createQr}>{signing.isPending ? "Waiting for wallet signature…" : "Generate QR"}</Button></div> : <>
        <div className="qr-code-wrap"><QRCodeSVG value={signed.payload} size={300} level="M" marginSize={4} title={`Entry QR for ticket ${tokenId}`} />{secondsLeft === 0 && <div className="qr-expired" role="status"><strong>Expired</strong><span>Generate a fresh signature to continue.</span></div>}</div>
        <div className="qr-countdown" aria-live="polite">{secondsLeft > 0 ? `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}` : "Expired"}</div>
        <p className="muted-copy">This QR is valid for up to 120 seconds and can be redeemed once.</p>
        <div className="qr-actions"><Button variant="outline" onClick={createQr} disabled={wrongNetwork || signing.isPending}>{signing.isPending ? "Waiting for wallet…" : "Refresh QR"}</Button><Button variant="ghost" onClick={copyPayload}>{copied ? "Copied" : "Copy payload"}</Button></div>
        <details className="payload-details"><summary>Show compact payload</summary><textarea readOnly value={signed.payload} aria-label="QR payload" /></details>
      </>}
      {message && <p className="inline-error" role="alert">{message}</p>}
    </Card>
  </main>;
}
