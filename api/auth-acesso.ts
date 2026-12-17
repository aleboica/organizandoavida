import crypto from 'node:crypto'

function deterministicUuid(email: string): string {
  const hash = crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex')
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(
    17,
    20
  )}-${hash.slice(20, 32)}`
}

export function processAuthAcesso(body: {
  email?: string
  password?: string
  name?: string
  invitedEmails?: string[]
}) {
  const email = (body.email || '').trim().toLowerCase()
  const password = body.password || ''
  const bootstrapPass = process.env.ADMIN_BOOTSTRAP_PASSWORD || 'Ally@1988'

  if (!email) {
    return { status: 400, data: { error: 'Informe o e-mail.' } }
  }

  // 1. Primeiro Acesso / Login da Administradora com Senha Mestra
  if (password && password === bootstrapPass) {
    return {
      status: 200,
      data: {
        user: {
          id: deterministicUuid(email),
          email,
          name: body.name?.trim() || email.split('@')[0],
          role: 'admin',
          is_active: true,
        },
      },
    }
  }

  // 2. Acesso de Familiar Convidado (inclui pré-autorizados)
  const preAuthorized = ['walkiriapervelho@gmail.com']
  const invited = [
    ...preAuthorized,
    ...(body.invitedEmails || []).map((e) => e.trim().toLowerCase()),
  ]
  if (invited.includes(email) && (!password || password === bootstrapPass)) {
    return {
      status: 200,
      data: {
        user: {
          id: deterministicUuid(email),
          email,
          name: body.name?.trim() || email.split('@')[0],
          role: 'member',
          is_active: true,
        },
      },
    }
  }

  if (password && password !== bootstrapPass) {
    return {
      status: 401,
      data: { error: 'Senha incorreta ou e-mail sem convite ativo da administradora.' },
    }
  }

  return {
    status: 403,
    data: { error: 'Acesso restrito. Este e-mail precisa de um convite da administradora.' },
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' })
  }
  const result = processAuthAcesso(req.body || {})
  return res.status(result.status).json(result.data)
}
