export const MAX_FLOORPLAN_BYTES = 8 * 1024 * 1024
export const MAX_LOGO_BYTES = 4 * 1024 * 1024

// The `required` attribute on a file input is only enforced client-side; a direct
// form submission can still arrive with no file at all. Returns the error text or the file.
export function checkImage(file: FormDataEntryValue | null, kind: string, maxBytes: number): string | File {
  if (!(file instanceof File) || file.size === 0) return `Please choose a ${kind} image to upload.`
  if (file.size > maxBytes) return `${kind[0].toUpperCase()}${kind.slice(1)} image is too large (max ${maxBytes / 1024 / 1024}MB).`
  return file
}
