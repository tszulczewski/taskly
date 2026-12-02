import "server-only";
import {
  type ApiResponse,
  ForbiddenError,
  hasCsrfHeader,
  mapError,
  type ResponseSchema,
  UnauthorizedError,
  ValidationError,
} from "@taskly/core";
import { getSessionUser } from "@taskly/core/server";
import { describeError } from "./log-error";

type Handler<Ctx, T> = (req: Request, ctx: Ctx) => Promise<T>;

export type ApiHandlerOptions<T> = {
  /** Checks the success `data` before it is sent; the parsed value (unknown keys stripped) is sent. */
  response?: ResponseSchema<T>;
};

/**
 * Thrown when a handler's result fails its response schema. It is not a `ZodError`, so `mapError`
 * turns it into the generic 500, never a 400 with field errors, and it carries no response values.
 */
class OutputContractError extends Error {}

function checkOutput<T>(schema: ResponseSchema<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) throw new OutputContractError();
  return result.data;
}

function logFailure(req: Request, error: unknown): void {
  const route = `${req.method} ${new URL(req.url).pathname}`;
  // The output's ZodError would hold row values (titles, descriptions), so it is never logged.
  if (error instanceof OutputContractError) {
    console.error(`Response failed its output contract: ${route}`);
  } else {
    // Never the error itself: a DrizzleQueryError's message holds the SQL params.
    console.error(`Unhandled API error: ${route}: ${describeError(error)}`);
  }
}

/**
 * Wraps a Route Handler: CSRF header check on mutations, error → status mapping,
 * `{ ok, data }` envelope, and the optional output check (`options.response`).
 * Routes must not write their own try/catch.
 */
export function apiHandler<Ctx = unknown, T = unknown>(
  fn: Handler<Ctx, NoInfer<T>>,
  options: ApiHandlerOptions<T> = {},
) {
  const { response } = options;
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      if (!hasCsrfHeader(req)) throw new ForbiddenError();
      const result = await fn(req, ctx);
      const data = response ? checkOutput(response, result) : result;
      return Response.json({ ok: true, data } satisfies ApiResponse<unknown>);
    } catch (error) {
      const { status, body } = mapError(error);
      if (status >= 500) logFailure(req, error);
      return Response.json(body, { status });
    }
  };
}

/** Resolves the Better Auth session user or throws UnauthorizedError (401). */
export async function requireUser(req: Request) {
  const user = await getSessionUser(req.headers);
  if (!user) throw new UnauthorizedError();
  return user;
}

/**
 * The request body as `unknown`, for core to parse with its Zod schema. A body that is not JSON
 * (or is missing) is a 400, not the generic 500 that `req.json()`'s SyntaxError would give.
 */
/** A body that may be left out (a DELETE): none is `undefined`; one sent must be JSON. */
export async function readOptionalJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text === "") return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ValidationError("Invalid JSON body");
  }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("Invalid JSON body");
  }
}
