import { Router, type IRouter } from "express";
import healthRouter from "./health";
import allPostsRouter from "./all-posts";

const router: IRouter = Router();

router.use(healthRouter);
router.use(allPostsRouter);

export default router;
