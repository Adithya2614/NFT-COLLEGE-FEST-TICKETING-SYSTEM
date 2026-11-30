"use client";

import type { Address } from "viem";
import { shortAddress } from "@/lib/utils";

export function AddressPill({ address }: { address: Address | string }) {
  return <button type="button" className="address-pill" title="Copy address" onClick={() => void navigator.clipboard?.writeText(address)}>{shortAddress(address)} <span aria-hidden="true">⧉</span></button>;
}
