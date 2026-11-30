# Attendee flow: manual browser checklist

Run Anvil, deploy/seed with `scripts/dev.sh all`, start `npm run dev` from `web/`, and connect MetaMask to the Anvil network (`http://127.0.0.1:8545`, chain ID `31337`). Use attendee account 2 or another funded local account.

1. **Open Events and connect.** Visit `/`, select Connect wallet, and approve MetaMask. Expected: event cards load from the TicketNFT contract; the account address and Anvil badge appear in the header.
2. **Open an event.** Select an event card. Expected: `/events/<id>` shows the event price, sold/supply progress, sales deadline, resale cap, and organiser commission.
3. **Buy a ticket.** Press Buy ticket and confirm the exact displayed amount in MetaMask. Expected: the transaction enters signing/pending states, then a success toast appears and a link to the newly minted ticket is shown. The event sold count refreshes.
4. **See the ticket.** Open My Tickets and select the new ticket. Expected: the pass appears with a Valid badge, owner, event details, and price. “List for resale” and “Show QR” are visible but disabled with Phase 7/8 tooltips.
5. **Sold-out behaviour.** On a test event whose `sold == maxSupply`, open the detail page. Expected: Sold out badge, disabled Buy button, and the reason “This event has sold out.”
6. **Wrong-network behaviour.** Change MetaMask to another chain while the site is open. Expected: a wrong-network banner appears; clicking “Switch network” asks MetaMask to return to the configured chain; Buy stays disabled until the wallet is on that chain.
7. **Wallet purchase limit.** Buy until the connected wallet has four tickets for the same event, then open that event again. Expected: the wallet count shows `4 / 4`, Buy is disabled, and the page explains that the wallet has reached its purchase limit.

The automated smoke check covers HTTP responses only. MetaMask connection prompts, chain switching, transaction approval, and the attendee-visible wallet states require this manual browser run.
