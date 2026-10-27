import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { DB } from '../utils/db';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

export default function DeleteAccountConfirmModal({
  isOpen,
  onClose,
  currentUser,
  onAccountDeleted,
  showToast
}) {
  const [confirmText, setConfirmText] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const userIdentifier = currentUser || DB.getCurrentUser() || 'this account';
  const expectedConfirmation = 'DELETE';

  const isConfirmationMatching = confirmText.trim().toUpperCase() === expectedConfirmation;

  const handleDelete = async (e) => {
    e?.preventDefault();
    if (!isConfirmationMatching) {
      setError('Please type DELETE to confirm.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await DB.deleteAccount(currentUser, { password: password || undefined });
      if (res && res.success) {
        if (showToast) {
          showToast('✅ Account and all associated data permanently deleted.', 'success');
        }
        if (onAccountDeleted) {
          onAccountDeleted();
        }
      } else {
        setError(res?.error || 'Failed to delete account. Please try again.');
        setLoading(false);
      }
    } catch (err) {
      console.error('Account deletion error:', err);
      setError(err.message || 'An unexpected error occurred during account deletion.');
      setLoading(false);
    }
  };

  useModalScrollLock(isOpen);

  if (!isOpen) return null;

  const modalContent = (
    <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto overscroll-contain"
      style={{
        zIndex: 9999,
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 31, 21, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >

      <div 
        className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-rose-200 max-w-lg w-full p-6 sm:p-8 relative overflow-hidden z-10 my-auto animate-fadeIn max-h-[92vh] overflow-y-auto custom-scrollbar"
        style={{ fontFamily: 'Inter, sans-serif' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Decorative Alert Stripe */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-rose-500 via-red-600 to-rose-700" />

        {/* Header */}
        <div className="flex items-start justify-between mb-4 pb-3 border-b border-rose-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
              <span className="material-symbols-outlined text-2xl">person_remove</span>
            </div>
            <div>
              <h3 className="text-base font-black text-rose-950 m-0">
                Delete MyCFO Account
              </h3>
              <p className="text-xs text-rose-700 m-0 mt-0.5">
                Permanent and irreversible action
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-800 text-sm font-bold border-none cursor-pointer flex items-center justify-center transition-colors shrink-0"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Warning Content */}
        <div className="space-y-4 text-xs text-[#333e38]">
          <div className="p-3.5 bg-rose-50/80 border border-rose-200 rounded-2xl space-y-2">
            <p className="font-bold text-rose-900 m-0 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-rose-600">warning</span>
              Are you sure you want to delete <span className="underline font-black">{userIdentifier}</span>?
            </p>
            <p className="text-[11px] text-rose-800/90 leading-relaxed m-0">
              This will permanently wipe your account identity, isolated database partitions, all portfolio holdings (stocks, mutual funds, FDs, commodities, properties, custom assets, loans, insurance), snapshots, family office profiles, and local cloud-sync credentials.
            </p>
          </div>

          <form onSubmit={handleDelete} className="space-y-3.5 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                To confirm deletion, type <span className="font-black text-rose-700 tracking-wider">DELETE</span> below:
              </label>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => {
                  setConfirmText(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Type DELETE"
                disabled={loading}
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 focus:border-rose-500 focus:bg-white rounded-xl text-xs font-semibold outline-none transition-all"
                autoComplete="off"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Access Key / Password (if registered with password):
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter password (optional for Google sign-in)"
                disabled={loading}
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 focus:border-rose-500 focus:bg-white rounded-xl text-xs font-semibold outline-none transition-all"
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="p-2.5 bg-rose-100 border border-rose-300 rounded-xl text-rose-900 text-xs font-semibold flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-rose-600">error</span>
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all cursor-pointer border-none"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !isConfirmationMatching}
                className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 border-none shadow-sm ${
                  isConfirmationMatching && !loading
                    ? 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shadow-rose-200'
                    : 'bg-rose-200 text-rose-400 cursor-not-allowed'
                }`}
              >
                {loading ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Deleting Account...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">delete_forever</span>
                    <span>Permanently Delete Account</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
}
