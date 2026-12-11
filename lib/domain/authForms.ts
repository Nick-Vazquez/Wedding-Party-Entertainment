import { z } from 'zod'

// Keep in step with auth.minimum_password_length in supabase/config.jsonc and the
// hosted project's Auth settings; this is only the friendly early check.
export const MIN_PASSWORD_LENGTH = 8

const email = z.string().trim().toLowerCase().pipe(z.email())

export const passwordLoginSchema = z.object({
  email,
  password: z.string().min(1),
})

export const otpRequestSchema = z.object({ email })

export const otpVerifySchema = z.object({
  email,
  token: z
    .string()
    .transform((s) => s.replace(/\s+/g, ''))
    .pipe(z.string().regex(/^\d{6}$/)),
})

export const setPasswordSchema = z
  .object({
    password: z.string().min(MIN_PASSWORD_LENGTH).max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'] })

export function formFields(formData: FormData, keys: readonly string[]): Record<string, string> {
  return Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? '')]))
}
