import React, { useState } from 'react';
import { fmtCurr } from '../utils/formatters';

export default function DeleteOwnerConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  ownerToDelete,
  remainingOwners = [],
  ownerStats = null
}) {
  if (!isOpen || !ownerToDelete) return null;

  const defaultRecipient = remainingOwners.find(o => o.is_primary) || remainingOwners[0] || null;
  const [recipientId, setRecipientId] = useState(defaultRecipient?.id || '');

  const totalAssets = Number(ownerStats?.totalAssets || 0);
  const totalLiabilities = Number(ownerStats?.totalLiabilities || 0);
  const assetCount = Number(ownerStats?.assetCount || 0);

  const isSoleRemaining = remainingOwners.length === 1;

  const handleConfirm = () => {
    const targetId = isSoleRemaining ? remainingOwners[0]?.id : (recipientId || remainingOwners[0]?.id);
    onConfirm(ownerToDelete.id, targetId);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
      <div 
        className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-[#bec9c2] space-y-5 animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
              <span className="material-symbols-outlined text-[26px]">person_remove</span>
            </div>
            <div>
              <h3 className="text-xl font-black text-[#002d1f] tracking-tight">Remove Family Member</h3>
              <p className="text-xs text-[#404944] mt-0.5">
                Safe deletion with automated asset & liability re-allocation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-xl hover:bg-gray-100 border-none cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Member Info & Stats Card */}
        <div className="bg-[#f8faf6] border border-[#e1e3e0] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#004532] text-white flex items-center justify-center font-bold text-xs">
                {ownerToDelete.name?.slice(0, 2).toUpperCase() || 'FM'}
              </div>
              <div>
                <p className="font-extrabold text-[#002d1f] text-sm leading-tight">{ownerToDelete.name}</p>
                <p className="text-[11px] text-[#404944] font-medium">{ownerToDelete.relationship || 'Self'}</p>
              </div>
            </div>
            {ownerToDelete.is_primary ? (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">
                Primary Head
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#e1e3e0]/70 text-center">
            <div className="bg-white p-2 rounded-xl border border-[#e1e3e0]">
              <p className="text-[10px] uppercase font-bold text-[#404944]">Holdings</p>
              <p className="text-sm font-black text-[#002d1f] mt-0.5">{assetCount}</p>
            </div>
            <div className="bg-white p-2 rounded-xl border border-[#e1e3e0]">
              <p className="text-[10px] uppercase font-bold text-[#404944]">Assets</p>
              <p className="text-sm font-black text-[#004532] mt-0.5">{fmtCurr(totalAssets)}</p>
            </div>
            <div className="bg-white p-2 rounded-xl border border-[#e1e3e0]">
              <p className="text-[10px] uppercase font-bold text-[#404944]">Liabilities</p>
              <p className="text-sm font-black text-[#ba1a1a] mt-0.5">{fmtCurr(totalLiabilities)}</p>
            </div>
          </div>
        </div>

        {/* Reallocation Target Selection */}
        {assetCount > 0 ? (
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#002d1f]">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#1b6b51]">move_group</span>
                Transfer all assets & liabilities to:
              </span>
            </label>

            {isSoleRemaining ? (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2.5">
                <span className="material-symbols-outlined text-emerald-700 text-[20px]">check_circle</span>
                <p className="text-xs text-emerald-900 font-medium">
                  <strong>{remainingOwners[0]?.name}</strong> is the only remaining family member. All assets will automatically be allocated 100% to them.
                </p>
              </div>
            ) : (
              <select
                value={recipientId}
                onChange={(e) => setRecipientId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#bec9c2] text-xs font-bold text-[#002d1f] bg-white focus:outline-hidden focus:ring-2 focus:ring-[#004532] transition-all"
              >
                {remainingOwners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.name} ({owner.relationship || 'Self'}{owner.is_primary ? ' — Primary' : ''})
                  </option>
                ))}
              </select>
            )}
          </div>
        ) : (
          <p className="text-xs text-[#404944] italic">
            This member currently has no active asset holdings or liabilities.
          </p>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#bec9c2] text-xs font-bold text-[#404944] hover:bg-[#f1f4f0] transition-colors cursor-pointer bg-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-md hover:shadow-lg transition-all cursor-pointer border-none flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">delete</span>
            <span>Confirm & Reallocate Assets</span>
          </button>
        </div>
      </div>
    </div>
  );
}
