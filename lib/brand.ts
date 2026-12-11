const DEFAULT_NAME = 'Your DJ Platform'
const DEFAULT_TAGLINE = 'Run the night from your phone.'

// Literal process.env.NEXT_PUBLIC_* references are required so Next inlines
// them into client bundles; dynamic env[...] access is not inlined.
export function getBrand(
  env: Partial<NodeJS.ProcessEnv> = {
    NEXT_PUBLIC_PRODUCT_NAME: process.env.NEXT_PUBLIC_PRODUCT_NAME,
    NEXT_PUBLIC_PRODUCT_TAGLINE: process.env.NEXT_PUBLIC_PRODUCT_TAGLINE,
  },
): { name: string; tagline: string } {
  return {
    name: env.NEXT_PUBLIC_PRODUCT_NAME?.trim() || DEFAULT_NAME,
    tagline: env.NEXT_PUBLIC_PRODUCT_TAGLINE?.trim() || DEFAULT_TAGLINE,
  }
}

const brand = getBrand()
export const PRODUCT_NAME: string = brand.name
export const PRODUCT_TAGLINE: string = brand.tagline
