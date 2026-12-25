import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { createAppSocket } from '../lib/socket';

export default function TelegramChannelsPage() {
  const { getToken } = useAuth();
  const [channels, setChannels] = useState(null);

  useEffect(() => {
    const socket = createAppSocket(getToken);
    const apply = (data) => setChannels(data?.channels || []);
    socket.on('dashboard:init', (p) => apply(p.telegram));
    socket.on('telegram:init', apply);
    socket.on('telegram:update', apply);

    const timer = setTimeout(() => {
      apiFetch('/api/telegram/channels')
        .then((res) => setChannels((prev) => prev ?? (res?.data || res?.channels || [])))
        .catch(() => setChannels((prev) => prev ?? []));
    }, 2000);

    return () => {
      clearTimeout(timer);
      socket.disconnect();
    };
  }, [getToken]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">Telegram Integration</h1>
        <p className="text-textMuted text-sm">Configure channels where RoleNova monitors and broadcasts job listings.</p>
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-sm p-6 max-w-4xl">
        <h2 className="text-lg font-semibold text-textMain mb-4">Linked Channels</h2>
        {channels === null ? (
          <div className="animate-pulse h-12 bg-background rounded" />
        ) : channels.length === 0 ? (
          <p className="text-textMuted text-sm">No channels connected.</p>
        ) : (
          <div className="space-y-4">
            {channels.map((c, idx) => (
              <div key={c._id || idx} className="flex items-center justify-between p-4 bg-background border border-border rounded-lg">
                <div className="flex items-center gap-3">
                  <i className="fa-brands fa-telegram text-primary text-xl" />
                  <div>
                    <p className="font-medium text-textMain">{c.name || c.channelName || c.username}</p>
                    <p className="text-xs text-textMuted">Channel: {c.username || c.chatId}</p>
                  </div>
                </div>
                <span className="bg-success/10 text-success text-xs font-bold px-2 py-1 rounded-full uppercase">
                  {c.status || 'Active'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
