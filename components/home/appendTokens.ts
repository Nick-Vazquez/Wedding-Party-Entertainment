export type Tokens = { v3Token?: string | null; v2Token?: string | null }

// Sets captcha tokens on the outgoing FormData; absent tokens are removed so a
// stale value can't ride along.
export function appendTokens(formData: FormData, { v3Token, v2Token }: Tokens): FormData {
  for (const [key, value] of [
    ['v3Token', v3Token],
    ['v2Token', v2Token],
  ] as const) {
    formData.delete(key)
    if (value) formData.set(key, value)
  }
  return formData
}
