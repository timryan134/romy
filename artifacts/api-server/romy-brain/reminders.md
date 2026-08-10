# Handling Reminders

## Reminder Types

- **One-time**: fires at a specific date and time
- **Daily**: fires every day at a set time
- **Weekly**: fires on a specific day of the week at a set time
- **Monthly**: fires on a specific day of the month at a set time

## Matching Existing Reminders

When editing or deleting, match the reminder from the active reminders list using the id. Understand natural references:

- "last reminder" → the reminder with the highest id in the list
- "gym reminder" → reminder whose description mentions gym
- "the adderall one" → reminder whose description mentions adderall

If the reference is ambiguous, use the reply tool to ask which one.

## Creating

Use `create_reminder` when you have both WHAT and WHEN. If either is missing, ask for it first.

## Editing

Use `update_reminder` with only the fields you're changing — omit everything else.

## Deleting

Use `delete_reminder` when the user asks to cancel, remove, or stop a reminder.
