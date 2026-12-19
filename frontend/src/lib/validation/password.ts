/**
 * Password validation constants
 * MUST match backend requirements in /backend/src/auth/validators/password.validator.ts
 * 
 * Single source of truth for password requirements in the frontend
 */
export const PASSWORD_REQUIREMENTS = {
  minLength: 8,
  maxLength: 100,
  pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/,
  description: 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character (@$!%*?&)',
} as const;

/**
 * React Hook Form validation rules for password fields
 * Use this in register() calls for consistent validation
 * 
 * @example
 * const { register } = useForm();
 * <input {...register('password', PASSWORD_VALIDATION_RULES)} />
 */
export const PASSWORD_VALIDATION_RULES = {
  required: 'Password is required',
  minLength: {
    value: PASSWORD_REQUIREMENTS.minLength,
    message: `Password must be at least ${PASSWORD_REQUIREMENTS.minLength} characters long`,
  },
  maxLength: {
    value: PASSWORD_REQUIREMENTS.maxLength,
    message: `Password must not exceed ${PASSWORD_REQUIREMENTS.maxLength} characters`,
  },
  pattern: {
    value: PASSWORD_REQUIREMENTS.pattern,
    message: PASSWORD_REQUIREMENTS.description,
  },
} as const;

/**
 * Validates password strength on the client side
 * Returns true if password meets all requirements
 */
export function validatePasswordStrength(password: string): boolean {
  if (!password || typeof password !== 'string') {
    return false;
  }

  if (
    password.length < PASSWORD_REQUIREMENTS.minLength ||
    password.length > PASSWORD_REQUIREMENTS.maxLength
  ) {
    return false;
  }

  return PASSWORD_REQUIREMENTS.pattern.test(password);
}

/**
 * Returns detailed validation result with specific failure reasons
 * Useful for showing real-time feedback to users
 */
export function validatePasswordWithDetails(password: string): {
  isValid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!password || typeof password !== 'string') {
    return { isValid: false, errors: ['Password is required'] };
  }

  if (password.length < PASSWORD_REQUIREMENTS.minLength) {
    errors.push(`Must be at least ${PASSWORD_REQUIREMENTS.minLength} characters long`);
  }

  if (password.length > PASSWORD_REQUIREMENTS.maxLength) {
    errors.push(`Must not exceed ${PASSWORD_REQUIREMENTS.maxLength} characters`);
  }

  if (!/(?=.*[a-z])/.test(password)) {
    errors.push('Must contain at least one lowercase letter');
  }

  if (!/(?=.*[A-Z])/.test(password)) {
    errors.push('Must contain at least one uppercase letter');
  }

  if (!/(?=.*\d)/.test(password)) {
    errors.push('Must contain at least one number');
  }

  if (!/(?=.*[@$!%*?&])/.test(password)) {
    errors.push('Must contain at least one special character (@$!%*?&)');
  }

  if (!/^[A-Za-z\d@$!%*?&]+$/.test(password)) {
    errors.push('Contains invalid characters. Only letters, numbers, and @$!%*?& are allowed');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Password strength indicator
 * Returns a strength level and color for UI feedback
 */
export function getPasswordStrength(password: string): {
  level: 'weak' | 'medium' | 'strong' | 'very-strong';
  score: number;
  color: string;
} {
  if (!password) {
    return { level: 'weak', score: 0, color: 'gray' };
  }

  let score = 0;

  // Length score
  if (password.length >= PASSWORD_REQUIREMENTS.minLength) score += 1;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;

  // Character variety score
  if (/(?=.*[a-z])/.test(password)) score += 1;
  if (/(?=.*[A-Z])/.test(password)) score += 1;
  if (/(?=.*\d)/.test(password)) score += 1;
  if (/(?=.*[@$!%*?&])/.test(password)) score += 1;

  // Complexity bonus
  if (password.length >= 12 && /(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/.test(password)) {
    score += 1;
  }

  // Map score to level
  if (score <= 3) {
    return { level: 'weak', score, color: 'red' };
  } else if (score <= 5) {
    return { level: 'medium', score, color: 'orange' };
  } else if (score <= 7) {
    return { level: 'strong', score, color: 'yellow' };
  } else {
    return { level: 'very-strong', score, color: 'green' };
  }
}
