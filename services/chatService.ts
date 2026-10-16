import { io, Socket } from "socket.io-client";
import { ChatMessage, ChatSession, UserRole } from "../types";

class ChatService {
  private socket: Socket | null = null;
  private listeners: Set<(msg: ChatMessage) => void> = new Set();
  private sessionListeners: Set<(session: ChatSession) => void> = new Set();
  private allSessionsListeners: Set<(sessions: ChatSession[]) => void> = new Set();

  connect(userId: string, userEmail: string, role: UserRole) {
    if (this.socket) return;

    this.socket = io({ withCredentials: true });

    this.socket.on("connect", () => {
      this.socket?.emit("join", { userId, userEmail, role });
    });

    this.socket.on("new_message", (msg: ChatMessage) => {
      this.listeners.forEach((l) => l(msg));
    });

    this.socket.on("session_data", (session: ChatSession) => {
      this.sessionListeners.forEach((l) => l(session));
    });

    this.socket.on("session_updated", (session: ChatSession) => {
      this.sessionListeners.forEach((l) => l(session));
    });

    this.socket.on("all_sessions", (sessions: ChatSession[]) => {
      this.allSessionsListeners.forEach((l) => l(sessions));
    });
  }

  sendMessage(msg: ChatMessage) {
    this.socket?.emit("send_message", msg);
  }

  markRead(sessionId: string, role: UserRole) {
    this.socket?.emit("mark_read", { sessionId, role });
  }

  onMessage(callback: (msg: ChatMessage) => void) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  onSession(callback: (session: ChatSession) => void) {
    this.sessionListeners.add(callback);
    return () => this.sessionListeners.delete(callback);
  }

  onAllSessions(callback: (sessions: ChatSession[]) => void) {
    this.allSessionsListeners.add(callback);
    return () => this.allSessionsListeners.delete(callback);
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
  }
}

export const chatService = new ChatService();
