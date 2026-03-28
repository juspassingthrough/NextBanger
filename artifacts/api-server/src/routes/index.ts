import { Router, type IRouter } from "express";
import healthRouter from "./health";
import allPostsRouter from "./all-posts";
import betRouter from "./bet";

const router: IRouter = Router();

router.use(healthRouter);
router.use(allPostsRouter);
router.use("/bet", betRouter);

export default router;
