# Auth UI/UX Design

## Goal

Make `/auth/login`, `/auth/register`, and `/auth/forgot-password` feel like a trustworthy OT-UPA Insight access flow while improving keyboard, screen-reader, browser-autofill, loading, and error recovery behavior.

## Decisions

- Use a centered, single-column B2B form with a subtle OT-UPA Insight brand lockup.
- Keep all six registration fields. Position remains required during registration.
- Show server failures inline first. Toasts remain secondary confirmation only.
- Keep email/password Firebase authentication and existing redirect behavior unchanged.
- Do not add SSO, passkeys, social login, CAPTCHA, password strength rules, or a multi-step register flow.

## Interface

### Shared shell

`AuthShell` owns page structure: `main`, branded top row, theme control, heading, description, and form card. Pages supply a title, description, optional compact size, and content. It replaces three copy-pasted centered-card layouts.

The shell uses restrained entry feedback: opacity plus `translateY(8px)` over 200ms. Reduced-motion users receive opacity-only feedback.

### Form feedback

`AuthFormAlert` renders persistent, focusable feedback inside a form:

- error: `role="alert"`, destructive styling, focus when a server failure occurs
- success: `role="status"`, polite live announcement, used by forgot-password after reset email is accepted

Client validation stays in React Hook Form. Form submission uses `shouldFocusError: true`. Each form stores a server message, clears it before a new request, and does not clear entered values on failure.

### Fields

All authentication fields get stable semantic attributes for browser password managers and mobile keyboards:

- Login email: `name="email"`, `autoComplete="username"`, `spellCheck={false}`
- Login password: `name="password"`, `autoComplete="current-password"`
- Register full name: `name="name"`, `autoComplete="name"`
- Register employee ID: `name="idNumber"`, `autoComplete="off"`
- Register phone: `name="tel"`, `autoComplete="tel"`, `inputMode="tel"`, `spellCheck={false}`
- Register position: `name="position"`, `autoComplete="organization-title"`
- Register email: `name="email"`, `autoComplete="email"`, `spellCheck={false}`
- Register password: `name="new-password"`, `autoComplete="new-password"`
- Reset email: `name="email"`, `autoComplete="email"`, `spellCheck={false}`

The password visibility control stays focusable, exposes accurate dynamic accessible labels, and has an `aria-pressed` state.

### Loading and motion

`AuthFormSkeleton` matches the branded centered shell rather than the dashboard card skeleton. Submit buttons show a small spinner and use ellipsis typography during active submission. Press feedback is subtle: scale `0.97` over 160ms, transform/background/color/border/shadow only. No new route-animation library is added.

### Recovery

Forgot-password success replaces the form with persistent instructions showing the submitted address and an explicit send-another-link action. Existing login return URL validation remains unchanged.

## Verification

- Run `pnpm lint`, `npx tsc --noEmit`, and `pnpm build`.
- Manual QA at 360px and desktop in light/dark themes.
- Keyboard QA: logical tab order, visible focus, password toggle reachable, Enter submits.
- Autofill QA: browser recognizes current/new password fields.
- Error QA: invalid fields receive focus; server failures remain visible inside form.
- Recovery QA: forgot-password success state remains visible and supports resend.
