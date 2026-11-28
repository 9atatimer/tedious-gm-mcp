/**
 * Typed routes for messages the Foundry module sends unprompted
 * (ARCHITECTURE.npc-dialog.md, "Hearing the table").
 *
 * A route runs only for messages from the registered Foundry socket, so a
 * second connected client cannot drive it. Types with no route are left for
 * the connector's existing handlers.
 */

export type TypedHandler = (data: unknown) => Promise<void> | void;

export type RouteResult = 'handled' | 'refused' | 'unrouted';

export async function routeTypedMessage(
  handlers: ReadonlyMap<string, TypedHandler>,
  message: { readonly type?: unknown; readonly data?: unknown },
  fromRegisteredSocket: boolean,
): Promise<RouteResult> {
  const handler = typeof message.type === 'string' ? handlers.get(message.type) : undefined;
  if (!handler) return 'unrouted';
  if (!fromRegisteredSocket) return 'refused';
  await handler(message.data);
  return 'handled';
}
