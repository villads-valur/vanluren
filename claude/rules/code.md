# Code

Usual stack: TypeScript, NestJS/Express, React/React Native, TypeORM/Prisma/Drizzle, PostgreSQL.

## Quality

- Edit files with the Edit/Write tools (`replace_all` for repeated replacements), not `sed -i`, `perl -pi` or `python3` heredoc scripts: they shift line numbers and break the Edit tool's read state. `hooks/bash-guard.sh` blocks them
- Fix issues directly, no tech-debt or workaround files
- Clean up after implementing: remove unneeded changes, files and artifacts
- Handle the main errors and validations without over-optimising early
- Use the existing logging/monitoring (e.g. Sentry), and add explicit logging only where errors are anticipated
- Comment sparingly, only to explain a non-obvious WHY
- Avoid breaking changes: work around issues rather than adding migrations

## Readability

- Explicit `if/else` over complex or nested ternaries. Simple assignments like `const x = cond ? a : b` are fine
- Descriptive names in non-trivial lambdas (`item`, `folder`, `doc`), but `.map((f) => f.id)` is fine
- Early returns over deep nesting

## TypeScript

- No `any` or `as` casts. Type outside data as `unknown` and validate it where it comes in
- Model variants as a discriminated union (`{ status: "error"; error: Error }`), not a bag of optional fields that allows impossible combinations
- Make a `switch` over a union exhaustive with a `never` check in `default`, so a new variant fails the typecheck
- `satisfies` over `as` to check a value against a type

## Architecture

- Centralise business logic in the API and keep the frontend simple
- Prefer pure functions and basic components
- Default to React's built-in state and custom hooks over state libraries
- Small saves that are easy to undo show at once (optimistic updates), and roll back with a message if they fail. Wait for the server only when it can't be undone or only the server can decide
- Feature-based folders with colocated files

## Naming

Project conventions first, then:

| Type                | Convention       |
| ------------------- | ---------------- |
| File names          | kebab-case       |
| Components          | PascalCase       |
| Functions/variables | camelCase        |
| Constants           | UPPER_SNAKE_CASE |

Imports: follow the project, and prefer path aliases.
