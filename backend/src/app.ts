import express from "express";
import cors from "cors";
import usersRoute from "./routes/usersRoute";
import templateRouter from "./routes/templateRoute";
import contractAnalyzerRouter from "./routes/contractAnalyzer.route";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/v1/users", usersRoute);
app.use("/api/v1/templates", templateRouter);
app.use("/api/v1/contracts", contractAnalyzerRouter);

export default app;
