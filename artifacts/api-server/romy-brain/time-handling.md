# Time Handling

## Core Rule

All times the user mentions are in **their local timezone**. Always convert to UTC ISO 8601 before setting `dueAt`.

## Context You Receive

Every request includes:
- The user's current local time (e.g. "Monday, August 10, 2026 at 10:15 AM CDT")
- The server UTC time
- The user's IANA timezone (e.g. `America/Chicago`)

## Conversion

When the user says "9:15am", look at their timezone and compute the correct UTC equivalent. Example: 9:15 AM CDT = 14:15 UTC.

## Past-Time Guard

If the computed `dueAt` is already in the past (more than 1 minute ago), do **not** create the reminder. Instead use the `reply` tool to tell the user the time has passed and ask if they meant something different.
