# Security Specification - CMI Office Lunch

## Data Invariants
1. **Menu Items**: Can only be created, updated, or deleted by an authorized administrator.
2. **Orders**: Each order must have a valid `userId` matching the authenticated user.
3. **Settings**: Only administrators can modify global application settings.
4. **General**: All document IDs must be valid strings.

## The Dirty Dozen Payloads (Target: Permission Denied)
1. **Malicious Menu Create**: User without admin role tries to add an expensive item.
2. **Order Spoofing**: User A tries to place an order with `userId` of User B.
3. **Settings Hijack**: Regular user tries to change office name or timing.
4. **Order Deletion**: User tries to delete an old order to avoid record (Orders should be immutable by users).
5. **Menu Price Update**: Non-admin tries to change the price of a lunch item.
6. **Shadow Field Injection**: Adding an `isAdmin: true` field to a user profile or order.
7. **Negative Price**: Creating a lunch item with a negative price.
8. **Invalid ID**: Using a 2KB string as a document ID.
9. **Employee ID Masking**: User trying to submit an order with someone else's employee name but their own UID.
10. **State Shortcut**: Attempting to skip total cost calculation (client-side validation only).
11. **PII Leak**: Non-authorized user trying to list all orders (metadata leak).
12. **Future Timestamp**: Setting a `date` in the future for an order.

## Admin Definition
- Users with email `sanaullahkhanyousafzai7@gmail.com` (verified).
