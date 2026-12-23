# Authentication & Session Management

## Overview

Meetora implements a comprehensive authentication system with secure session management, automatic token refresh, and protected route handling.

## Architecture

### Token Management

- **Storage**: Tokens are stored in HTTP-only cookies (not localStorage) for security
- **Access Token**: Short-lived (15 minutes), used for API requests
- **Refresh Token**: Long-lived (7 days), used to obtain new access tokens
- **CSRF Token**: Double-submit cookie pattern for mutation protection

### Automatic Token Refresh

The axios interceptor (`/lib/api/axios.ts`) handles automatic token refresh:

1. **401 Detection**: Intercepts all 401 responses
2. **Single-Flight Refresh**: Ensures only one refresh request at a time
3. **Request Queue**: Queues failed requests until refresh completes
4. **Retry**: Retries original requests with new tokens
5. **Failure Handling**: Redirects to sign-in with returnUrl on permanent failure

### Protected Routes

Use the `<ProtectedRoute>` component to enforce authentication:

```tsx
import { ProtectedRoute } from '@/components/auth'

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <div>Protected content</div>
    </ProtectedRoute>
  )
}
```

**Features:**
- Automatic redirect to sign-in when not authenticated
- returnUrl support for seamless post-auth navigation
- Loading state while checking authentication
- Prevents content flash before redirect

**Options:**
```tsx
<ProtectedRoute
  redirectTo="/auth/sign-in"           // Custom redirect path
  includeReturnUrl={true}              // Include returnUrl param
  loadingComponent={<CustomLoader />}  // Custom loading UI
>
  {children}
</ProtectedRoute>
```

## Authentication Flow

### Sign In (Email/Password)

1. User submits credentials
2. POST `/auth/login` with email, password, deviceInfo, ipAddress
3. Backend validates credentials and checks account status
4. Backend creates session and sets HTTP-only cookies
5. Frontend redirects to dashboard or returnUrl

### Sign In (Google OAuth)

1. User clicks "Continue with Google"
2. Frontend redirects to `/api/auth/google`
3. Backend sets CSRF oauth_state cookie and redirects to Google
4. User authorizes on Google
5. Google redirects to `/api/auth/google/callback`
6. Backend validates state, creates/updates user, creates session
7. Backend sets HTTP-only cookies and redirects to dashboard
8. Dashboard handles `google_login=success` param

### Sign Up

1. User submits registration form
2. POST `/auth/register` with email, password, firstName, lastName
3. Backend creates inactive user account
4. Backend sends verification email
5. Frontend shows success message with verification instructions
6. User clicks email link
7. Frontend loads `/auth/verify-email?token=...`
8. POST `/auth/verify-email` with token
9. Backend activates account
10. Frontend redirects to sign-in with success message

### Email Verification

**Initial Verification:**
- Link sent after registration
- Valid for 24 hours
- Activates account on success

**Resend Verification:**
- Available on verification failure page
- Rate-limited (3 requests per minute)
- Accepts email input for new verification link

### Password Reset

**Request Reset:**
1. User enters email on forgot-password page
2. POST `/auth/forgot-password` with email
3. Backend sends reset email (or silently succeeds if email doesn't exist)
4. Frontend shows generic success message (email enumeration protection)

**Reset Password:**
1. User clicks reset link in email
2. Frontend loads `/auth/reset-password?token=...`
3. User enters new password
4. POST `/auth/reset-password` with token and newPassword
5. Backend validates token, updates password, revokes all sessions
6. Frontend redirects to sign-in with success message

### Logout

**Single Device:**
```tsx
const { logout } = useAuth()
await logout() // Revokes current session, clears cookies, redirects to sign-in
```

**All Devices:**
```tsx
const { logoutAll } = useAuth()
await logoutAll() // Revokes all user sessions, clears cookies, redirects to sign-in
```

## Session Management

### Session Information

Sessions track:
- Device information (user agent)
- IP address
- Creation time
- Last activity
- Expiration time

### View Active Sessions

```tsx
const { user } = useAuth()
// GET /auth/sessions returns list of active sessions
```

### Revoke Session

```tsx
// DELETE /auth/sessions/:sessionId
// Requires JWT authentication
// Can only revoke own sessions
```

## Security Features

### Account Lockout

- Failed login attempts are tracked
- After 5 failed attempts, account is locked for 15 minutes
- Lockout info included in error response

### Email Enumeration Protection

- Forgot-password always returns success (even for non-existent emails)
- Prevents attackers from discovering valid accounts

### CSRF Protection

- Double-submit cookie pattern on all mutations
- CSRF token automatically attached by axios interceptor
- Backend validates token on POST/PUT/PATCH/DELETE requests

### Rate Limiting

All auth endpoints are rate-limited:
- Login: 10 requests/minute
- Register: 5 requests/minute
- Forgot Password: 3 requests/minute
- Resend Verification: 3 requests/minute
- OAuth: 10-15 requests/minute

### Secure Cookies

```typescript
httpOnly: true      // Not accessible via JavaScript
secure: true        // HTTPS only in production
sameSite: 'lax'     // CSRF protection
path: specific      // Minimize exposure
```

## Error Handling

### Client-Side Errors

All auth mutations handle errors gracefully:

```tsx
try {
  await loginMutation.mutateAsync(credentials)
} catch (error: any) {
  const apiError = error?.response?.data?.message
  // Map to user-friendly message
  setErrorMessage(friendlyMessage)
}
```

### Common Error Messages

| Backend Error | User-Friendly Message |
|---|---|
| `Invalid credentials` | "The email or password you entered is incorrect." |
| `Account is not active` | "Your account is inactive. Please contact support." |
| `Too many failed login attempts` | "Too many login attempts. Please try again in 15 minutes." |
| `Email verification token has expired` | "This verification link has expired. Verification links are valid for 24 hours." |
| `oauth_state_invalid` | "Security verification failed. Please try again." |
| `google_email_unverified` | "Your Google email is not verified. Please verify it first." |
| `account_exists_link_required` | "An account with this email already exists. Please sign in with your password first, then link Google from settings." |

### Session Expiry

When a session expires:
1. API request returns 401
2. Axios interceptor attempts refresh
3. If refresh fails, user is redirected to sign-in
4. returnUrl preserves intended destination
5. Query param `expired=true` triggers warning message

## Best Practices

### For Developers

1. **Always use `<ProtectedRoute>`** for pages requiring authentication
2. **Never store tokens in localStorage** - they're in HTTP-only cookies
3. **Use `useAuth({ enabled: false })`** on public pages to prevent unnecessary API calls
4. **Handle loading states** - `isLoading` from `useAuth()` prevents content flash
5. **Map API errors** to user-friendly messages
6. **Test with expired sessions** - ensure returnUrl works correctly

### For Users

1. **Email verification required** - accounts are inactive until email is verified
2. **Sessions persist** - no need to sign in frequently (7-day refresh tokens)
3. **Multiple devices supported** - each device gets its own session
4. **Secure logout** - all sessions can be terminated from settings
5. **Password reset available** - secure token-based reset flow

## API Endpoints

### Public Endpoints

- `POST /auth/register` - Create new account
- `POST /auth/login` - Sign in with email/password
- `GET /auth/google` - Initiate Google OAuth
- `GET /auth/google/callback` - Handle OAuth callback
- `POST /auth/forgot-password` - Request password reset
- `POST /auth/reset-password` - Reset password with token
- `POST /auth/verify-email` - Verify email with token
- `POST /auth/resend-verification` - Resend verification email
- `GET /auth/csrf` - Get CSRF token

### Protected Endpoints (Require Authentication)

- `POST /auth/refresh` - Refresh access token
- `POST /auth/logout` - Sign out current session
- `POST /auth/logout-all` - Sign out all sessions
- `GET /auth/me` - Get current user
- `GET /auth/sessions` - List active sessions
- `DELETE /auth/sessions/:id` - Revoke specific session
- `POST /auth/change-password` - Change password
- `POST /auth/google/link/prepare` - Prepare Google account linking
- `DELETE /auth/google/link` - Unlink Google account

## Testing

### Manual Testing Checklist

- [ ] Sign up with email/password
- [ ] Verify email from link
- [ ] Sign in with email/password
- [ ] Sign in with Google OAuth
- [ ] Remember me checkbox persists session
- [ ] Forgot password flow
- [ ] Reset password from email link
- [ ] Protected route redirects when not authenticated
- [ ] returnUrl works after sign-in
- [ ] Session expires after inactivity
- [ ] Automatic token refresh works
- [ ] Sign out clears session
- [ ] Sign out all devices works
- [ ] Invalid credentials show error
- [ ] Rate limiting prevents abuse
- [ ] Expired tokens show appropriate errors
- [ ] Email enumeration protection works

### Automated Testing

See `/frontend/__tests__/auth/` for unit and integration tests.

## Troubleshooting

### "Session expired" message on every page load

**Cause**: Refresh token is not being sent or is invalid  
**Solution**: Check cookie settings (httpOnly, secure, sameSite, domain)

### Automatic redirect to sign-in doesn't preserve returnUrl

**Cause**: axios interceptor not building returnUrl correctly  
**Solution**: Verify `window.location.pathname` and `search` are captured

### Google OAuth fails with "oauth_state_invalid"

**Cause**: CSRF state cookie mismatch  
**Solution**: Check cookie path, secure flag, and browser cookie settings

### Token refresh fails silently

**Cause**: Refresh endpoint returns 401 but no redirect  
**Solution**: Verify `shouldSkipRefresh` excludes `/auth/refresh`

### Content flashes before redirect

**Cause**: Protected pages render before auth check completes  
**Solution**: Use `<ProtectedRoute>` with loading state

## Future Enhancements

- [ ] Two-factor authentication (2FA)
- [ ] Social login (GitHub, Microsoft, etc.)
- [ ] Passkey/WebAuthn support
- [ ] Session activity logs
- [ ] Suspicious activity alerts
- [ ] Device fingerprinting
- [ ] Biometric authentication (mobile)
