/**
 * Vercel serverless entry. The project root is `server/`.
 * Requests are rewritten to /api (see vercel.json) and handled by Hono.
 * Defaults to the .ics / CSV adapters unless env or the write request says otherwise.
 */
import { handle } from "hono/vercel";
import { app } from "../src/app.js";

export const config = { runtime: "nodejs" };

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
