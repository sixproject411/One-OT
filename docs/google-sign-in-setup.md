# Google Sign-In Setup

<<<<<<< HEAD
> Status deployment ini: provider Google sudah aktif, OAuth client web dibuat otomatis oleh Firebase, dan consent screen berstatus **In production**. Langkah di bawah dipertahankan sebagai dokumentasi.

## Firebase Console

1. Open Firebase Console for `six-project-ot-integrate-8b707`.
2. Go to **Authentication** > **Sign-in method**.
3. Enable **Google**, choose support email, then save.
4. Go to **Authentication** > **Settings** > **Authorized domains**.
5. Add `localhost` for development and `ot-upa-insight.vercel.app` for production (add a custom domain too if you use one).
=======
## Firebase Console

1. Open Firebase Console for `ot-upa-insight`.
2. Go to **Authentication** > **Sign-in method**.
3. Enable **Google**, choose support email, then save.
4. Go to **Authentication** > **Settings** > **Authorized domains**.
5. Add `localhost` for development and `upapdn.homes` for production.
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
6. Keep **one account per email address** enabled. Do not allow multiple accounts with the same email.

## Expected Account Behavior

- First Google sign-in creates one Firebase Auth user and a minimal `users/{uid}` profile.
- Existing email/password users must enter their password before the pending Google credential is linked.
- After linking, email/password and Google resolve to the same Firebase UID and Firestore profile.

## Verification

1. Open `/auth/login` and select **Continue with Google**.
2. Open `/auth/register` and select **Sign up with Google**.
3. Confirm a new Google account creates one `users/{uid}` document.
4. For an existing password account using the same email, choose Google, then sign in with password. Confirm the next Google sign-in enters the same account.
