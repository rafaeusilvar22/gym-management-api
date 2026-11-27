---
name: validar-gym-management-api
description: Use when changing code in the gym-management-api project to validate the implementation with lint, type checking, unit tests and integration tests before reporting the task as done.
---

# Validate gym-management-api

Use this skill whenever a change in the `gym-management-api` project is ready, before saying the task is complete.

## When to use

- After creating or editing files in `src/`, `test/`, `prisma/` or the Vitest configuration files.
- After changing the Prisma schema and regenerating the client.
- Before claiming that an endpoint, guard or business rule works.

## Steps

1. **Generate the Prisma client** if the schema changed:
   `npx prisma generate`
2. **Type check:**
   `npx tsc --noEmit`
3. **Lint:**
   `npm run lint`
4. **Unit tests:**
   `npm test`
5. **Integration tests** (require the Docker Postgres running, via `npm run db:up`):
   `npm run test:integration`
6. **Build**, when the change affects production code:
   `npm run build`

Run the steps in order. If a step fails, fix the cause before moving on to the next one.

## Rules

- Only say the implementation is validated when the relevant steps passed in this run. Do not reuse results from earlier runs.
- If a test fails, show the error message and the likely cause. Do not change a test just to make it pass without telling the user and explaining why.
- If the error is `Cannot find native binding` or similar, `node_modules` probably contains binaries from another operating system. In that case, do not reinstall on your own: ask the user to run `rm -rf node_modules && npm install` on their Mac.
- If Postgres is not running, integration tests fail with connection errors. Tell the user to run `npm run db:up` before retrying.
- Do not run `prisma migrate`, `seed:admin` or any command that changes the development database without asking first.
- When reporting, state which steps ran, how many tests passed and which failed. If a step cannot be run in the current environment, say so explicitly.

## Report format

- Lint: passed or failed (with errors)
- Types: passed or failed
- Unit tests: X of Y
- Integration tests: X of Y
- Pending: what the user needs to run or fix
