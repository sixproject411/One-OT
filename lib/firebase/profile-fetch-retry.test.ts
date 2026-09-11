import assert from "node:assert/strict"
import test from "node:test"

import { USER_PROFILE_NOT_FOUND, retryUserProfileFetch } from "./profile-fetch-retry"

test("returns profile without retrying when first fetch succeeds", async () => {
  let attempts = 0
  const delays: number[] = []

  const result = await retryUserProfileFetch(
    async () => {
      attempts += 1
      return { data: { uid: "user-1" }, error: null }
    },
    async (delay) => {
      delays.push(delay)
    }
  )

  assert.deepEqual(result, { data: { uid: "user-1" }, error: null })
  assert.equal(attempts, 1)
  assert.deepEqual(delays, [])
})

test("retries a missing profile until it is created", async () => {
  let attempts = 0
  const delays: number[] = []

  const result = await retryUserProfileFetch(
    async () => {
      attempts += 1
      return attempts === 2
        ? { data: { uid: "user-1" }, error: null }
        : { data: null, error: USER_PROFILE_NOT_FOUND }
    },
    async (delay) => {
      delays.push(delay)
    }
  )

  assert.deepEqual(result, { data: { uid: "user-1" }, error: null })
  assert.equal(attempts, 2)
  assert.deepEqual(delays, [1200])
})

test("does not retry non-transient profile errors", async () => {
  let attempts = 0
  const delays: number[] = []

  const result = await retryUserProfileFetch(
    async () => {
      attempts += 1
      return { data: null, error: "Failed to load user profile" }
    },
    async (delay) => {
      delays.push(delay)
    }
  )

  assert.deepEqual(result, { data: null, error: "Failed to load user profile" })
  assert.equal(attempts, 1)
  assert.deepEqual(delays, [])
})

test("returns missing-profile error after three attempts", async () => {
  let attempts = 0
  const delays: number[] = []

  const result = await retryUserProfileFetch(
    async () => {
      attempts += 1
      return { data: null, error: USER_PROFILE_NOT_FOUND }
    },
    async (delay) => {
      delays.push(delay)
    }
  )

  assert.deepEqual(result, { data: null, error: USER_PROFILE_NOT_FOUND })
  assert.equal(attempts, 3)
  assert.deepEqual(delays, [1200, 1200])
})
