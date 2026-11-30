# Manual browser checklist

## Start the local demo

Run `scripts/dev.sh anvil`, then in another VM terminal run `scripts/dev.sh all`. Start the site with `cd web && npm run dev`. Connect MetaMask to Anvil at `http://127.0.0.1:8545`, chain ID `31337`. Account 0 is organiser/admin, account 1 is gate operator, and accounts 2–4 are attendees.

## Attendee and marketplace

1. **Open Events and connect.** Visit `/`, select Connect wallet, and approve MetaMask. Expected: event cards and the Anvil badge appear.
2. **Open an event.** Select an event card. Expected: `/events/<id>` shows the event price, sold/supply progress, sales deadline, resale cap, and organiser commission.
3. **Buy a ticket.** Confirm the exact displayed amount in MetaMask. Expected: transaction signing and pending states appear, then purchase success and a link to the ticket; the sold count refreshes.
4. **List for resale.** In My Tickets, open an unredeemed ticket and choose List for resale. Enter a price between zero and the cap. Expected: the live seller payout and organiser commission preview match the entered amount. Confirm the ERC-721 approval, then confirm the marketplace listing. The ticket shows Listed.
5. **Cancel a listing.** From that ticket detail page choose Cancel listing and confirm. Expected: the listing disappears and the ticket shows Valid again.
6. **Buy a resale listing.** Connect a different attendee wallet, open `/marketplace`, and buy an active listing. Expected: the exact listed amount is sent, the listing closes, and the buyer sees the ticket in My Tickets.
7. **Withdraw.** On `/tickets`, inspect Earnings and withdraw a nonzero primary-sale or resale balance. Expected: the selected pending amount becomes zero after confirmation.
8. **Marketplace guards.** Try a seller's own listing, disconnect, or select another chain. Expected: Buy is disabled with a clear reason. A listing above cap is rejected before submission; stale listings are hidden after refresh.
9. **Purchase limits and sold out.** On a test event, buy up to the wallet limit or use a sold-out event. Expected: the wallet count or Sold out state explains why Buy is disabled.

## QR generation and scanner

10. **Generate an owner QR.** On an unredeemed ticket open Show QR. Select Generate QR and approve the EIP-712 signature in MetaMask. Expected: a QR, ticket/event name, and two-minute countdown appear.
11. **Reject the signature.** Refresh the QR and reject MetaMask's signature request. Expected: a friendly rejection message appears and no QR is shown.
12. **Refresh and copy.** Choose Refresh QR and approve; then choose Copy payload. Expected: a new nonce/signature is generated only after the click, and compact JSON is copied for fallback testing.
13. **Scan with the camera.** Connect account 1 (gate operator), open `/scanner`, allow camera access, and present an active QR. Expected: the scanner checks it, displays PENDING with a transaction hash, then shows green ENTRY APPROVED only after receipt confirmation.
14. **Paste fallback.** Paste the copied payload and choose Check payload. Expected: the same validation and redemption flow runs without a camera.
15. **Image upload fallback.** Upload a clear image of a QR. Expected: its payload is decoded and processed; an unreadable image shows a useful error.
16. **Duplicate scan.** After a successful scan, choose Scan next and present the same QR again. Expected: the contract result is ALREADY USED and the rejected counter increments.
17. **Expired QR.** Wait for a QR to expire or prepare an expired payload. Expected: EXPIRED appears with advice to ask the attendee to refresh the QR; no redeem transaction is sent.
18. **Non-operator account.** Connect attendee account 2 or 3 to `/scanner`. Expected: a Not authorised screen appears and camera/redeem controls are unavailable.
19. **Camera unavailable.** Deny permission, use an insecure non-localhost origin, or run a browser without `getUserMedia`. Expected: the page explains the camera limitation and leaves paste and image upload available.
20. **Session history.** Make approved and rejected scans. Expected: counters update after each result and the most recent 20 scans show time, ticket/event, and status.

MetaMask prompts, camera permission and physical camera behavior require a manual browser run. Automated validation is documented by `npm run lint`, `npm run build`, `npm run test:unit`, and `npm run e2e:local` from `web/`.
