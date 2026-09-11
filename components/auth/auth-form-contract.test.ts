import assert from "node:assert/strict"
import test from "node:test"

import { AUTH_INPUT_ATTRIBUTES } from "./auth-form-contract"

test("declares password-manager attributes for login credentials", () => {
  assert.deepEqual(AUTH_INPUT_ATTRIBUTES.loginEmail, {
    autoComplete: "username",
    name: "email",
    spellCheck: false,
  })
  assert.deepEqual(AUTH_INPUT_ATTRIBUTES.loginPassword, {
    autoComplete: "current-password",
    name: "password",
  })
})

test("declares autofill attributes for registration and recovery", () => {
  assert.equal(AUTH_INPUT_ATTRIBUTES.registerPassword.autoComplete, "new-password")
  assert.equal(AUTH_INPUT_ATTRIBUTES.registerPhone.inputMode, "tel")
  assert.equal(AUTH_INPUT_ATTRIBUTES.forgotPasswordEmail.autoComplete, "email")
})
