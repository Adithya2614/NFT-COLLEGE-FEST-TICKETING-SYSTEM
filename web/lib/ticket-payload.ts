export type TicketPayloadJson = {
  v: 1;
  e: number;
  t: number;
  x: number;
  n: `0x${string}`;
  s: `0x${string}`;
};

export type TicketPayload = {
  eventId: bigint;
  tokenId: bigint;
  expiry: bigint;
  nonce: `0x${string}`;
  signature: `0x${string}`;
};

export class TicketPayloadError extends Error {
  constructor(message: string) { super(message); this.name = "TicketPayloadError"; }
}

const MAX_PAYLOAD_LENGTH = 1024;
const UINT64_MAX = (BigInt(1) << BigInt(64)) - BigInt(1);
const HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;
const SIGNATURE_PATTERN = /^0x[0-9a-fA-F]{130}$/;
const REQUIRED_KEYS = ["v", "e", "t", "x", "n", "s"];

function validateNumber(value: unknown, label: string, max: bigint = BigInt(Number.MAX_SAFE_INTEGER)): bigint {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new TicketPayloadError(`${label} must be a positive safe integer.`);
  }
  const parsed = BigInt(value);
  if (parsed > max) throw new TicketPayloadError(`${label} is outside the supported range.`);
  return parsed;
}

export function decodeTicketPayload(raw: string): TicketPayload {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_PAYLOAD_LENGTH) {
    throw new TicketPayloadError("Payload is empty or too large.");
  }
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new TicketPayloadError("Payload is not valid JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TicketPayloadError("Payload must be a JSON object.");
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== REQUIRED_KEYS.length || REQUIRED_KEYS.some((key) => !(key in record))) {
    throw new TicketPayloadError("Payload must contain exactly v, e, t, x, n, and s fields.");
  }
  if (record.v !== 1) throw new TicketPayloadError("Payload version is not supported.");
  const eventId = validateNumber(record.e, "Event id");
  const tokenId = validateNumber(record.t, "Token id");
  const expiry = validateNumber(record.x, "Expiry", UINT64_MAX);
  if (typeof record.n !== "string" || !HASH_PATTERN.test(record.n)) throw new TicketPayloadError("Nonce must be a 32-byte hex value.");
  if (typeof record.s !== "string" || !SIGNATURE_PATTERN.test(record.s)) throw new TicketPayloadError("Signature must be a 65-byte hex value.");
  return { eventId, tokenId, expiry, nonce: record.n as `0x${string}`, signature: record.s as `0x${string}` };
}

export function encodeTicketPayload(payload: TicketPayload): string {
  const eventId = validateNumber(Number(payload.eventId), "Event id");
  const tokenId = validateNumber(Number(payload.tokenId), "Token id");
  const expiry = validateNumber(Number(payload.expiry), "Expiry", UINT64_MAX);
  if (BigInt(Number(payload.eventId)) !== payload.eventId || BigInt(Number(payload.tokenId)) !== payload.tokenId || BigInt(Number(payload.expiry)) !== payload.expiry) {
    throw new TicketPayloadError("Ticket fields exceed the safe JSON integer range.");
  }
  if (!HASH_PATTERN.test(payload.nonce)) throw new TicketPayloadError("Nonce must be a 32-byte hex value.");
  if (!SIGNATURE_PATTERN.test(payload.signature)) throw new TicketPayloadError("Signature must be a 65-byte hex value.");
  const json: TicketPayloadJson = { v: 1, e: Number(eventId), t: Number(tokenId), x: Number(expiry), n: payload.nonce, s: payload.signature };
  return JSON.stringify(json);
}
