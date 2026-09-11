export const AUTH_INPUT_ATTRIBUTES = {
  loginEmail: {
    autoComplete: "username",
    name: "email",
    spellCheck: false,
  },
  loginPassword: {
    autoComplete: "current-password",
    name: "password",
  },
  registerFullName: {
    autoComplete: "name",
    name: "name",
  },
  registerIdNumber: {
    autoComplete: "off",
    name: "idNumber",
  },
  registerPhone: {
    autoComplete: "tel",
    inputMode: "tel",
    name: "tel",
    spellCheck: false,
  },
  registerPosition: {
    autoComplete: "organization-title",
    name: "position",
  },
  registerEmail: {
    autoComplete: "email",
    name: "email",
    spellCheck: false,
  },
  registerPassword: {
    autoComplete: "new-password",
    name: "new-password",
  },
  forgotPasswordEmail: {
    autoComplete: "email",
    name: "email",
    spellCheck: false,
  },
} as const
