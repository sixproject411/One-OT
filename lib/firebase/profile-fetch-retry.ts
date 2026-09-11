export const USER_PROFILE_NOT_FOUND = "User profile not found"

type ProfileFetchResult<T> = {
  data: T | null
  error: string | null
}

const RETRY_ATTEMPTS = 3
const RETRY_DELAY_MS = 1200

const sleep = (delay: number) => new Promise<void>((resolve) => setTimeout(resolve, delay))

export async function retryUserProfileFetch<T>(
  fetchProfile: () => Promise<ProfileFetchResult<T>>,
  wait: (delay: number) => Promise<void> = sleep
): Promise<ProfileFetchResult<T>> {
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt += 1) {
    const result = await fetchProfile()

    if (result.error !== USER_PROFILE_NOT_FOUND || attempt === RETRY_ATTEMPTS) {
      return result
    }

    await wait(RETRY_DELAY_MS)
  }

  throw new Error("Unreachable")
}
