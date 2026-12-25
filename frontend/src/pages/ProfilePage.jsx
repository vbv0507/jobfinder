import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

const splitCsv = (val) => val.split(',').map((s) => s.trim()).filter(Boolean);

export default function ProfilePage() {
  const [form, setForm] = useState({
    name: '',
    graduationYear: '',
    careerStage: '',
    yearsOfExperience: '0',
    preferredRoles: '',
    preferredLocations: '',
    skills: '',
    preferredDomains: '',
    excludedDomains: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/profile')
      .then((data) => {
        const p = data?.profile;
        if (!p) return;
        setForm({
          name: p.name || '',
          graduationYear: p.graduationYear ?? '',
          careerStage: p.careerStage || '',
          yearsOfExperience: p.yearsOfExperience ?? 0,
          preferredRoles: (p.preferredRoles || []).join(', '),
          preferredLocations: (p.preferredLocations || []).join(', '),
          skills: (p.skills || []).join(', '),
          preferredDomains: (p.preferredDomains || []).join(', '),
          excludedDomains: (p.excludedDomains || []).join(', '),
        });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const update = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setToast('');
    try {
      await apiFetch('/api/profile', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          graduationYear: parseInt(form.graduationYear, 10) || null,
          careerStage: form.careerStage.trim(),
          yearsOfExperience: parseInt(form.yearsOfExperience, 10) || 0,
          preferredRoles: splitCsv(form.preferredRoles),
          preferredLocations: splitCsv(form.preferredLocations),
          skills: splitCsv(form.skills),
          preferredDomains: splitCsv(form.preferredDomains),
          excludedDomains: splitCsv(form.excludedDomains),
        },
      });
      setToast('Profile configuration saved successfully!');
      setTimeout(() => setToast(''), 4500);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="p-16 text-center text-textMuted text-sm"><i className="fa-solid fa-spinner fa-spin mr-2" />Loading profile...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">Candidate Profile Configuration</h1>
          <p className="text-textMuted text-sm">Configure your AI recruiting agent matching parameters.</p>
        </div>
        {toast && (
          <div className="flex items-center gap-2 px-4 py-2 bg-success/15 border border-success/30 text-success rounded-lg text-sm font-medium">
            <i className="fa-solid fa-circle-check" /> {toast}
          </div>
        )}
      </div>

      {error && <div className="p-3 rounded-lg border border-error/30 bg-error/10 text-error text-sm">{error}</div>}

      <div className="bg-surface border border-border rounded-xl shadow-sm p-8 max-w-4xl">
        <form onSubmit={handleSubmit} className="space-y-8">
          <div>
            <h3 className="text-lg font-semibold text-textMain border-b border-border pb-2 mb-4 flex items-center gap-2">
              <i className="fa-regular fa-id-card text-primary text-base" /> Basic Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-medium text-textMuted uppercase tracking-wider mb-2">Full Name</label>
                <input type="text" required value={form.name} onChange={update('name')} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-xs font-medium text-textMuted uppercase tracking-wider mb-2">Graduation Year</label>
                <input type="number" value={form.graduationYear} onChange={update('graduationYear')} placeholder="2027" className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-xs font-medium text-textMuted uppercase tracking-wider mb-2">Career Stage</label>
                <input type="text" value={form.careerStage} onChange={update('careerStage')} placeholder="e.g. Entry Level / Student / Fresher" className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-xs font-medium text-textMuted uppercase tracking-wider mb-2">Years of Experience</label>
                <input type="number" min="0" max="50" value={form.yearsOfExperience} onChange={update('yearsOfExperience')} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary" />
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-lg font-semibold text-textMain border-b border-border pb-2 mb-4 flex items-center gap-2">
              <i className="fa-solid fa-briefcase text-primary text-base" /> Target Roles &amp; Locations
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-medium text-textMuted uppercase tracking-wider mb-2">Preferred Roles (Comma Separated)</label>
                <textarea rows={3} value={form.preferredRoles} onChange={update('preferredRoles')} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-xs font-medium text-textMuted uppercase tracking-wider mb-2">Preferred Locations (Comma Separated)</label>
                <textarea rows={3} value={form.preferredLocations} onChange={update('preferredLocations')} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary" />
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-lg font-semibold text-textMain border-b border-border pb-2 mb-4 flex items-center gap-2">
              <i className="fa-solid fa-code text-primary text-base" /> Core Technical Skills
            </h3>
            <textarea rows={3} value={form.skills} onChange={update('skills')} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary" />
          </div>

          <div>
            <h3 className="text-lg font-semibold text-textMain border-b border-border pb-2 mb-4 flex items-center gap-2">
              <i className="fa-solid fa-layer-group text-primary text-base" /> Domain Preferences
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-medium text-textMuted uppercase tracking-wider mb-2">Preferred Domains (Comma Separated)</label>
                <textarea rows={3} value={form.preferredDomains} onChange={update('preferredDomains')} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-xs font-medium text-textMuted uppercase tracking-wider mb-2">Excluded Domains (Comma Separated)</label>
                <textarea rows={3} value={form.excludedDomains} onChange={update('excludedDomains')} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-textMain focus:outline-none focus:border-error" />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-6 border-t border-border">
            <span className="text-xs text-textMuted">Changes take effect immediately for all upcoming scraping runs.</span>
            <button type="submit" disabled={saving} className="flex items-center gap-2 bg-primary hover:bg-primaryHover text-white px-6 py-2.5 rounded-md text-sm font-medium min-h-[42px] disabled:opacity-50">
              <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk'}`} />
              {saving ? 'Saving Configuration...' : 'Save Configuration'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
