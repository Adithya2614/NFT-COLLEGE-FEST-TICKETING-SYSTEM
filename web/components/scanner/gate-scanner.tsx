"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { BarcodeDetector, prepareZXingModule } from "barcode-detector/ponyfill";
import type { IDetectedBarcode, IScannerError } from "@yudiel/react-qr-scanner";
import { useAccount, useChainId, usePublicClient, useWriteContract } from "wagmi";
import { isAddress, type Address } from "viem";
import { AddressPill } from "@/components/ui/address-pill";
import { Badge, Button, Card, EmptyState, Spinner } from "@/components/ui";
import { useRoles } from "@/hooks/useRoles";
import { activeChainId, SEPOLIA_CHAIN_ID } from "@/lib/wagmi";
import { isContractsDeployed, ticketAbi, ticketAddress } from "@/lib/contracts";
import { decodeTicketPayload, type TicketPayload, TicketPayloadError } from "@/lib/ticket-payload";
import { contractErrorMessage } from "@/lib/errors";
import { shortAddress } from "@/lib/utils";

const CameraScanner = dynamic(() => import("@yudiel/react-qr-scanner").then((module) => module.Scanner), { ssr: false });
type Phase = "SCANNING" | "PARSING" | "CHECKING" | "INVALID" | "EXPIRED" | "ALREADY USED" | "NOT OWNER" | "WRONG EVENT" | "REPLAYED NONCE" | "READY" | "PENDING" | "CONFIRMED" | "FAILED";
type Result = { phase: Phase; message: string; tokenId?: bigint; eventName?: string; owner?: Address; hash?: `0x${string}`; time: string };
type ScanHistory = { id: number; time: string; result: Result };

const statusMessages: Record<number, { phase: Phase; message: string }> = {
  0: { phase: "READY", message: "Signature valid. Sending the ticket redemption transaction." },
  1: { phase: "INVALID", message: "The signature is invalid or the QR contents were changed." },
  2: { phase: "NOT OWNER", message: "The signer is not the current ticket owner." },
  3: { phase: "WRONG EVENT", message: "The signed event does not match this ticket." },
  4: { phase: "EXPIRED", message: "This QR has expired. Ask the attendee to refresh it." },
  5: { phase: "REPLAYED NONCE", message: "This QR nonce has already been used. Ask the attendee to refresh it." },
  6: { phase: "ALREADY USED", message: "This ticket has already been redeemed." },
};

function toTicket(payload: TicketPayload) {
  return { eventId: payload.eventId, tokenId: payload.tokenId, expiry: payload.expiry, nonce: payload.nonce };
}

export function GateScanner() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const roles = useRoles();
  const client = usePublicClient({ chainId: activeChainId });
  const { writeContractAsync } = useWriteContract();
  const [result, setResult] = useState<Result>({ phase: "SCANNING", message: "Ready to scan a ticket.", time: new Date().toLocaleTimeString() });
  const [payloadText, setPayloadText] = useState("");
  const [history, setHistory] = useState<ScanHistory[]>([]);
  const [approvedCount, setApprovedCount] = useState(0);
  const [rejectedCount, setRejectedCount] = useState(0);
  const [cameraError, setCameraError] = useState<string>();
  const [cooldown, setCooldown] = useState(false);
  const inFlight = useRef<string | undefined>(undefined);
  const historyId = useRef(0);
  const wrongNetwork = isConnected && chainId !== activeChainId;
  const cameraPaused = cooldown || result.phase !== "SCANNING" || !roles.isGateOperator || wrongNetwork;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!window.isSecureContext) setCameraError("Camera access requires HTTPS or localhost. Use the paste or image upload fallback here.");
      else if (!navigator.mediaDevices?.getUserMedia) setCameraError("This browser does not provide camera access. Use the paste or image upload fallback.");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function record(next: Result, approved = false) {
    setResult(next);
    historyId.current += 1;
    setHistory((items) => [{ id: historyId.current, time: next.time, result: next }, ...items].slice(0, 20));
    if (approved) setApprovedCount((count) => count + 1);
    else setRejectedCount((count) => count + 1);
  }

  async function processPayload(raw: string, retry = false) {
    if (!roles.isGateOperator || !client || !ticketAddress || wrongNetwork || inFlight.current === raw) return;
    if (!retry && (cooldown || result.phase !== "SCANNING")) return;
    inFlight.current = raw;
    setCooldown(true);
    const time = new Date().toLocaleTimeString();
    let context: Partial<Result> = {};
    try {
      setResult({ phase: "PARSING", message: "Checking payload format…", time });
      const payload = decodeTicketPayload(raw);
      context = { tokenId: payload.tokenId };
      setPayloadText(raw);
      setResult({ phase: "CHECKING", message: "Checking ticket ownership and signature on chain…", time, ...context });
      const [ownerEvent, status] = await Promise.all([
        client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "ticketStatus", args: [payload.tokenId] }) as Promise<[Address, bigint, boolean]>,
        client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "verifyTicket", args: [toTicket(payload), payload.signature] }) as Promise<number>,
      ]);
      const [owner, eventId] = ownerEvent;
      if (!isAddress(owner)) throw new Error("Ticket owner could not be read from the active chain.");
      const event = await client.readContract({ address: ticketAddress, abi: ticketAbi, functionName: "getEvent", args: [eventId] }) as unknown as { name: string };
      context = { tokenId: payload.tokenId, eventName: event.name, owner };
      const mapped = statusMessages[Number(status)] ?? { phase: "INVALID" as const, message: "The contract returned an unknown ticket status." };
      if (Number(status) !== 0) {
        record({ ...mapped, time, ...context });
        return;
      }
      const ready: Result = { phase: "READY", message: mapped.message, time, ...context };
      setResult(ready);
      const txHash = await writeContractAsync({
        address: ticketAddress,
        abi: ticketAbi,
        functionName: "redeem",
        args: [toTicket(payload), payload.signature],
        chainId: activeChainId,
      } as Parameters<typeof writeContractAsync>[0]);
      setResult({ phase: "PENDING", message: "Redemption submitted. Waiting for transaction confirmation…", time, ...context, hash: txHash });
      const receipt = await client.waitForTransactionReceipt({ hash: txHash, confirmations: activeChainId === SEPOLIA_CHAIN_ID ? 2 : 1 });
      if (receipt.status !== "success") throw new Error("Redemption transaction reverted before confirmation.");
      record({ phase: "CONFIRMED", message: "ENTRY APPROVED", time, ...context, hash: txHash }, true);
    } catch (cause) {
      const friendly = contractErrorMessage(cause);
      const expiredHint = /expired|InvalidTicket|reverted/i.test(friendly) ? " If the transaction landed after expiry, ask the attendee to refresh the QR." : "";
      record({ phase: "FAILED", message: `${friendly}${expiredHint}`, time, ...context });
    } finally {
      inFlight.current = undefined;
      window.setTimeout(() => setCooldown(false), 1_200);
    }
  }

  async function uploadImage(file?: File) {
    if (!file) return;
    try {
      await prepareZXingModule({ fireImmediately: true });
      const bitmap = await createImageBitmap(file);
      try {
        const detector = new BarcodeDetector({ formats: ["qr_code"] });
        const codes = await detector.detect(bitmap);
        if (!codes.length) throw new Error("No QR code was found in that image. Try a clearer image or paste the payload.");
        setPayloadText(codes[0].rawValue);
        await processPayload(codes[0].rawValue);
      } finally { bitmap.close(); }
    } catch (cause) {
      setCameraError(cause instanceof TicketPayloadError ? cause.message : (cause as Error).message || "Could not read a QR code from this image.");
    }
  }

  function scanNext() {
    setResult({ phase: "SCANNING", message: "Ready for the next ticket.", time: new Date().toLocaleTimeString() });
    setCameraError(undefined);
  }

  if (!isConnected || !roles.isGateOperator) return <main className="page-shell page-pad"><EmptyState title="Not authorised" description="Connect a wallet with the GATE_OPERATOR role to scan and redeem tickets." /></main>;
  if (!isContractsDeployed) return <main className="page-shell page-pad"><EmptyState title="Ticket contracts are not deployed" description="Deploy the local contracts before using the scanner." /></main>;

  const tone = result.phase === "CONFIRMED" ? "success" : ["PENDING", "READY", "CHECKING", "PARSING"].includes(result.phase) ? "warning" : result.phase === "SCANNING" ? "neutral" : "danger";
  const onScan = (codes: IDetectedBarcode[]) => { const raw = codes[0]?.rawValue; if (raw) void processPayload(raw); };
  const onCameraError = (error: IScannerError) => setCameraError(error.message || "Camera could not start. Check browser permissions or use a fallback.");

  return <main className="page-shell page-pad scanner-page">
    <p className="eyebrow">GATE OPERATOR</p><h1 className="page-title">Ticket scanner</h1>
    <p className="page-intro">Scan a guest QR and wait for on-chain confirmation before approving entry.</p>
    {wrongNetwork && <p className="inline-warning">Switch to the selected network ({activeChainId}) to redeem tickets.</p>}
    <div className="scanner-stats"><Card><span>Approved</span><strong>{approvedCount}</strong></Card><Card><span>Rejected</span><strong>{rejectedCount}</strong></Card></div>
    <div className="scanner-layout">
      <section className="scanner-controls">
        <Card className="camera-card"><div className="section-heading"><div><h2>Camera</h2><p>Allow camera access when your browser asks.</p></div><Badge tone={tone}>{result.phase}</Badge></div>
          {cameraError && <p className="inline-warning" role="status">{cameraError}</p>}
          <CameraScanner onScan={onScan} onError={onCameraError} constraints={{ facingMode: "environment" }} formats={["qr_code"]} paused={cameraPaused} allowMultiple={false} sound={false} />
          <p className="muted-copy">Camera scanning needs HTTPS or localhost. Use paste or image upload if camera permission is unavailable.</p>
        </Card>
        <Card className="fallback-card"><h2>Paste payload</h2><textarea className="scanner-input scanner-paste" value={payloadText} onChange={(event) => setPayloadText(event.target.value)} placeholder="Paste the copied ticket JSON here" aria-label="Ticket QR payload" /><Button variant="outline" disabled={!payloadText.trim() || cameraPaused} onClick={() => void processPayload(payloadText.trim())}>Check payload</Button>
          <label className="upload-label">Upload QR image<input type="file" accept="image/*" disabled={cameraPaused} onChange={(event) => void uploadImage(event.target.files?.[0])} /></label>
        </Card>
      </section>
      <section className="scanner-result-column">
        <Card className={`scan-result tone-${tone}`} aria-live="polite">
          <div className="section-heading"><div><p className="eyebrow">SCAN RESULT</p><h2>{result.phase === "CONFIRMED" ? "ENTRY APPROVED" : result.phase}</h2></div><Badge tone={tone}>{result.phase}</Badge></div>
          {["PARSING", "CHECKING", "PENDING"].includes(result.phase) && <Spinner label={result.message} />}
          <p>{result.message}</p>
          {result.eventName && <div className="scan-facts"><div><span>Event</span><strong>{result.eventName}</strong></div><div><span>Ticket</span><strong>#{result.tokenId?.toString()}</strong></div><div><span>Owner</span>{result.owner && <AddressPill address={result.owner} />}</div></div>}
          {result.hash && <p className="scan-hash">Transaction <code>{result.hash}</code></p>}
          {result.phase !== "SCANNING" && result.phase !== "PENDING" && result.phase !== "READY" && <Button onClick={result.phase === "FAILED" ? () => void processPayload(payloadText, true) : scanNext}>{result.phase === "FAILED" ? "Try again" : "Scan next"}</Button>}
        </Card>
        <Card className="history-card"><div className="section-heading"><div><h2>Session history</h2><p>Most recent 20 scans</p></div></div>
          {!history.length ? <p className="muted-copy">No scans yet.</p> : <ul>{history.map((entry) => <li key={entry.id}><time>{entry.time}</time><span>#{entry.result.tokenId?.toString() ?? "—"} · {entry.result.eventName ?? "Unidentified ticket"}</span><Badge tone={entry.result.phase === "CONFIRMED" ? "success" : "danger"}>{entry.result.phase}</Badge></li>)}</ul>}
        </Card>
      </section>
    </div>
    <span className="sr-only">Gate operator {shortAddress(address)}</span>
  </main>;
}
