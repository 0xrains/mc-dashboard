import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env, getCorsOrigins } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createRateLimiter } from "./middleware/rateLimiter.js";
import { requestLogger } from "./middleware/requestLogger.js";
import routes from "./routes/index.js";
const app = express();
// IP detection yang benar di belakang reverse proxy (0 = langsung)
if (env.TRUST_PROXY > 0) {
    app.set("trust proxy", env.TRUST_PROXY);
}
// Security headers
app.use(helmet());
// CORS — hanya origin yang terdaftar
app.use(cors({
    origin: getCorsOrigins(),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: false,
}));
// JSON body parser dengan size limit
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
// Request logging
app.use(requestLogger);
// Rate limit public API (endpoint event memiliki rate limiter sendiri yang lebih ketat)
const publicRateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: env.PUBLIC_RATE_LIMIT,
});
app.use("/api", publicRateLimiter);
// Routes API
app.use("/api", routes);
// 404 + centralized error handler (HARUS di akhir)
app.use(notFoundHandler);
app.use(errorHandler);
export { app };
//# sourceMappingURL=app.js.map