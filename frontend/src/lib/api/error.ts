import axios from 'axios'

export interface ParsedApiError {
  message: string
  status?: number
  code?: string
  isNetworkError: boolean
  isRateLimited: boolean
  fieldErrors: Record<string, string>
}

interface BackendErrorBody {
  statusCode?: number
  message?: string | string[]
  code?: string
  errors?: Array<{ field?: string; errors?: string[] }>
}

/**
 * Normalizes Axios / NestJS API errors into user-safe messages, codes,
 * and field-level error maps for React Hook Form.
 */
export function extractApiError(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): ParsedApiError {
  if (!axios.isAxiosError(error)) {
    return {
      message: error instanceof Error ? error.message : fallback,
      isNetworkError: false,
      isRateLimited: false,
      fieldErrors: {},
    }
  }

  if (!error.response) {
    return {
      message:
        'Unable to reach Meetora servers. Please check your connection and try again.',
      isNetworkError: true,
      isRateLimited: false,
      fieldErrors: {},
    }
  }

  const { status, data } = error.response
  const body = (data && typeof data === 'object' ? data : {}) as BackendErrorBody
  const fieldErrors: Record<string, string> = {}

  if (Array.isArray(body.errors)) {
    for (const item of body.errors) {
      if (item.field && Array.isArray(item.errors) && item.errors.length > 0) {
        fieldErrors[item.field] = item.errors[0]
      }
    }
  }

  const rawMessage = Array.isArray(body.message)
    ? body.message.filter(Boolean).join('. ')
    : typeof body.message === 'string'
      ? body.message
      : undefined

  if (status === 429) {
    return {
      message:
        rawMessage ||
        'Too many attempts. Please wait a moment before trying again.',
      status,
      code: body.code,
      isNetworkError: false,
      isRateLimited: true,
      fieldErrors,
    }
  }

  return {
    message: rawMessage || fallback,
    status,
    code: body.code,
    isNetworkError: false,
    isRateLimited: false,
    fieldErrors,
  }
}
