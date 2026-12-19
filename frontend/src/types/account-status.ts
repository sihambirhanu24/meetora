/**
 * Account Status Enum
 * MUST match backend Prisma enum: AccountStatus
 * 
 * This ensures type safety across frontend and backend
 */
export enum AccountStatus {
  ACTIVE = 'ACTIVE',       // Normal active account
  UNVERIFIED = 'UNVERIFIED', // Registered but email not verified
  DISABLED = 'DISABLED',    // Account disabled by user/admin
  SUSPENDED = 'SUSPENDED',   // Temporarily suspended for security/policy
}

/**
 * Type alias for string union (useful for API responses)
 */
export type AccountStatusString = keyof typeof AccountStatus;

/**
 * Check if a string is a valid AccountStatus
 */
export function isValidAccountStatus(status: string): status is AccountStatusString {
  return Object.values(AccountStatus).includes(status as AccountStatus);
}

/**
 * Get human-readable label for account status
 */
export function getAccountStatusLabel(status: AccountStatus | string): string {
  switch (status) {
    case AccountStatus.ACTIVE:
      return 'Active';
    case AccountStatus.UNVERIFIED:
      return 'Unverified';
    case AccountStatus.DISABLED:
      return 'Disabled';
    case AccountStatus.SUSPENDED:
      return 'Suspended';
    default:
      return 'Unknown';
  }
}

/**
 * Get color class for account status badge
 */
export function getAccountStatusColor(status: AccountStatus | string): string {
  switch (status) {
    case AccountStatus.ACTIVE:
      return 'green';
    case AccountStatus.UNVERIFIED:
      return 'yellow';
    case AccountStatus.DISABLED:
      return 'gray';
    case AccountStatus.SUSPENDED:
      return 'red';
    default:
      return 'gray';
  }
}
