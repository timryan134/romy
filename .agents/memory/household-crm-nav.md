---
name: Household CRM nav structure
description: The three-tab nav layout and where legacy trackers live in the rebuilt Romy app
---

The main nav is: **People · Romy · Settings**

- **People**: contact list → contact profile with 7 sub-tabs (Overview, Messages, Todos, Schedule, Projects, Goals, Reminders). Contact CRUD lives in the household API routes. All child routes scope by BOTH resource ID and contactId to prevent cross-contact access.
- **Romy**: simplified message threads — Tim / Mikenzie / Group. No Memory inner tab. Send-from-Romy and Send-Report buttons still present.
- **Settings**: two sections — Romy Settings form (household context for AI), and Legacy accordion containing all the old tracker components (Tim's Tracker, Mikenzie's Tracker, Emotions, Ideas, Stories, Videos, Experiences, Hot Thoughts, Photos, Goals). Clicking a legacy item sets the AppTab state to that legacy value and a "← Back to Settings" link appears.

**Why:** Task #13 stripped the AI brain/memory system to build a clean CRM foundation first. AI will be re-added as a later layer on top of contact data.

**How to apply:** When adding new top-level features, decide if they belong in People (contact-centric), Romy (messaging/AI), or Settings (configuration/legacy).
