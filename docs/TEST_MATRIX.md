# Contract test matrix

| Required case | Test (`file::function`) | Evidence |
|---|---|---|
| Valid redemption | `contracts/test/TicketNFT.t.sol::testValidRedeemAndSecondCallReverts` | Owner-signed EIP-712 ticket is redeemed and event counts update. |
| Invalid signature | `contracts/test/TicketNFT.t.sol::testRedeemRejectsNonOperatorAndInvalidSignerAndExpiry` | Malformed signature returns `INVALID_SIGNATURE` and redeem reverts. |
| Signature by a non-owner | `contracts/test/TicketNFT.t.sol::testNonOwnerSignatureIsRejected` | A different key's signature is rejected by redeem. |
| Expired QR (`vm.warp`) | `contracts/test/TicketNFT.t.sol::testRedeemRejectsNonOperatorAndInvalidSignerAndExpiry` | Time advances beyond the signed expiry. |
| Wrong `tokenId` | `contracts/test/TicketNFT.t.sol::testWrongEventAndWrongTokenAndRevokedOperatorAndNonceReuse` | Verification returns `NOT_OWNER` for an unowned token ID. |
| Wrong `eventId` | `contracts/test/TicketNFT.t.sol::testWrongEventAndWrongTokenAndRevokedOperatorAndNonceReuse` | Verification returns `WRONG_EVENT`. |
| Nonce reuse | `contracts/test/TicketNFT.t.sol::testVerifyTicketReturnsEveryStatus` | After consuming a nonce, verification returns `NONCE_USED`. |
| Already redeemed | `contracts/test/TicketNFT.t.sol::testVerifyTicketReturnsEveryStatus` | A new nonce for the redeemed ticket returns `ALREADY_REDEEMED`. |
| Redeem by non-operator | `contracts/test/TicketNFT.t.sol::testRedeemRejectsNonOperatorAndInvalidSignerAndExpiry` | An attendee's redeem call reverts. |
| Revoked operator | `contracts/test/TicketNFT.t.sol::testWrongEventAndWrongTokenAndRevokedOperatorAndNonceReuse` | Revoked gate operator cannot redeem; regrant allows the follow-up redemption. |
| Existing listing cannot sell after redemption | `contracts/test/TicketNFT.t.sol::testRedemptionLocksExistingListingAndResale` | Listing is created first; buyer's subsequent `buy` reverts with `TicketRedeemed`. |
| Previous owner's QR after resale | `contracts/test/TicketNFT.t.sol::testOldOwnersSignatureInvalidAfterResale` | Owner changes through marketplace; previous owner's signature returns `INVALID_SIGNATURE`. |
| Same ticket redeemed twice | `contracts/test/TicketNFT.t.sol::testValidRedeemAndSecondCallReverts` | Second call reverts with `NONCE_USED`. |
| `verifyTicket` returns all seven statuses | `contracts/test/TicketNFT.t.sol::testVerifyTicketReturnsEveryStatus` | Asserts `VALID`, `INVALID_SIGNATURE`, `NOT_OWNER`, `WRONG_EVENT`, `EXPIRED`, `NONCE_USED`, and `ALREADY_REDEEMED`. |
| Direct transfer of redeemed ticket | `contracts/test/TicketNFT.t.sol::testRedeemedTicketCannotBeTransferredDirectly` | `transferFrom` reverts with `RedeemedTicketLocked`. |
| Ticket withdrawal twice | `contracts/test/TicketNFT.t.sol::testTicketWithdrawTwiceReverts` | Second withdrawal reverts with `NothingToWithdraw`. |
| Marketplace withdrawal twice | `contracts/test/ResaleMarketplace.t.sol::testSellerCanWithdrawResaleProceeds` | Second withdrawal reverts with `NothingToWithdraw`. |
| Reentrancy through TicketNFT mint receiver | `contracts/test/TicketNFT.t.sol::testReentrantMintReceiverIsBlocked` | Malicious ERC-721 receiver's nested purchase is blocked. |
| Reentrancy through marketplace safe-transfer receiver | `contracts/test/ResaleMarketplace.t.sol::testReentrantBuyDuringSafeTransferIsRejected` | Malicious buyer's nested purchase is blocked. |
| Gas snapshot for redemption | `contracts/test/TicketNFT.t.sol::testRedeemGasSnapshot` | Foundry snapshot label `TicketNFT.redeem`. |
