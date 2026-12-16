/** Used only when NODE_ENV is not "production" and SESSION_SECRET is unset. */
export const DEVELOPMENT_SESSION_SECRET = 'development-only-insecure-session-secret';

/**
 * Returns the secret that signs session cookies.
 * In production an unset or empty SESSION_SECRET is a startup error; elsewhere the
 * clearly named development default is used.
 */
export function resolveSessionSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.SESSION_SECRET;
  if (secret) return secret;
  if (env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET must be set when NODE_ENV=production');
  }
  return DEVELOPMENT_SESSION_SECRET;
}
