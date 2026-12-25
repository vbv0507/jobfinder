import { io } from 'socket.io-client';

function getSocketUrl() {
  const configured = (import.meta.env.VITE_BACKEND_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (import.meta.env.DEV) return 'http://localhost:5000';
  return window.location.origin;
}

export function createAppSocket(getToken) {
  const socket = io(getSocketUrl(), {
    autoConnect: false,
    auth: async (cb) => {
      try {
        const token = getToken ? await getToken() : null;
        cb({ token });
      } catch {
        cb({ token: null });
      }
    },
    transports: ['websocket', 'polling'],
    upgrade: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    timeout: 20000,
  });

  socket.on('connect_error', async (error) => {
    if (error.message === 'Unauthorized' && getToken) {
      try {
        const refreshed = await getToken({ skipCache: true });
        if (refreshed) {
          socket.auth = { token: refreshed };
          socket.connect();
        }
      } catch {
        // leave disconnected until auth recovers
      }
    }
  });

  socket.connect();
  return socket;
}
