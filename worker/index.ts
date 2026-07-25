import handler from "vinext/server/app-router-entry";

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export default {
  fetch(request: Request, env: unknown, context: ExecutionContext) {
    return handler.fetch(request, env, context);
  },
};
