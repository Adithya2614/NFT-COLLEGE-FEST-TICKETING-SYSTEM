import { describe, expect, it } from "vitest";
import { decodeTicketPayload, encodeTicketPayload, TicketPayloadError } from "./ticket-payload";

const nonce = `0x${"ab".repeat(32)}` as const;
const signature = `0x${"cd".repeat(65)}` as const;
const validJson = JSON.stringify({ v: 1, e: 2, t: 43, x: 1_800_000_000, n: nonce, s: signature });

describe("ticket QR payload", () => {
  it("encodes and decodes the compact payload with bigint contract values", () => {
    const encoded = encodeTicketPayload({ eventId: BigInt(2), tokenId: BigInt(43), expiry: BigInt(1_800_000_000), nonce, signature });
    expect(JSON.parse(encoded)).toEqual({ v: 1, e: 2, t: 43, x: 1_800_000_000, n: nonce, s: signature });
    expect(decodeTicketPayload(encoded)).toEqual({ eventId: BigInt(2), tokenId: BigInt(43), expiry: BigInt(1_800_000_000), nonce, signature });
  });

  it("rejects missing fields", () => {
    expect(() => decodeTicketPayload(JSON.stringify({ v: 1, e: 2, t: 43, x: 100, n: nonce }))).toThrow(TicketPayloadError);
  });

  it("rejects malformed nonce and signature hex lengths", () => {
    expect(() => decodeTicketPayload(validJson.replace(nonce, "0x1234"))).toThrow(/32-byte/);
    expect(() => decodeTicketPayload(validJson.replace(signature, "0x1234"))).toThrow(/65-byte/);
  });

  it("rejects wrong field types", () => {
    expect(() => decodeTicketPayload(validJson.replace('"e":2', '"e":"2"'))).toThrow(/safe integer/);
    expect(() => decodeTicketPayload(validJson.replace('"v":1', '"v":"1"'))).toThrow(/version/);
  });

  it("rejects unsafe and oversized numbers", () => {
    expect(() => decodeTicketPayload(validJson.replace('"t":43', '"t":9007199254740992'))).toThrow(/safe integer/);
    expect(() => decodeTicketPayload(validJson.replace('"x":1800000000', '"x":18446744073709551616'))).toThrow(/safe integer/);
    expect(() => decodeTicketPayload(`${validJson}${" ".repeat(1025)}`)).toThrow(/too large/);
  });
});
