# Frozen contract interface (Phase 3)

## TicketNFT

### Application functions and public getters

- `constructor(address initialOrganiser)`
- `createEvent(string,uint256,uint256,uint256,uint16,uint16,address) returns (uint256 eventId)`
- `setMarketplace(address)` (one time; admin only)
- `buyTicket(uint256 eventId) payable returns (uint256 tokenId)`
- `getEvent(uint256) view returns (EventInfo)`
- `eventStats(uint256) view returns (uint256 sold,uint256 redeemed)`
- `ticketStatus(uint256) view returns (address owner,uint256 eventId,bool redeemed)`
- `verifyTicket(Ticket,bytes) view returns (TicketStatus)`
- `redeem(Ticket,bytes)` (gate operator only)
- `grantGateOperator(address)` / `revokeGateOperator(address)` (organiser only)
- `withdraw()` (pull payment)
- Public getters: `DEFAULT_ADMIN_ROLE`, `ORGANISER_ROLE`, `GATE_OPERATOR_ROLE`, `BPS_DENOMINATOR`, `MAX_TICKETS_PER_WALLET`, `TICKET_TYPEHASH`, `nextEventId`, `nextTokenId`, `marketplace`, `ticketEventId`, `walletPurchases`, `isRedeemed`, `usedNonce`, `pendingWithdrawal`.
- Inherited ERC-721/enumerable/royalty/access-control interface: `balanceOf`, `ownerOf`, `safeTransferFrom`, `transferFrom`, `approve`, `setApprovalForAll`, `getApproved`, `isApprovedForAll`, `totalSupply`, `tokenByIndex`, `tokenOfOwnerByIndex`, `supportsInterface`, `royaltyInfo`, `hasRole`, `getRoleAdmin`, `grantRole`, `revokeRole`, `renounceRole`.

### Events

`EventCreated`, `TicketPurchased`, `OperatorGranted`, `OperatorRevoked`, `Withdrawn`, `TicketRedeemed`; inherited `Transfer`, `Approval`, `ApprovalForAll`, and `RoleGranted`, `RoleRevoked`, `RoleAdminChanged`.

### Errors

`InvalidAddress`, `InvalidEvent`, `InvalidEventParameters`, `SalesClosed`, `SoldOut`, `WalletLimitReached`, `IncorrectPayment(uint256 expected,uint256 received)`, `DirectTransferDisabled`, `RedeemedTicketLocked`, `MarketplaceAlreadySet`, `OnlyMarketplace`, `NothingToWithdraw`, `WithdrawalFailed`, `InvalidTicket(TicketStatus)`; inherited OpenZeppelin ERC-721 and access-control errors.

## ResaleMarketplace

Functions: `constructor(address ticketAddress)`, `list(uint256 tokenId,uint256 price)`, `cancel(uint256 tokenId)`, `buy(uint256 tokenId) payable`, `withdraw()`, getters `ticket`, `listings`, `pendingWithdrawal`.

Events: `Listed`, `ListingCancelled`, `Sold`, `Withdrawn`.

Errors: `InvalidAddress`, `NotTicketOwner`, `NotApproved`, `InvalidPrice`, `PriceAboveCap(uint256 cap,uint256 requested)`, `TicketRedeemed`, `NoActiveListing`, `IncorrectPayment(uint256 expected,uint256 received)`, `StaleListing`, `NothingToWithdraw`, `WithdrawalFailed`.

## Roles

- `DEFAULT_ADMIN_ROLE`: deployment administrator; initial organiser receives it and wires the marketplace once.
- `ORGANISER_ROLE`: create events and grant/revoke gate operators.
- `GATE_OPERATOR_ROLE`: scan and redeem tickets.

## QR typed data

- EIP-712 domain name: `Afterglow Fest Ticket`
- EIP-712 domain version: `1`
- Domain fields (standard OpenZeppelin EIP712): `name`, `version`, `chainId`, `verifyingContract`
- Exact struct: `Ticket(uint256 eventId,uint256 tokenId,uint64 expiry,bytes32 nonce)`
- Typehash: `0xe2a665099a6d088f66d82d448e1e06dccad6f8a50742b327acedca559d15c7c3`
- `eventId` and `tokenId` are `uint256`; `expiry` is Unix seconds as `uint64`; `nonce` is a fresh 32-byte value. The current owner signs the typed data. Scanner status order is encoded in `TicketStatus`: `VALID`, `INVALID_SIGNATURE`, `NOT_OWNER`, `WRONG_EVENT`, `EXPIRED`, `NONCE_USED`, `ALREADY_REDEEMED`.

Redemption is the permanent replay barrier: after use, the ticket's redeemed state blocks another redemption and all transfers. Expiry limits the signature lifetime, and the signer/nonce mapping provides additional single-use tracking. A screenshot of a valid QR can still be presented and redeemed by its first user until expiry; QR signatures do not stop copying before first redemption.
