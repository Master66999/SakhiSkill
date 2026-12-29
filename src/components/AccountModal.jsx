import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Download,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';

export default function AccountModal({ user, onClose, onUserUpdated, onAccountDeleted }) {
  const [entitlements, setEntitlements] = useState(null);
  const [loading, setLoading] = useState(true);
  const [upgrading, setUpgrading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [verifyId, setVerifyId] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getEntitlements()
      .then((data) => setEntitlements(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handlePlanChange(plan) {
    setUpgrading(true);
    setError('');
    try {
      const res = await api.upgradePlan(plan);
      setEntitlements(res.entitlements);
      onUserUpdated?.(res.user);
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
      aria-label="Account, Plan & Privacy"
      className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="tactile-card-lg bg-surface text-ink max-w-xl w-full p-6 sm:p-7 space-y-5 my-8">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold">{user?.name}</h2>
            <p className="text-xs font-bold text-muted">
              {user?.email} • Role: <span className="uppercase">{user?.role || 'learner'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl border-2 border-ink hover:bg-sky/40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-2xl border-2 border-ink bg-pink/15 px-4 py-2.5 text-xs font-bold">
            {error}
          </div>
        )}

        {/* Plan & Quotas */}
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

        {/* Certificate Verification Lookup */}
        <div className="rounded-2xl border-2 border-ink p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-green" />
            <span className="font-extrabold text-sm">Verify a Certificate ID</span>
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
                      Verified: {verifyResult.cert.recipientName} — {verifyResult.cert.courseTitle}
                    </p>
                    <p className="text-muted">
                      Issued {new Date(verifyResult.cert.issuedAt).toLocaleDateString()} •{' '}
                      {verifyResult.cert.skill} ({verifyResult.cert.language})
                    </p>
                  </div>
                </div>
              ) : (
                <p>{verifyResult.error}</p>
              )}
            </div>
          )}
        </div>

        {/* DPDP / GDPR Privacy Controls */}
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
    </div>
  );
}
