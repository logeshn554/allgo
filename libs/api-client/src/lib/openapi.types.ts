/**
 * Placeholder OpenAPI paths definition.
 * Overwrite via `pnpm openapi:export` + `openapi-typescript` as API routes expand.
 */
export interface paths {
  '/api/health': {
    get: {
      responses: {
        200: {
          content: {
            'application/json': {
              status: string;
            };
          };
        };
      };
    };
  };
}
