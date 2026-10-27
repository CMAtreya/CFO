import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

/**
 * Compresses an image file (or canvas data) to a lightweight square avatar Base64 string.
 */
export const compressImageToAvatar = (fileOrDataUrl, maxSize = 360, quality = 0.88) => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = maxSize;
      canvas.height = maxSize;
      const ctx = canvas.getContext('2d');

      // Calculate center crop (1:1 square)
      const minDim = Math.min(img.width, img.height);
      const startX = (img.width - minDim) / 2;
      const startY = (img.height - minDim) / 2;

      ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, maxSize, maxSize);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      resolve(dataUrl);
    };
    img.onerror = (err) => reject(err);

    if (typeof fileOrDataUrl === 'string') {
      img.src = fileOrDataUrl;
    } else if (fileOrDataUrl instanceof Blob || fileOrDataUrl instanceof File) {
      const reader = new FileReader();
      reader.onload = (e) => {
        img.src = e.target.result;
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(fileOrDataUrl);
    } else {
      reject(new Error('Invalid image source'));
    }
  });
};

// Preset Avatars for quick selection
export const PRESET_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&h=300&fit=crop&crop=faces&auto=format&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&h=300&fit=crop&crop=faces&auto=format&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=300&h=300&fit=crop&crop=faces&auto=format&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&h=300&fit=crop&crop=faces&auto=format&q=80',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=300&h=300&fit=crop&crop=faces&auto=format&q=80',
  'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=300&h=300&fit=crop&crop=faces&auto=format&q=80',
  'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=300&h=300&fit=crop&crop=faces&auto=format&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=300&h=300&fit=crop&crop=faces&auto=format&q=80'
];

export default function ProfilePhotoModal({
  isOpen,
  onClose,
  currentPhoto = '',
  onSavePhoto,
  memberName = 'Profile'
}) {
  const [activeTab, setActiveTab] = useState('upload'); // 'upload' | 'camera' | 'presets'
  const [preview, setPreview] = useState(currentPhoto || '');
  const [isProcessing, setIsProcessing] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [capturedSnapshot, setCapturedSnapshot] = useState(null);
  const [flashAnimation, setFlashAnimation] = useState(false);

  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Sync current photo when modal opens
  useEffect(() => {
    if (isOpen) {
      setPreview(currentPhoto || '');
      setCapturedSnapshot(null);
      setCameraError(null);
      setActiveTab('upload');
    } else {
      stopCameraStream();
    }
  }, [isOpen, currentPhoto]);

  // Clean up camera stream on unmount or tab switch
  useEffect(() => {
    if (activeTab === 'camera' && isOpen) {
      startCameraStream();
    } else {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [activeTab, isOpen]);

  const startCameraStream = async () => {
    setCameraError(null);
    setCapturedSnapshot(null);
    setIsCameraActive(false);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by your browser or environment.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 640 },
          facingMode: 'user'
        },
        audio: false
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsCameraActive(true);
    } catch (err) {
      console.error('Camera stream error:', err);
      let msg = 'Unable to access camera. Please ensure camera permissions are granted.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = 'Camera permission denied. Please allow camera access in browser settings.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        msg = 'No camera device found on this laptop/computer.';
      }
      setCameraError(msg);
      setIsCameraActive(false);
    }
  };

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  // Handle file upload
  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    try {
      const compressedUrl = await compressImageToAvatar(file);
      setPreview(compressedUrl);
    } catch (err) {
      console.error('Failed to process image:', err);
      alert('Failed to process image. Please try a different photo.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle webcam photo capture
  const handleCapturePhoto = async () => {
    if (!videoRef.current) return;

    setFlashAnimation(true);
    setTimeout(() => setFlashAnimation(false), 200);

    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    const size = Math.min(width, height);

    canvas.width = 360;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');

    // Crop center square and mirror for natural selfie view
    ctx.translate(360, 0);
    ctx.scale(-1, 1);

    const startX = (width - size) / 2;
    const startY = (height - size) / 2;
    ctx.drawImage(video, startX, startY, size, size, 0, 0, 360, 360);

    const snapshotUrl = canvas.toDataURL('image/jpeg', 0.9);
    setCapturedSnapshot(snapshotUrl);
    setPreview(snapshotUrl);
    stopCameraStream();
  };

  // Retake photo
  const handleRetake = () => {
    setCapturedSnapshot(null);
    setPreview(currentPhoto || '');
    startCameraStream();
  };

  // Select Preset
  const handleSelectPreset = async (presetUrl) => {
    setIsProcessing(true);
    try {
      const compressed = await compressImageToAvatar(presetUrl);
      setPreview(compressed);
    } catch (err) {
      setPreview(presetUrl);
    } finally {
      setIsProcessing(false);
    }
  };

  // Save changes
  const handleSave = () => {
    if (typeof onSavePhoto === 'function') {
      onSavePhoto(preview);
    }
    stopCameraStream();
    onClose();
  };

  // Remove Photo (Clear)
  const handleRemovePhoto = () => {
    setPreview('');
    setCapturedSnapshot(null);
    if (typeof onSavePhoto === 'function') {
      onSavePhoto('');
    }
    stopCameraStream();
    onClose();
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
        if (e.target === e.currentTarget) {
          stopCameraStream();
          onClose();
        }
      }}
    >

      <div 
        className="relative bg-white rounded-2xl sm:rounded-3xl w-full max-w-lg shadow-2xl border border-[#bec9c2]/40 overflow-hidden flex flex-col max-h-[92vh] z-10 my-auto animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-[#bec9c2]/30 flex items-center justify-between bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#002d1f] text-white flex items-center justify-center shadow-xs shrink-0">
              <span className="material-symbols-outlined text-[20px]">photo_camera</span>
            </div>
            <div>
              <h3 className="text-lg font-black text-[#002d1f] m-0 tracking-tight">Change Profile Image</h3>
              <p className="text-xs text-[#6f7973] m-0 font-medium">
                For: <span className="font-bold text-[#002d1f]">{memberName}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
            aria-label="Close"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#e1e3e0] bg-white px-6 pt-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer bg-transparent ${
              activeTab === 'upload'
                ? 'border-[#002d1f] text-[#002d1f]'
                : 'border-transparent text-[#6f7973] hover:text-[#191c1a]'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">upload_file</span>
            Upload File
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('camera')}
            className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer bg-transparent ${
              activeTab === 'camera'
                ? 'border-[#002d1f] text-[#002d1f]'
                : 'border-transparent text-[#6f7973] hover:text-[#191c1a]'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">videocam</span>
            Capture from Laptop
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('presets')}
            className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer bg-transparent ${
              activeTab === 'presets'
                ? 'border-[#002d1f] text-[#002d1f]'
                : 'border-transparent text-[#6f7973] hover:text-[#191c1a]'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">face</span>
            Avatars
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          
          {/* TAB 1: UPLOAD FILE */}
          {activeTab === 'upload' && (
            <div className="space-y-5">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[#bec9c2] hover:border-[#002d1f] bg-[#f8faf6] hover:bg-[#eef8f2] rounded-2xl p-8 flex flex-col items-center justify-center gap-3 text-center cursor-pointer transition-all group"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="w-14 h-14 rounded-2xl bg-[#e1f0da] text-[#004532] flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
                  <span className="material-symbols-outlined text-3xl">add_photo_alternate</span>
                </div>
                <div>
                  <p className="text-sm font-bold text-[#191c1a] m-0">Click or Drag & Drop Image Here</p>
                  <p className="text-xs text-[#6f7973] m-0 mt-1">Supports JPG, PNG, WebP (Auto-optimized & cropped to square)</p>
                </div>
              </div>

              {/* Preview Box if selected */}
              {preview && (
                <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#f8faf6] border border-[#bec9c2]/40">
                  <img
                    src={preview}
                    alt="Preview"
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-[#002d1f] shadow-md shrink-0"
                  />
                  <div className="flex-1">
                    <p className="text-xs font-bold text-[#191c1a] m-0">Active Preview</p>
                    <p className="text-[11px] text-[#6f7973] m-0 mt-0.5">Will be saved as your profile picture across MyCFO.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreview('')}
                    className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors border-none bg-transparent cursor-pointer"
                    title="Clear selected image"
                  >
                    <span className="material-symbols-outlined text-lg">delete</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LAPTOP WEBCAM CAPTURE */}
          {activeTab === 'camera' && (
            <div className="space-y-4">
              {cameraError ? (
                <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-3">
                  <span className="material-symbols-outlined text-3xl text-rose-600">videocam_off</span>
                  <p className="text-xs font-bold text-rose-800 m-0">{cameraError}</p>
                  <button
                    type="button"
                    onClick={startCameraStream}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl border-none cursor-pointer transition-all shadow-xs"
                  >
                    Retry Camera Access
                  </button>
                </div>
              ) : capturedSnapshot ? (
                <div className="space-y-4 text-center">
                  <div className="relative w-56 h-56 mx-auto rounded-3xl overflow-hidden border-4 border-[#002d1f] shadow-xl">
                    <img
                      src={capturedSnapshot}
                      alt="Captured snapshot"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-xs font-bold text-[#002d1f]">Snapshot Captured Successfully!</p>
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold rounded-xl border-none cursor-pointer flex items-center gap-1.5 transition-all"
                    >
                      <span className="material-symbols-outlined text-[16px]">replay</span>
                      Retake Photo
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="relative w-full aspect-square max-w-[320px] mx-auto bg-black rounded-3xl overflow-hidden border-2 border-[#bec9c2] shadow-md flex items-center justify-center">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover scale-x-[-1]"
                    />

                    {/* Circular Portrait Frame Overlay */}
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-48 h-48 rounded-full border-2 border-white/60 border-dashed animate-pulse" />
                    </div>

                    {/* Camera Flash effect */}
                    {flashAnimation && (
                      <div className="absolute inset-0 bg-white z-20 animate-fadeOut" />
                    )}

                    {!isCameraActive && !cameraError && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900 text-white gap-2 text-xs">
                        <span className="material-symbols-outlined text-3xl animate-spin">progress_activity</span>
                        <span>Initializing Camera...</span>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      disabled={!isCameraActive}
                      className="px-6 py-3 bg-[#002d1f] hover:bg-[#004532] disabled:opacity-50 text-white text-xs font-black rounded-2xl border-none cursor-pointer flex items-center gap-2 transition-all shadow-md active:scale-95"
                    >
                      <span className="material-symbols-outlined text-lg">camera</span>
                      <span>Capture Snapshot</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: AVATAR PRESETS */}
          {activeTab === 'presets' && (
            <div className="space-y-4">
              <p className="text-xs text-[#6f7973] font-medium m-0">
                Choose a stylish pre-designed avatar or executive portrait:
              </p>
              <div className="grid grid-cols-4 gap-3">
                {PRESET_AVATARS.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectPreset(url)}
                    className={`relative rounded-2xl overflow-hidden p-0.5 border-2 transition-all cursor-pointer bg-white group ${
                      preview === url ? 'border-[#002d1f] ring-2 ring-[#002d1f]/30 scale-105' : 'border-[#bec9c2]/50 hover:border-[#002d1f]'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`Preset ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-square object-cover rounded-xl group-hover:scale-105 transition-transform"
                    />
                    {preview === url && (
                      <div className="absolute top-1 right-1 w-5 h-5 bg-[#002d1f] text-white rounded-full flex items-center justify-center shadow">
                        <span className="material-symbols-outlined text-[12px]">check</span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-[#e1e3e0] bg-[#f8faf6] flex items-center justify-between gap-3">
          {currentPhoto ? (
            <button
              type="button"
              onClick={handleRemovePhoto}
              className="text-xs font-bold text-rose-700 hover:text-rose-900 hover:bg-rose-50 px-3 py-2 rounded-xl transition-all border-none bg-transparent cursor-pointer flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">no_photography</span>
              <span>Remove Photo</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                onClose();
              }}
              className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold border-none cursor-pointer transition-all"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isProcessing}
              className="px-5 py-2.5 bg-[#002d1f] hover:bg-[#004532] text-white rounded-xl text-xs font-black border-none cursor-pointer shadow-sm hover:shadow active:scale-95 transition-all flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">check</span>
              <span>Save Profile Photo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
}
