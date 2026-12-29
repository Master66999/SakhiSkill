import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Crown,
  Download,
  KeyRound,
  Loader2,
  Search,
  Shield,
  ShieldCheck,
  Sliders,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';

const AVATAR_COLORS = ['#FFD23F', '#BDEBFF', '#22C58B', '#FF5C8A', '#FFFFFF'];

const TABS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'preferences', label: 'Preferences', icon: Sliders },
  { id: 'billing', label: 'Plan & Quotas', icon: Crown },
  { id: 'certificates', label: 'Certificates', icon: ShieldCheck },
  { id: 'security', label: 'Security & Data', icon: Shield },
];

export default function AccountModal({
  user,
  languages = [],
  onClose,
  onUserUpdated,
  onAccountDeleted,
}) {
  const [activeTab, setActiveTab] = useState('profile');
  const [entitlements, setEntitlements] = useState(null);
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(true);

  // Profile form state
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferredLanguage || 'en-IN');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(user?.dailyGoalMinutes || 20);
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#FFD23F');

  // Learning & notification preferences
  const [prefs, setPrefs] = useState({
    defaultTutorMode: user?.preferences?.defaultTutorMode || 'standard',
    autoSpeak: Boolean(user?.preferences?.autoSpeak),
    streakReminders: user?.preferences?.streakReminders ?? true,
    weeklyDigest: user?.preferences?.weeklyDigest ?? true,
  });

  // Security & password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [verifyId, setVerifyId] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.getEntitlements().then(setEntitlements),
      api.getCertificates().then((res) => setCertificates(res.certificates || [])),
    ])
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleSaveProfile(e) {
    e?.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await api.updateProfile({
        name,
        bio,
        preferredLanguage,
        dailyGoalMinutes,
        avatarColor,
        preferences: prefs,
      });
      onUserUpdated?.(res.user);
      setNotice('Profile & preferences saved!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setNotice('Password updated successfully!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handlePlanChange(plan) {
    setUpgrading(true);
    setError('');
    try {
      const res = await api.upgradePlan(plan);
      setEntitlements(res.entitlements);
      onUserUpdated?.(res.user);
      setNotice(`Switched to ${res.entitlements.label}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setUpgrading(false);
    }
  }

  async function handleExport() {
    setExporting(true);
    setError('');
    try {
      const data = await api.exportAccountData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `skillsaathi-data-${user?.name?.toLowerCase().replace(/\s+/g, '-') || 'export'}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setError('');
    try {
      await api.deleteAccount();
      onAccountDeleted?.();
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  }

  async function handleVerify(e) {
    e.preventDefault();
    if (!verifyId.trim()) return;
    setVerifyResult(null);
    try {
      const cert = await api.verifyCertificate(verifyId.trim());
      setVerifyResult({ ok: true, cert });
    } catch (err) {
      setVerifyResult({ ok: false, error: err.message });
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Profile & Settings"
      className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="tactile-card-lg bg-surface text-ink max-w-3xl w-full p-5 sm:p-7 my-8 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b-2 border-ink/15">
          <div className="flex items-center gap-3">
            <div
              className="w-12 h-12 rounded-2xl border-3 border-ink flex items-center justify-center text-xl font-extrabold shadow-[0_3px_0_#17123A]"
              style={{ backgroundColor: avatarColor }}
            >
              {(name || user?.name || 'L').charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-extrabold">{user?.name}</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-sky border-2 border-ink text-[11px] font-extrabold uppercase">
                  {user?.role || 'learner'}
                </span>
              </div>
              <p className="text-xs font-bold text-muted">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-xl border-2 border-ink hover:bg-sky/40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {(error || notice) && (
          <div
            className={`rounded-2xl border-2 border-ink px-4 py-2.5 text-xs font-extrabold ${
              error ? 'bg-pink/20' : 'bg-green/25'
            }`}
          >
            {error || notice}
          </div>
        )}

        {/* Split-Pane SaaS Settings Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <nav className="md:col-span-4 flex md:flex-col gap-1.5 overflow-x-auto pb-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    setError('');
                    setNotice('');
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer border-2 ${
                    active
                      ? 'bg-yellow border-ink shadow-[0_2px_0_#17123A]'
                      : 'bg-white border-transparent hover:bg-sky/25 text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </nav>

          <div className="md:col-span-8 space-y-4">
            {activeTab === 'profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-muted mb-1.5">
                    Avatar Badge Color
                  </label>
                  <div className="flex items-center gap-2">
                    {AVATAR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAvatarColor(c)}
                        aria-label={`Select color ${c}`}
                        className={`w-8 h-8 rounded-full border-3 cursor-pointer ${
                          avatarColor === c ? 'border-ink scale-110' : 'border-ink/40'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold uppercase text-muted mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="tactile-input w-full px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold uppercase text-muted mb-1">
                    Learning Bio / Goal
                  </label>
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="e.g. Preparing for backend engineering interviews & mastering System Design"
                    className="tactile-input w-full p-3 text-sm font-semibold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-extrabold uppercase text-muted mb-1">
                      Preferred Language
                    </label>
                    <select
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                      className="tactile-input w-full px-3 py-2.5 text-xs font-bold bg-white"
                    >
                      {(languages.length
                        ? languages
                        : [{ code: 'en-IN', name: 'English', nativeName: 'English' }]
                      ).map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nativeName} ({l.name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold uppercase text-muted mb-1">
                      Daily Goal (minutes)
                    </label>
                    <select
                      value={dailyGoalMinutes}
                      onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
                      className="tactile-input w-full px-3 py-2.5 text-xs font-bold bg-white"
                    >
                      {[15, 20, 30, 45, 60, 90].map((m) => (
                        <option key={m} value={m}>
                          {m} min / day
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-xs font-extrabold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </form>
            )}

            {activeTab === 'preferences' && (
              <div className="space-y-4">
                <div className="rounded-2xl border-2 border-ink bg-sky/20 p-4 space-y-3">
                  <div className="flex items-center gap-2 font-extrabold text-sm">
                    <Bell className="w-4 h-4 text-violet" />
                    Learning &amp; Notification Controls
                  </div>

                  <label className="flex items-center justify-between gap-3 text-xs font-bold cursor-pointer">
                    <span>Default AI Tutor to Socratic Mode (guided questions)</span>
                    <input
                      type="checkbox"
                      checked={prefs.defaultTutorMode === 'socratic'}
                      onChange={(e) =>
                        setPrefs((p) => ({
                          ...p,
                          defaultTutorMode: e.target.checked ? 'socratic' : 'standard',
                        }))
                      }
                      className="w-4 h-4 accent-violet"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 text-xs font-bold cursor-pointer">
                    <span>Auto-speak AI replies with Bulbul TTS</span>
                    <input
                      type="checkbox"
                      checked={prefs.autoSpeak}
                      onChange={(e) => setPrefs((p) => ({ ...p, autoSpeak: e.target.checked }))}
                      className="w-4 h-4 accent-violet"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 text-xs font-bold cursor-pointer">
                    <span>Daily streak &amp; spaced-repetition reminders</span>
                    <input
                      type="checkbox"
                      checked={prefs.streakReminders}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, streakReminders: e.target.checked }))
                      }
                      className="w-4 h-4 accent-violet"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 text-xs font-bold cursor-pointer">
                    <span>Weekly progress summary digest</span>
                    <input
                      type="checkbox"
                      checked={prefs.weeklyDigest}
                      onChange={(e) => setPrefs((p) => ({ ...p, weeklyDigest: e.target.checked }))}
                      className="w-4 h-4 accent-violet"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveProfile}
                  className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-xs font-extrabold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            )}

            {activeTab === 'billing' && (
              <div className="rounded-2xl border-3 border-ink bg-sky/25 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Crown className="w-5 h-5 text-violet" />
                    <span className="font-extrabold text-sm">
                      Plan: {entitlements?.label || 'Loading...'}
                    </span>
                  </div>
                  {entitlements && (
                    <div className="flex gap-1.5">
                      {entitlements.plan !== 'pro' && (
                        <button
                          type="button"
                          disabled={upgrading}
                          onClick={() => handlePlanChange('pro')}
                          className="tactile-btn bg-yellow text-ink px-3 py-1 text-xs font-extrabold cursor-pointer"
                        >
                          {upgrading ? 'Updating...' : 'Upgrade to Pro'}
                        </button>
                      )}
                      {entitlements.plan !== 'free' && (
                        <button
                          type="button"
                          disabled={upgrading}
                          onClick={() => handlePlanChange('free')}
                          className="tactile-btn bg-white text-ink px-3 py-1 text-xs font-extrabold cursor-pointer"
                        >
                          Switch to Free
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {loading ? (
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading usage...
                  </div>
                ) : (
                  entitlements && (
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="bg-white rounded-xl border-2 border-ink p-2.5">
                        <p className="text-muted font-bold">Active Quests</p>
                        <p className="font-extrabold text-sm mt-0.5">
                          {entitlements.usage.activeQuests} / {entitlements.limits.maxActiveQuests}
                        </p>
                      </div>
                      <div className="bg-white rounded-xl border-2 border-ink p-2.5">
                        <p className="text-muted font-bold">AI Calls Today</p>
                        <p className="font-extrabold text-sm mt-0.5">
                          {entitlements.usage.aiCallsToday} / {entitlements.limits.dailyAiCalls}
                        </p>
                      </div>
                      <div className="bg-white rounded-xl border-2 border-ink p-2.5">
                        <p className="text-muted font-bold">TTS Chars</p>
                        <p className="font-extrabold text-sm mt-0.5">
                          {entitlements.usage.ttsCharsToday} / {entitlements.limits.dailyTtsChars}
                        </p>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            {activeTab === 'certificates' && (
              <div className="space-y-4">
                <div className="rounded-2xl border-2 border-ink p-4 space-y-2.5">
                  <div className="flex items-center gap-2 font-extrabold text-sm">
                    <ShieldCheck className="w-4 h-4 text-green" />
                    Verify a Certificate ID
                  </div>
                  <form onSubmit={handleVerify} className="flex gap-2">
                    <input
                      type="text"
                      value={verifyId}
                      onChange={(e) => setVerifyId(e.target.value)}
                      placeholder="e.g. cert_a1b2c3d4e5f6"
                      className="tactile-input flex-1 px-3 py-2 text-xs font-bold"
                    />
                    <button
                      type="submit"
                      className="tactile-btn bg-sky text-ink px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" /> Verify
                    </button>
                  </form>
                  {verifyResult && (
                    <div
                      className={`rounded-xl border-2 border-ink p-3 text-xs font-bold ${
                        verifyResult.ok ? 'bg-green/20' : 'bg-pink/15'
                      }`}
                    >
                      {verifyResult.ok ? (
                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-green shrink-0 mt-0.5" />
                          <div>
                            <p className="font-extrabold">
                              Verified: {verifyResult.cert.recipientName} —{' '}
                              {verifyResult.cert.courseTitle}
                            </p>
                            <p className="text-muted">
                              Issued {new Date(verifyResult.cert.issuedAt).toLocaleDateString()} •{' '}
                              {verifyResult.cert.skill}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p>{verifyResult.error}</p>
                      )}
                    </div>
                  )}
                </div>

                {certificates.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold uppercase text-muted">
                      Your Issued Certificates
                    </p>
                    {certificates.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border-2 border-ink bg-green/20 px-3.5 py-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-extrabold">{c.courseTitle}</p>
                          <p className="text-muted font-bold">ID: {c.id}</p>
                        </div>
                        <ShieldCheck className="w-4 h-4 text-green" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'security' && (
              <div className="space-y-4">
                <form
                  onSubmit={handleChangePassword}
                  className="rounded-2xl border-2 border-ink p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 font-extrabold text-sm">
                    <KeyRound className="w-4 h-4 text-violet" />
                    Change Password
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      className="tactile-input px-3 py-2 text-xs font-bold"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (min 6 chars)"
                      className="tactile-input px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="tactile-btn bg-sky text-ink px-4 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    Update Password
                  </button>
                </form>

                <div className="rounded-2xl border-2 border-ink p-4 space-y-3">
                  <p className="font-extrabold text-sm">Data &amp; Privacy (DPDP / GDPR)</p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={handleExport}
                      className="tactile-btn bg-white text-ink px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {exporting ? 'Exporting...' : 'Download My Data (JSON)'}
                    </button>

                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="tactile-btn bg-pink/25 text-ink px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Account
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={handleDelete}
                          className="tactile-btn bg-pink text-ink px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                        >
                          {deleting ? 'Deleting...' : 'Confirm Permanent Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="text-xs font-extrabold text-muted hover:text-ink cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
