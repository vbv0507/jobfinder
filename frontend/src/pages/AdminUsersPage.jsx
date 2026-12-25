import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch('/admin/api/users');
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function runAction(userId, action, confirmText) {
    if (!window.confirm(confirmText)) return;
    try {
      await apiFetch(`/admin/api/users/${userId}/${action}`, { method: 'POST' });
      await loadUsers();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-textMain">User Management</h1>
        <p className="text-sm text-textMuted mt-1">Manage administrators and viewers across RoleNova.</p>
      </div>

      <div className="bg-surface rounded-xl shadow-sm border border-border overflow-x-auto">
        {loading ? (
          <div className="px-6 py-8 text-center text-textMuted text-sm"><i className="fa-solid fa-spinner fa-spin mr-2" />Loading users...</div>
        ) : error ? (
          <div className="px-6 py-8 text-center text-error text-sm">{error}</div>
        ) : users.length === 0 ? (
          <div className="px-6 py-8 text-center text-textMuted text-sm">No users found.</div>
        ) : (
          <table className="w-full text-sm text-left text-textMuted">
            <thead className="text-xs text-textMain uppercase bg-surfaceHover">
              <tr>
                <th className="px-6 py-4">User</th>
                <th className="px-6 py-4">Role</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Extended Access</th>
                <th className="px-6 py-4">Last Login</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-surfaceHover/50">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <img src={u.imageUrl || '/logos/default.svg'} alt="" className="w-10 h-10 rounded-full bg-surfaceHover object-cover" />
                      <div>
                        <div className="font-medium text-textMain">{u.fullName}</div>
                        <div className="text-xs text-textMuted">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${u.role === 'admin' ? 'bg-purple-900/40 text-purple-300' : 'bg-blue-900/40 text-blue-300'}`}>
                      {(u.role || 'viewer').toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center gap-1.5 text-textMain">
                      <span className={`w-2 h-2 rounded-full ${u.isActive ? 'bg-success' : 'bg-error'}`} />
                      {u.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {u.role === 'admin' ? (
                      <span className="text-xs">N/A (Admin)</span>
                    ) : (
                      <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${u.viewAccess === 'granted' ? 'bg-success/10 text-success' : u.viewAccess === 'requested' ? 'bg-warning/10 text-warning' : 'bg-surfaceHover text-textMuted'}`}>
                        {(u.viewAccess || 'none').toUpperCase()}
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-xs">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {u.role === 'admin' ? (
                        <button type="button" onClick={() => runAction(u._id, 'demote', 'Demote this user to viewer?')} className="px-3 py-1.5 text-xs font-medium text-warning bg-warning/10 border border-warning/30 rounded-lg">Demote</button>
                      ) : (
                        <button type="button" onClick={() => runAction(u._id, 'promote', 'Promote this user to admin?')} className="px-3 py-1.5 text-xs font-medium text-purple-300 bg-purple-900/30 border border-purple-500/30 rounded-lg">Promote</button>
                      )}
                      {u.role === 'viewer' && (
                        u.viewAccess === 'granted' ? (
                          <button type="button" onClick={() => runAction(u._id, 'revoke-access', 'Revoke extended access?')} className="px-3 py-1.5 text-xs font-medium text-error bg-error/10 border border-error/30 rounded-lg">Revoke</button>
                        ) : (
                          <button type="button" onClick={() => runAction(u._id, 'grant-access', 'Grant extended access?')} className="px-3 py-1.5 text-xs font-medium text-success bg-success/10 border border-success/30 rounded-lg">Grant</button>
                        )
                      )}
                      <button type="button" onClick={() => runAction(u._id, 'toggle', "Change this user's active status?")} className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${u.isActive ? 'text-error bg-error/10 border-error/30' : 'text-success bg-success/10 border-success/30'}`}>
                        {u.isActive ? 'Deactivate' : 'Reactivate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
