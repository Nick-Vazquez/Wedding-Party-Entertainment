import { createClient } from '@/lib/supabase/serverClient'
import type { TemplateKind } from '@/lib/domain/planningTemplates'

// RLS scopes every query to the signed-in DJ. Rows come back raw; callers
// validate with parseTemplates and their kind's body schema.
export async function listTemplates(kind: TemplateKind): Promise<unknown[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('planning_templates')
    .select('id, kind, name, body')
    .eq('kind', kind)
    .order('created_at')
  if (error) throw error
  return data
}

export async function saveTemplate(kind: TemplateKind, name: string, body: unknown): Promise<{ id: string }> {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Not signed in')
  const { data, error } = await supabase
    .from('planning_templates')
    .insert({ dj_user_id: auth.user.id, kind, name, body })
    .select('id')
    .single()
  if (error) throw error
  return { id: data.id }
}

export async function renameTemplate(id: string, name: string): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('planning_templates').update({ name }).eq('id', id).select('id')
  if (error) throw error
  return data.length > 0
}

export async function deleteTemplate(id: string): Promise<boolean> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('planning_templates').delete().eq('id', id).select('id')
  if (error) throw error
  return data.length > 0
}
