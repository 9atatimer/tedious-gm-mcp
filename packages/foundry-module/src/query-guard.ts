import { MODULE_ID } from './constants.js';

export type QueryHandler = (data: any, context?: unknown) => unknown;

/**
 * Wrap a query handler so it refuses calls that come through Foundry's user
 * queries. Why this is needed is explained where it is applied, at the end of
 * QueryHandlers.registerHandlers().
 */
export function refuseUserQueries(name: string, handler: QueryHandler): QueryHandler {
  return (data: any, context?: unknown) => {
    // Foundry 13 always passes a second argument, `{timeout}`, and never the
    // sender; the bridge calls with one. Any second argument means a user query.
    if (context !== undefined) {
      console.warn(`[${MODULE_ID}] Refused "${name}" sent through Foundry's user queries.`);
      throw new Error(`${name} can only be run by the MCP bridge on the gamemaster's own client.`);
    }
    return handler(data);
  };
}
