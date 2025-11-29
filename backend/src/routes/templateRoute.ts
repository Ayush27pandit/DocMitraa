import express from "express";
import { invoiceController } from "../controllers/templateContoller/invoiceController";
import { contractSummarizeController } from "../controllers/templateContoller/contractSummarizeController";

const templateRouter = express.Router();

templateRouter.post("/invoice", invoiceController);
templateRouter.post("/contract-summarize", contractSummarizeController);
export default templateRouter;
