import { google } from 'googleapis'
import * as mod from './google'
import { config } from './config'

export async function googleAuth() {
  const privatekey = config.googleCredentials
  const jwtClient = new google.auth.JWT({
    email: privatekey.client_email,
    key: privatekey.private_key,
    scopes: ['https://www.googleapis.com/auth/admin.directory.user.readonly'],
    subject: config.googleEmailAddress,
  })
  await jwtClient.authorize()
  return jwtClient
}

export async function getAdminService() {
  return google.admin({
    version: 'directory_v1',
    auth: await googleAuth(),
  })
}

export async function getGithubUsersFromGoogle(): Promise<Set<string>> {
  const service = await mod.getAdminService()

  const userList = await service.users.list({
    customer: 'my_customer',
    maxResults: 250,
    projection: 'custom',
    query: 'isSuspended=false',
    fields: `users(customSchemas/${config.googleSchemaName}/${config.googleSchemaField}(value),suspended,archived)`,
    customFieldMask: config.googleSchemaName,
  })

  const githubAccounts = mod.formatUserList(userList.data.users ?? [])
  return githubAccounts
}

interface GoogleDirectoryUser {
  suspended?: boolean | null
  archived?: boolean | null
  customSchemas?: Record<string, object | undefined> | null // googleapis types each schema as {}
}

type SchemaFields = Record<string, { value?: string | null }[] | undefined>

export function formatUserList(users: GoogleDirectoryUser[]): Set<string> {
  const { googleSchemaName: schema, googleSchemaField: field } = config
  return new Set(
    users
      .filter((user) => !user.suspended && !user.archived)
      .flatMap((user) => (user.customSchemas?.[schema] as SchemaFields | undefined)?.[field] ?? [])
      .map((account) => account.value?.trim().toLowerCase())
      .filter((login): login is string => Boolean(login)),
  )
}
