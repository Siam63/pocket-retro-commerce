# UAT bug log

Newest first. One entry per bug: date, what shoppers saw, cause, fix or status. This repository is
public, so never record customer details, credentials or unpatched security problems here.

## 2026-12-27

- **Fixed, PR #72. Search engines could not see products.** robots.txt blocked the store script and product data.
- **Fixed, PR #72. A cart row could lose its photo.** Possible when Shopify splits a discounted pair into two rows. Found in review, not seen live.
- **Fixed, PR #71. The cart could hang or ignore taps.** A suspended tab held the cart lock with no time limit, and all buttons locked during updates.
- **Fixed, PR #71. Products loaded slowly.** Each load ran 21 database queries whose result was never shown.
