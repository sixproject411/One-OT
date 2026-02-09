---
description: Stage all changes, generate a conventional commit message, and push to GitHub.
agent: build
---
I want you to automate the deployment of my current changes. Please follow these steps:

1. **Stage Changes:** Run `git add .` to ensure all new files and modifications are included.
2. **Analyze:** Run `git diff --cached` to understand what has changed.
3. **Generate Message:** Based on the diff, write a professional commit message using the **Conventional Commits** format (e.g., `feat:`, `fix:`, `refactor:`, or `docs:`).
4. **Commit:** Execute `git commit -m "[your generated message]"`.
5. **Push:** Execute `git push`.

Summarize the changes you committed and confirm once the push is successful.