import { Router, type IRouter } from "express";
import { requireAuth } from "../middleware/requireAuth";

// ── Public routes (no session required) ───────────────────────────────────────
import healthRouter from "./health";
import authRouter from "./auth";
import configRouter from "./config";
import costsRouter from "./costs";
import choresRouter from "./chores";
import adminSeedRouter from "./adminSeed";
import vcardRouter from "./vcard";

// ── Protected routes (requireAuth applied below) ───────────────────────────────
import entriesRouter from "./entries";
import ideasRouter from "./ideas";
import categoriesRouter from "./categories";
import storiesRouter from "./stories";
import storyCategoriesRouter from "./storyCategories";
import storageRouter from "./storage";
import linksRouter from "./links";
import linkCategoriesRouter from "./linkCategories";
import hotThoughtsRouter from "./hotThoughts";
import meditationStagesRouter from "./meditationStages";
import experiencesRouter from "./experiences";
import experienceCategoriesRouter from "./experienceCategories";
import habitsRouter from "./habits";
import emailRecipientsRouter from "./emailRecipients";
import emailScheduleRouter from "./emailSchedule";
import meditationSoundsRouter from "./meditationSounds";
import photosRouter from "./photos";
import emailAiRouter from "./emailAi";
import householdRouter from "./household";
import remindersRouter from "./reminders";
import profileRouter from "./profile";
import romyBrainRouter from "./romyBrain";
import fulfillmentNeedsRouter from "./fulfillmentNeeds";
import shoppingRouter from "./shopping";
import tasksRouter from "./tasks";
import eventsRouter from "./events";
import reportsRouter from "./reports";
import { scheduleAiRouter } from "./scheduleAi";
import homeManagementRouter from "./homeManagement";
import memoriesRouter from "./memories";

const router: IRouter = Router();

// Public — must come before requireAuth
router.use(healthRouter);
router.use(authRouter);
router.use(configRouter);
router.use(adminSeedRouter);
router.use(vcardRouter);

// All routes below require an authenticated session
router.use(requireAuth);

router.use(costsRouter);
router.use(choresRouter);
router.use(entriesRouter);
router.use(ideasRouter);
router.use(categoriesRouter);
router.use(storiesRouter);
router.use(storyCategoriesRouter);
router.use(storageRouter);
router.use(linksRouter);
router.use(linkCategoriesRouter);
router.use(hotThoughtsRouter);
router.use(meditationStagesRouter);
router.use(experiencesRouter);
router.use(experienceCategoriesRouter);
router.use(habitsRouter);
router.use(emailRecipientsRouter);
router.use(emailScheduleRouter);
router.use(meditationSoundsRouter);
router.use(photosRouter);
router.use(emailAiRouter);
router.use(householdRouter);
router.use(remindersRouter);
router.use(profileRouter);
router.use(romyBrainRouter);
router.use(fulfillmentNeedsRouter);
router.use(shoppingRouter);
router.use(tasksRouter);
router.use(eventsRouter);
router.use(reportsRouter);
router.use(scheduleAiRouter);
router.use(homeManagementRouter);
router.use(memoriesRouter);

export default router;
