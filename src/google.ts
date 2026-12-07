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

  const githubAccounts = new Set<string>()
  let pageToken: string | undefined

  // the directory API returns at most 500 users per page, so every page must be read; stopping early would make
  // the users on later pages look absent from Google and get them removed from the GitHub org
  do {
    const userList = await service.users.list({
      customer: 'my_customer',
      maxResults: 500,
      projection: 'custom',
      query: 'isSuspended=false',
      fields: 'nextPageToken,users(customSchemas/Accounts/github(value),suspended,archived)',
      customFieldMask: 'Accounts',
      pageToken,
    })
    for (const account of mod.formatUserList(userList.data.users ?? [])) githubAccounts.add(account)
    pageToken = userList.data.nextPageToken ?? undefined
  } while (pageToken)

  return githubAccounts
}

interface GoogleDirectoryUser {
  suspended?: boolean | null
  archived?: boolean | null
  customSchemas?: {
    Accounts?: {
      github?: { value?: string | null }[]
    }
  } | null
}

export function formatUserList(users: GoogleDirectoryUser[]): Set<string> {
  return new Set(
    users
      .filter((user) => !user.suspended && !user.archived)
      .map((user) => user.customSchemas?.Accounts?.github?.map((account) => account.value?.trim().toLowerCase()))
      .flat()
      .filter((login): login is string => Boolean(login)),
  )
}
