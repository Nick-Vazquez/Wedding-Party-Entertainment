// A fixed locale, so the server and the browser sort identically.
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

// Natural order for free-text labels: "2" < "10", "Table 2" < "Table 10", case-insensitive.
// Labels starting with digits sort before labels starting with letters.
export function naturalCompare(a: string, b: string): number {
  return collator.compare(a, b)
}
