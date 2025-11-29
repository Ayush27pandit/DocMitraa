import express from "express";
import { contractAnalyzerController } from "../controllers/contractAnalyzer.controller";

const contractAnalyzerRouter = express.Router();

contractAnalyzerRouter.post("/analyze", contractAnalyzerController);

export default contractAnalyzerRouter;
