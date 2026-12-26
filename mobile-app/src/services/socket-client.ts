import { io, type Socket } from "socket.io-client";
import { env } from "@/config/env";
import { secureStorage } from "@/services/secure-storage";

/**
 * Socket.IO client manager for the backend `/realtime` namespace.
 * Authenticates via `handshake.auth.token` and never logs access tokens.
 */
let socketInstance: Socket | null = null;
let authErrorListener: ((message: string) => void) | null = null;

export function setRealtimeAuthErrorListener(listener: ((message: string) => void) | null): void {
  authErrorListener = listener;
}

export async function connectRealtimeSocket(explicitToken?: string): Promise<Socket | null> {
  const token = explicitToken ?? (await secureStorage.getAccessToken());
  if (!token) {
    disconnectRealtimeSocket();
    return null;
  }

  if (socketInstance) {
    socketInstance.auth = { token };
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  const socket = io(`${env.socketUrl}${env.socketNamespace}`, {
    autoConnect: false,
    transports: ["websocket"],
    auth: { token },
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });

  socket.on("auth:error", (payload?: { message?: string }) => {
    const safeMessage =
      typeof payload?.message === "string" && payload.message.trim().length > 0
        ? payload.message
        : "Realtime authentication failed.";
    authErrorListener?.(safeMessage);
  });

  socket.connect();
  socketInstance = socket;
  return socket;
}

/**
 * Updates the Socket.IO handshake token after a refresh rotation and reconnects cleanly.
 */
export function updateRealtimeSocketToken(nextAccessToken: string): void {
  if (!socketInstance) return;
  socketInstance.auth = { token: nextAccessToken };
  if (socketInstance.connected) {
    socketInstance.disconnect();
  }
  socketInstance.connect();
}

export function getRealtimeSocket(): Socket | null {
  return socketInstance;
}

export function disconnectRealtimeSocket(): void {
  if (socketInstance) {
    socketInstance.removeAllListeners("auth:error");
    socketInstance.disconnect();
    socketInstance = null;
  }
}
