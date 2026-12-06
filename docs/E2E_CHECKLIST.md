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

## Organiser dashboard

21. **Open the dashboard disconnected.** Visit `/dashboard` without connecting. Expected: a Connect wallet message and connect button appear; no contract read error is shown.
22. **Check organiser access.** Connect account 0. Expected: wallet, chain and Organiser badges, event selector, KPI cards, event table, sales chart, resale activity, check-in feed, operator list, ticket lookup and pending withdrawals load. Account 2 instead sees Not authorised.
23. **Create an event.** Enter a name, positive supply, price, future deadline, resale cap, commission and organiser address. Submit and confirm in MetaMask. Expected: validation blocks malformed values; after confirmation the event appears and selector/KPIs refresh.
24. **Manage an operator.** Grant account 1, then revoke it. Expected: pending and confirmed states appear and the list follows OperatorGranted/OperatorRevoked plus current `hasRole` state.
25. **Inspect data and withdrawals.** Select one event, compare sold/supply and attendance with event details, search for a token ID, and withdraw a nonzero organiser balance. Expected: the selected event filters panels, ticket lookup shows owner/status/listing, and pending amount reaches zero after receipt.
26. **Test RPC retry/live updates.** Temporarily stop Anvil or block its RPC, then restore it; make a purchase or redemption while the dashboard is open. Expected: a retry state appears during the outage and the panels/feed update without a page refresh after recovery.

## Demo Day script (about 8 minutes)

Use organiser laptop (MetaMask account 0), attendee phone A (account 2), attendee phone B (account 3), and gate tablet (account 1). Connect all devices to Anvil chain 31337, or use Sepolia after deployment. Keep `/dashboard` open on the organiser laptop.

1. **(0:00–1:00) Start and orient.** Organiser opens `/` and `/dashboard`. Expected: event cards and dashboard load. If RPC fails, restart Anvil and run `scripts/dev.sh all`; if using Sepolia, check the network badge and deployment addresses.
2. **(1:00–2:00) Create event.** Organiser creates a small demo event with a future deadline, e.g. 0.02 ETH, supply 10, 150% resale cap, 10% commission. Expected: wallet confirms and dashboard event table updates. Fallback: select the pre-seeded Aurora Nights event.
3. **(2:00–3:00) Primary purchase.** Attendee A opens the event and buys one ticket. Expected: MetaMask shows exactly 0.02 ETH, then the ticket appears in My Tickets and sold KPI increments. Fallback: use pre-seeded ticket #1.
4. **(3:00–4:00) List at cap.** Attendee A opens ticket details and lists at 0.03 ETH (150% of face value). Expected: approval then listing confirmations; seller/commission preview is 0.027/0.003 ETH.
5. **(4:00–5:00) Secondary purchase.** Attendee B buys that listing. Expected: exactly 0.03 ETH is sent, ticket ownership changes to B, seller proceeds and organiser commission accrue, and resale KPI updates.
6. **(5:00–6:30) QR entry.** Attendee B generates a fresh QR by signing in MetaMask. Gate tablet scans it with account 1. Expected: PENDING with hash appears, followed by ENTRY APPROVED after confirmation; dashboard checked-in count and feed update.
7. **(6:30–7:15) Duplicate rejection.** Gate selects Scan next and presents the same QR. Expected: ALREADY USED and rejected count increments; no second entry is approved.
8. **(7:15–8:00) Expiry and dashboard close.** Attendee B refreshes a QR, wait until expiry or use a prepared expired payload, then gate checks it. Expected: EXPIRED appears and no redeem transaction is sent. Organiser shows final sold, revenue, resale, commission and attendance totals.

If the camera fails, paste the copied QR payload into the scanner. If wallet prompts or RPC are unavailable, narrate the pre-seeded Anvil flow and use `scripts/make-qr-payload.ts` for a local payload; do not claim a Sepolia transaction without its receipt.
