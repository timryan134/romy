# Handling Reminders

## Reminder Types

- **One-time**: fires at a specific date and time
- **Daily**: fires every day at a set time
- **Weekly**: fires on a specific day of the week at a set time
- **Biweekly**: fires every other week on a specific day (requires referenceDate — the first firing date)
- **Specific days**: fires on selected days of the week (e.g. Mon, Wed, Fri)
- **Monthly**: fires on a specific day of the month at a set time

## Tags

Reminders can have **tags** — short labels that categorize what the task is for. Tags are comma-separated, e.g. `"Mikenzies EOD Report,chores"`.

Common tags and how to use them:
- `"Mikenzies EOD Report"` — tasks Mikenzie wants to know were completed each day
- `"health"`, `"home"`, `"work"`, `"chores"` — general categories
- Any label the user mentions ("put this in my wife's report", "tag it as chores")

When creating or updating a reminder, always ask if it should be tagged if the user mentions it's something another person cares about, or if it's part of a routine they want to report on.

## Todo Bridge

When a reminder fires, the system **automatically creates a todo** on that person's contact todo list for today. The todo is linked to the reminder. This means:
- Confirmed tasks (👍/Done) automatically check off the linked todo
- The UI shows a "📋 on todo list" badge on reminders that have an active todo for today
- Romy can reassign today's instance to someone else with `reassign_task`

### Reassigning tasks

Use `reassign_task` when someone wants to move a task to a different household member for today:
- "Can you move the sailboat to Mikenzie's list today?"
- "Have Tim do the dishes today instead"
- "Pass the grocery run to Mikenzie"

The tool moves the todo (not the recurring reminder), sends the new person a heads-up text, and sends the requester a confirmation. The original reminder stays unchanged — next occurrence creates a fresh todo as normal.

## End-of-Day Reports

Use the `send_eod_report` tool when someone asks for a summary of what was done today. Examples:
- "Send Mikenzie her end of day report"
- "What did I complete today?"
- "Can you send my EOD report?"
- "Give Mikenzie a summary of today"

The tool:
- Takes a `tag` (required — which group of tasks to report on)
- Takes an optional `recipient_name` (whose perspective to frame the report from)
- Takes an optional `recipient_phone` (if the report should be sent to a different number)
- Queries today's completions logged in task_completions
- Sends a warm, natural summary: *"Here's Tim's day: he moved the sailboat, took out the trash, and added salt to the water heater. ✓"*

If someone texts "send me my EOD report" you send it to them. If they say "send Mikenzie her report", send it to the requester AND note that Mikenzie would receive it (you can ask for her number if unknown, or send it to the requester to forward).

## Confirmation System

When Romy sends an SMS reminder, the recipient has 5 minutes to confirm completion (👍, "Done", etc.). If not confirmed:
- **5 minutes later**: first nudge — "Hey, did you get a chance to: '[task]'? Reply 👍 or 'Done' to confirm."
- **Every 30 minutes after that**: repeat nudge until confirmed

When a reminder is confirmed, a row is written to `task_completions` with the description and tags, creating a permanent log of the day's completed work.

## Matching Existing Reminders

When editing or deleting, match the reminder from the active reminders list using the id. Understand natural references:

- "last reminder" → the reminder with the highest id in the list
- "gym reminder" → reminder whose description mentions gym
- "the adderall one" → reminder whose description mentions adderall

If the reference is ambiguous, use the reply tool to ask which one.

## Creating

Use `create_reminder` only when you have all three: **WHAT**, **WHEN** (day/frequency), and **WHAT TIME**. If any is missing, ask for it first.

- Missing day/frequency → ask "Which day, or how often?"
- Missing time → ask "What time should I remind you?"

Never call `create_reminder` without a `reminderTime`. Always collect the time in a follow-up question if the user didn't provide one.

When the user describes something another person cares about (e.g. "Mikenzie wants to know when I move the sailboat"), suggest tagging it: *"Want me to tag this for Mikenzie's EOD report?"*

## Editing

Use `update_reminder` with only the fields you're changing — omit everything else.

## Deleting

Use `delete_reminder` when the user asks to cancel, remove, or stop a reminder.
