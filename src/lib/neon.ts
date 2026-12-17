import { createClient } from '@neondatabase/neon-js'

const authUrl = import.meta.env.VITE_NEON_AUTH_URL
const dataApiUrl = import.meta.env.VITE_NEON_DATA_API_URL

if (!authUrl || !dataApiUrl) {
  console.warn(
    'Variáveis VITE_NEON_AUTH_URL ou VITE_NEON_DATA_API_URL não configuradas no .env.'
  )
}

export const neon = createClient({
  auth: {
    url: authUrl || '',
  },
  dataApi: {
    url: dataApiUrl || '',
  },
})

export async function ensureInitialFamilySetup(userId: string, userName?: string) {
  try {
    const { data: existingFolders } = await neon
      .from('folders')
      .select('id')
      .eq('user_id', userId)
      .limit(1)

    if (!existingFolders || existingFolders.length === 0) {
      await neon.from('folders').insert([
        { user_id: userId, name: 'Casa', color: '#10B981', is_default: true },
        { user_id: userId, name: 'Financeiro', color: '#F59E0B', is_default: true },
        { user_id: userId, name: 'Saúde', color: '#EF4444', is_default: true },
      ])
    }

    const { data: existingMembers } = await neon
      .from('family_members')
      .select('id')
      .eq('user_id', userId)
      .limit(1)

    if (!existingMembers || existingMembers.length === 0) {
      await neon.from('family_members').insert([
        {
          user_id: userId,
          name: userName?.trim() || 'Responsável',
          relationship: 'Responsável',
          avatar_color: '#3B82F6',
          is_elderly: false,
        },
      ])
    }
  } catch (err) {
    console.error('Erro ao inicializar pastas/membros padrão:', err)
  }
}
