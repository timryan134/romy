import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import entriesRouter from "./entries";
import ideasRouter from "./ideas";
import categoriesRouter from "./categories";
import storiesRouter from "./stories";
import storyCategoriesRouter from "./storyCategories";
import storageRouter from "./storage";
import linksRouter from "./links";
import linkCategoriesRouter from "./linkCategories";
import periodLogsRouter from "./periodLogs";
import hotThoughtsRouter from "./hotThoughts";
import meditationStagesRouter from "./meditationStages";
import experiencesRouter from "./experiences";
import experienceCategoriesRouter from "./experienceCategories";
import habitsRouter from "./habits";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(entriesRouter);
router.use(ideasRouter);
router.use(categoriesRouter);
router.use(storiesRouter);
router.use(storyCategoriesRouter);
router.use(storageRouter);
router.use(linksRouter);
router.use(linkCategoriesRouter);
router.use(periodLogsRouter);
router.use(hotThoughtsRouter);
router.use(meditationStagesRouter);
router.use(experiencesRouter);
router.use(experienceCategoriesRouter);
router.use(habitsRouter);

export default router;
