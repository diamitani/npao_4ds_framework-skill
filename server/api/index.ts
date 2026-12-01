/**
 * Vercel serverless entry. The project root is `server/`.
 * Requests may arrive as /health or /api/health depending on rewrite handling,
 * so the same app is mounted at both "/" and "/api".
 */
import { Hono } from "hono";
import { handle } from "hono/vercel";
import { app as routes } from "../src/app.js";

export const config = { runtime: "nodejs" };

const app = new Hono();
app.route("/", routes);
app.route("/api", routes);

const handler = handle(app);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
export const HEAD = handler;

export default handler;
export { app };
