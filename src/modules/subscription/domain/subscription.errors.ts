export class SubscriptionDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SubscriptionDomainError';
  }
}

export class SubscriptionAlreadyActiveError extends SubscriptionDomainError {
  constructor(periodEnd: Date) {
    super(`Subscription is already active until ${periodEnd.toISOString()}`);
    this.name = 'SubscriptionAlreadyActiveError';
  }
}
