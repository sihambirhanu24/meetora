# JWT Secret Management Guide

## Overview

This document explains how to safely manage JWT secrets in the Meetora application.

## Secret Types

### 1. JWT_SECRET (Access Token Secret)
- **Purpose:** Signs short-lived access tokens (15 minutes)
- **Used for:** API authentication
- **Storage:** Environment variable only, NEVER in code or Git

### 2. JWT_REFRESH_SECRET (Refresh Token Secret)
- **Purpose:** Signs long-lived refresh tokens (30 days)
- **Used for:** Obtaining new access tokens
- **Storage:** Environment variable only, NEVER in code or Git

## Generating Secure Secrets

### For Development
```bash
# Generate JWT_SECRET
openssl rand -base64 64

# Generate JWT_REFRESH_SECRET
openssl rand -base64 64
```

### For Production
```bash
# Generate and copy to clipboard (macOS)
openssl rand -base64 64 | pbcopy

# Generate and copy to clipboard (Linux with xclip)
openssl rand -base64 64 | xclip -selection clipboard

# Or generate multiple at once
echo "JWT_SECRET=$(openssl rand -base64 64)"
echo "JWT_REFRESH_SECRET=$(openssl rand -base64 64)"
```

## Secret Rotation

### When to Rotate
- **Immediately:** If secrets are exposed or committed to Git
- **Regularly:** Every 90 days as a security best practice
- **After breach:** If you suspect a security compromise

### Rotation Process

#### Step 1: Generate New Secrets
```bash
NEW_JWT_SECRET=$(openssl rand -base64 64)
NEW_JWT_REFRESH_SECRET=$(openssl rand -base64 64)
```

#### Step 2: Deploy with Dual Secrets (Optional - for zero-downtime)
```bash
# Keep old secrets for validation, add new ones for signing
JWT_SECRET="new-secret"
JWT_SECRET_OLD="old-secret"  # Validates old tokens during rotation
JWT_REFRESH_SECRET="new-secret"
JWT_REFRESH_SECRET_OLD="old-secret"
```

#### Step 3: Update Environment Variables
```bash
# Update in your deployment platform:
# - Render: Dashboard → Environment → Edit
# - Vercel: Dashboard → Settings → Environment Variables
# - AWS: Secrets Manager or Parameter Store
# - Docker: Update docker-compose.yml or .env file
```

#### Step 4: Restart Application
```bash
# The application will start using new secrets
# Old tokens will become invalid
```

#### Step 5: Notify Users (Optional)
- Send email: "For security, please log in again"
- Show banner: "Session expired, please sign in"

### Handling Token Invalidation

When you rotate secrets, all existing tokens become invalid because they were signed with the old secret.

**Impact:**
- All users will be logged out
- All active sessions terminated
- Users must re-authenticate

**Mitigation Strategy:**
1. **Gradual Rotation:** Use dual secrets temporarily
2. **Grace Period:** Accept both old and new secrets for 24 hours
3. **Refresh Token Rotation:** Let refresh tokens handle transition
4. **User Notification:** Warn users before rotation

## Environment-Specific Configuration

### Development (.env)
```bash
JWT_SECRET="generated-secret-for-development"
JWT_EXPIRATION="15m"
JWT_REFRESH_SECRET="generated-secret-for-development"
JWT_REFRESH_EXPIRATION="30d"
```

### Production (Environment Variables)
```bash
# Never use the development secrets in production!
# Generate new ones for each environment
JWT_SECRET="production-secret-generated-with-openssl"
JWT_EXPIRATION="15m"
JWT_REFRESH_SECRET="production-refresh-secret-generated-with-openssl"
JWT_REFRESH_EXPIRATION="30d"
```

### Staging
```bash
# Use different secrets than production
JWT_SECRET="staging-secret-different-from-prod"
JWT_EXPIRATION="15m"
JWT_REFRESH_SECRET="staging-refresh-secret-different-from-prod"
JWT_REFRESH_EXPIRATION="30d"
```

## Security Best Practices

### ✅ DO
- ✅ Generate secrets with `openssl rand -base64 64`
- ✅ Use different secrets for each environment
- ✅ Store secrets in environment variables
- ✅ Use secrets manager in production (AWS Secrets Manager, Azure Key Vault, etc.)
- ✅ Rotate secrets regularly (every 90 days)
- ✅ Use short-lived access tokens (15 minutes)
- ✅ Use longer refresh tokens (30 days)
- ✅ Validate required secrets on application startup

### ❌ DON'T
- ❌ Commit secrets to Git (NEVER!)
- ❌ Use predictable secrets (like "secret", "password", etc.)
- ❌ Share secrets between environments
- ❌ Use the same secret for access and refresh tokens
- ❌ Store secrets in application code
- ❌ Log secrets to console or files
- ❌ Send secrets over unencrypted channels
- ❌ Use short secrets (minimum 256 bits / 32 bytes)

## Startup Validation

The application validates that required secrets are configured on startup:

```typescript
// In main.ts or app.module.ts
if (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET) {
  throw new Error('JWT secrets not configured! Check environment variables.');
}

if (process.env.JWT_SECRET === 'meetora-secret-key-change-this-in-production') {
  console.warn('⚠️  WARNING: Using default JWT secret in production!');
}
```

## Emergency: Secrets Exposed

If secrets are accidentally exposed (committed to Git, logged, etc.):

### 1. Immediate Actions
```bash
# Generate new secrets immediately
NEW_JWT_SECRET=$(openssl rand -base64 64)
NEW_JWT_REFRESH_SECRET=$(openssl rand -base64 64)

# Update environment variables
# Restart application
```

### 2. Git History Cleanup
```bash
# If secrets were committed to Git
# Use git-filter-repo or BFG Repo-Cleaner
# WARNING: This rewrites history!

# Install BFG
# brew install bfg  # macOS
# apt-get install bfg  # Linux

# Remove secrets from history
bfg --replace-text passwords.txt  # File with secrets to remove
git reflog expire --expire=now --all
git gc --prune=now --aggressive
git push --force
```

### 3. Invalidate All Sessions
```bash
# Option 1: Rotate secrets (invalidates all tokens)
# Option 2: Clear refresh_tokens table
# Option 3: Add token version field and increment it
```

### 4. Notify Users
- Send security notification email
- Require re-authentication
- Consider enabling 2FA for affected accounts

## Token Expiration Strategy

### Access Tokens: 15 Minutes
**Why?**
- Limits damage if token is stolen
- Short enough to be secure
- Long enough to avoid constant refreshing
- Standard industry practice

**Trade-offs:**
- More frequent token refreshes
- Slightly more database load
- Better security posture

### Refresh Tokens: 30 Days
**Why?**
- Users stay logged in for a month
- Can be revoked if compromised
- Stored in database (can be invalidated)
- Rotated on each use

**Trade-offs:**
- Longer potential exposure if stolen
- Mitigated by token rotation
- Can implement "remember me" with longer expiry

## Monitoring and Alerts

### Set up alerts for:
1. **Multiple failed JWT validations** - May indicate stolen tokens
2. **Refresh token reuse detected** - Security breach attempt
3. **Unusual token refresh patterns** - May indicate automation/bots
4. **Token validation errors spike** - May indicate secret mismatch

### Logging Best Practices
```typescript
// ✅ DO: Log security events without exposing secrets
logger.info('Access token issued', { 
  userId: user.id, 
  expiresIn: '15m' 
});

// ❌ DON'T: Log the actual token
logger.info('Token issued', { token: 'eyJhbGc...' }); // NEVER!
```

## Deployment Checklist

Before deploying to production:

- [ ] Generated new secrets with `openssl rand -base64 64`
- [ ] Secrets are different from development
- [ ] Secrets are stored in environment variables (not code)
- [ ] JWT_SECRET and JWT_REFRESH_SECRET are different
- [ ] Verified secrets are at least 64 characters (base64 encoded)
- [ ] Tested token generation and validation
- [ ] Tested refresh token flow
- [ ] Startup validation is working
- [ ] Secrets are not in Git history
- [ ] `.env` file is in `.gitignore`
- [ ] Production secrets are in secure storage (Secrets Manager)
- [ ] Rotation procedure is documented
- [ ] Team knows how to rotate secrets
- [ ] Monitoring is configured

## Support

If you need help with secret management:
1. Check application logs for validation errors
2. Verify environment variables are set correctly
3. Test token generation: `POST /auth/login`
4. Test token validation: `GET /auth/me`
5. Check refresh flow: `POST /auth/refresh`

## References

- [OWASP JWT Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html)
- [RFC 7519 - JSON Web Token](https://tools.ietf.org/html/rfc7519)
- [OpenSSL Random Documentation](https://www.openssl.org/docs/man1.1.1/man1/rand.html)
