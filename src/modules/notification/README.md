# Transactional notifications

The module sends best-effort transactional email for order placement, order status transitions and shop verification submission/decisions. Producers emit after successful database transactions. Email errors must not turn committed business operations into failed API requests.

Order placement attempts one buyer notification and one seller notification per distinct order ID in the event. Recipient lookup and delivery failures are isolated so other orders can still be notified. Unchanged order status events do not send email. Recipients and bilingual templates retain existing routing rules.

SMTP connection, greeting and socket timeouts are bounded. An SMTP acceptance response is not proof of inbox delivery. Automatic retries are intentionally not performed because a timeout can occur after the remote server accepts a message.

Delivery is in-process and non-durable: a process restart or crash can lose pending events, and independently replayed events can produce duplicates. If guaranteed delivery becomes a business requirement, use a transactional outbox with durable deduplication and retry policies rather than an in-memory cache. Console mail mode suppresses delivery and logs only a fixed notice, never recipients, OTPs or message contents. Use a test SMTP inbox for delivery verification.
