<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## NAS Web release rules

- Build every NAS Web release from one current, shared release baseline that includes the existing deployed features and the new change. Never build directly from an older chat checkout or feature-only snapshot.
- Before deployment, record the current NAS `qjhy-web` image tag and image digest. Abort if either the Compose file or running Web image changed after preparation.
- Use a unique immutable image tag for every release; do not deploy `latest`.
- Run the production build, TypeScript checks, route parity checks, and focused regression checks for the changed feature plus existing critical routes. For the goals module, verify `resolve-period`, deferred loading UI, authenticated API behavior, and the `/goals` route.
- Restart only the approved service. For Web-only changes, keep Worker and PostgreSQL container IDs, start times, and restart counts unchanged.
- Keep performance fixes in the shared committed release baseline before later chats deploy other modules. A later module release must be rebuilt on top of that baseline rather than replacing it with an older image.

## Git workflow & project docs

- Develop directly on `main` in the shared workspace (`/Users/zhangjin/qjhy-pro`). Do not create feature branches or git worktrees unless explicitly requested, to avoid unmerged changes or stale-snapshot deployments.
- Read `CLAUDE.md` (and the relevant module's `src/modules/<feature>/CLAUDE.md`) for architecture conventions, NAS deployment details, and module-specific pitfalls before modifying business logic.
