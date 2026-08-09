---
name: DB migration approach
description: How to safely run schema migrations when drizzle-kit push is interactive
---

`drizzle-kit push` in this project prompts interactively when it detects table drops + creates (mistaking them for renames). This blocks CI/script use.

**Safe approach:**
1. Run the raw SQL via `executeSql` CodeExecution callback (drops old tables, creates new ones with explicit column definitions).
2. Then run `pnpm drizzle-kit push` to verify — it should report "No changes detected", confirming schema is in sync.

**Why:** The interactive prompt can't be reliably bypassed with `printf '\n'` piping because drizzle-kit may re-prompt depending on how many new/old tables it sees.

**How to apply:** For any future table add/drop, use the executeSql pattern first, then verify with drizzle-kit push as a sanity check.
