import type { ActionResult } from '@/components/ActionForm'

export type Table = { id: string; label: string; floorplanUrl: string | null }
export type Guest = { id: string; name: string; tableId: string | null }

type FormAction = (formData: FormData) => Promise<ActionResult>

export type GuestsActions = {
  addGuest: FormAction
  updateGuest: FormAction
  deleteGuest: FormAction
  addTable: FormAction
  renameTable: FormAction
  uploadFloorplan: FormAction
  deleteTable: FormAction
  tableTriviaAnswers: (tableId: string) => Promise<number>
}
