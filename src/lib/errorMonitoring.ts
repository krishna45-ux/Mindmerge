/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { trackEvent } from './analytics';

export interface ErrorPayload {
  name: string;
  message: string;
  stack?: string;
  componentStack?: string;
  url: string;
  userAgent: string;
  timestamp: string;
}

/**
 * Logs a client-side error to the console and sends it to analytics.
 */
export async function logClientError(error: Error | any, componentStack?: string) {
  const payload: ErrorPayload = {
    name: error?.name || 'Error',
    message: error?.message || String(error),
    stack: error?.stack || undefined,
    componentStack,
    url: typeof window !== 'undefined' ? window.location.href : 'unknown',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
    timestamp: new Date().toISOString(),
  };

  if (import.meta.env.DEV) {
    console.group('🚨 [Client Error Caught]');
    console.error('Error Details:', error);
    if (componentStack) {
      console.warn('React Component Stack:', componentStack);
    }
    console.groupEnd();
  }

  trackEvent('client_error', {
    errorName: payload.name,
    errorMessage: payload.message,
  });
}
