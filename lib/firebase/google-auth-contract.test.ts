import assert from "node:assert/strict"
import test from "node:test"

import {
  getGoogleAuthErrorMessage,
  getGoogleProfileData,
  shouldSilentlyHandleGoogleAuthError,
} from "./google-auth-contract"

test("builds a minimal app profile from Google identity data", () => {
  assert.deepEqual(
    getGoogleProfileData({ displayName: "Iwan Dwi", email: "iwan@example.com" }),
    {
      email: "iwan@example.com",
      fullName: "Iwan Dwi",
      idNumber: "",
      phoneNumber: "",
      position: "",
    }
  )
})

test("uses an actionable message for an email-password account conflict", () => {
  assert.equal(
    getGoogleAuthErrorMessage("auth/account-exists-with-different-credential"),
    "This email already uses a password. Sign in with your password to connect Google."
  )
})

test("does not surface an error when a Google popup is closed", () => {
  assert.equal(
    shouldSilentlyHandleGoogleAuthError("auth/popup-closed-by-user"),
    true
  )
})
