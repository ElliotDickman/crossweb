import { createAuthClient } from '@neon/auth'

export const auth = createAuthClient(import.meta.env.VITE_NEON_AUTH_URL)
