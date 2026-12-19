import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';

/**
 * Password validation constants
 * Single source of truth for password requirements across the application
 */
export const PASSWORD_REQUIREMENTS = {
  minLength: 8,
  maxLength: 100,
  pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/,
  description: 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character (@$!%*?&)',
} as const;

/**
 * Custom validator decorator for password validation
 * Applies consistent password rules across all DTOs
 * 
 * @example
 * class MyDto {
 *   @IsStrongPassword()
 *   password: string;
 * }
 */
export function IsStrongPassword(validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'isStrongPassword',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          if (typeof value !== 'string') {
            return false;
          }

          // Check minimum length
          if (value.length < PASSWORD_REQUIREMENTS.minLength) {
            return false;
          }

          // Check maximum length
          if (value.length > PASSWORD_REQUIREMENTS.maxLength) {
            return false;
          }

          // Check pattern (lowercase, uppercase, number, special char)
          return PASSWORD_REQUIREMENTS.pattern.test(value);
        },
        defaultMessage(args: ValidationArguments) {
          return `Password must be ${PASSWORD_REQUIREMENTS.minLength}-${PASSWORD_REQUIREMENTS.maxLength} characters long and ${PASSWORD_REQUIREMENTS.description.toLowerCase()}`;
        },
      },
    });
  };
}

/**
 * Validates password strength programmatically (for use in services)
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
    errors.push(`Password must be at least ${PASSWORD_REQUIREMENTS.minLength} characters long`);
  }

  if (password.length > PASSWORD_REQUIREMENTS.maxLength) {
    errors.push(`Password must not exceed ${PASSWORD_REQUIREMENTS.maxLength} characters`);
  }

  if (!/(?=.*[a-z])/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }

  if (!/(?=.*[A-Z])/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }

  if (!/(?=.*\d)/.test(password)) {
    errors.push('Password must contain at least one number');
  }

  if (!/(?=.*[@$!%*?&])/.test(password)) {
    errors.push('Password must contain at least one special character (@$!%*?&)');
  }

  if (!/^[A-Za-z\d@$!%*?&]+$/.test(password)) {
    errors.push('Password contains invalid characters. Only letters, numbers, and @$!%*?& are allowed');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}
