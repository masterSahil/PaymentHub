export const DEFAULT_FETCH_TIMEOUT_MS = 15_000;

interface FetchJsonResult<T> {
  ok: boolean;
  status: number;
  data: T;
}

const inFlightGetRequests = new Map<string, Promise<FetchJsonResult<unknown>>>();

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function createAbortError(): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException("The operation was aborted.", "AbortError");
  }
  const err = new Error("The operation was aborted.");
  err.name = "AbortError";
  return err;
}

function raceWithExternalAbort<T>(
  promise: Promise<T>,
  externalSignal?: AbortSignal | null
): Promise<T> {
  if (!externalSignal) return promise;
  if (externalSignal.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    externalSignal.addEventListener("abort", onAbort, { once: true });

    promise.then(
      (value) => {
        externalSignal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        externalSignal.removeEventListener("abort", onAbort);
        reject(err);
      }
    );
  });
}

async function executeTimedJsonFetch<T>(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal | null
): Promise<FetchJsonResult<T>> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      cache: "no-store",
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, status: res.status, data };
  } catch (err: unknown) {
    if (timedOut) {
      throw new Error(
        "Request timed out while waiting for the server. Please try again."
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

/**
 * Executes a `fetch` with `cache: "no-store"`, automatic timeout cancellation,
 * and concurrent GET deduplication so React Strict Mode remounts or parallel mounts
 * reuse the in-flight request without canceling active sockets in DevTools.
 */
export async function fetchJsonWithTimeout<T = Record<string, unknown>>(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<FetchJsonResult<T>> {
  const {
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    signal: externalSignal,
    ...rest
  } = options;

  const method = (rest.method ?? "GET").toUpperCase();
  const canDeduplicate =
    method === "GET" &&
    rest.body === undefined &&
    rest.headers === undefined;

  if (!canDeduplicate) {
    return executeTimedJsonFetch<T>(url, rest, timeoutMs, externalSignal);
  }

  if (externalSignal?.aborted) {
    throw createAbortError();
  }

  let shared = inFlightGetRequests.get(url) as
    | Promise<FetchJsonResult<T>>
    | undefined;

  if (!shared) {
    shared = executeTimedJsonFetch<T>(url, rest, timeoutMs).finally(() => {
      if (inFlightGetRequests.get(url) === shared) {
        inFlightGetRequests.delete(url);
      }
    });
    inFlightGetRequests.set(url, shared as Promise<FetchJsonResult<unknown>>);
  }

  return raceWithExternalAbort(shared, externalSignal);
}
