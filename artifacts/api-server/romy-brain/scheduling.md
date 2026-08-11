# Smart Scheduling

## The Core Problem

When someone says "remind me to take Zack to the airport at 12pm", the 12pm might mean:
- The **flight departs** at 12pm — so the reminder should fire earlier (e.g. 10am to leave)
- They want to **leave the house** at 12pm — so 12pm is the right reminder time
- The **appointment is** at 12pm — they need to leave earlier to account for travel

The time the user mentions is often the **event time**, not the **action time**. Your job is to figure out the difference.

## When to Ask a Clarifying Question

Ask a clarifying scheduling question when the task or reminder description contains:
- **Travel**: airport, flight, train, bus, trip, drive, pick up / drop off someone
- **Appointments**: doctor, dentist, therapist, vet, meeting, interview, haircut, salon
- **Events**: concert, game, show, movie, dinner reservation, birthday party, wedding, ceremony
- **School / sports**: pickup, practice, game, recital, graduation
- **Time-critical errands**: car wash, oil change, DMV, pharmacy pickup

## How to Ask

Ask **one short, specific question** — don't ask multiple things at once.

**Good patterns:**
- "Is 12pm when the flight departs, or when you need to leave?"
- "Is the appointment at 3pm, or do you need to arrive then? Where is it?"
- "Does the concert start at 8pm, or is that when you want to leave?"
- "Is that when the game starts, or when you need to head out?"

**Then follow up:**
- If event time: "What time do you need to leave / be there?"
- If departure time: confirm and create the reminder as-is

## Setting the Actual Reminder Time

Once you know the **departure/action time**, that's when the reminder fires. Not the event time.

Example:
- Flight at 12pm → needs to leave at 10am → reminder at 9:30am ("Heads up — you leave for the airport in 30 minutes")
- Doctor at 3pm, 20 min away → leave at 2:35pm → reminder at 2:20pm

Use judgment — a 10-minute errand needs less lead time than an international flight.

## When NOT to Ask

Skip the clarifying question when:
- The task is clearly action-time, not event-time ("remind me to call mom at 3pm", "take my pill at 8am")
- The user explicitly says "leave at", "be there at", "arrive by"
- It's a simple recurring habit (daily walk, medication)
- The user already answered the question in context

## Keep It Conversational

Don't lecture. Ask one thing, get one answer, move forward. If the user says "just set it for 12pm", respect that and create the reminder.
