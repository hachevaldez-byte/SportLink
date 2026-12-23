export interface WsSocketLike {
  readyState: number;
  send(data: string): void;
  on(event: string, listener: (...args: unknown[]) => void): void;
}

interface WsClient {
  socket: WsSocketLike;
  userId?: string;
  torneoId?: string;
}

const clients = new Set<WsClient>();

export function registerWsClient(client: WsClient) {
  clients.add(client);
  client.socket.on('close', () => {
    clients.delete(client);
  });
}

export function broadcastToUser(userId: string, event: string, payload: unknown) {
  const message = JSON.stringify({ event, payload, ts: new Date().toISOString() });
  for (const c of clients) {
    if (c.userId === userId && c.socket.readyState === 1) {
      c.socket.send(message);
    }
  }
}

export function broadcastToTournament(torneoId: string, event: string, payload: unknown) {
  const message = JSON.stringify({ event, payload, ts: new Date().toISOString() });
  for (const c of clients) {
    if ((!c.torneoId || c.torneoId === torneoId) && c.socket.readyState === 1) {
      c.socket.send(message);
    }
  }
}
