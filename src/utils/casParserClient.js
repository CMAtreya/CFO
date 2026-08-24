// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Frontend CAS Parser Client Adapter
// Seamlessly delegates to Electron Main Process IPC or in-browser PDF.js engine
// ═══════════════════════════════════════════════════════════════════════════════

import { extractCASData } from './casparser';

/**
 * Helper to ensure pdfjsLib is available in browser
 */
async function getPdfJsLib() {
  if (window['pdfjs-dist/build/pdf']) return window['pdfjs-dist/build/pdf'];
  if (window.pdfjsLib) return window.pdfjsLib;

  // Attempt dynamic script load if not already on page
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="pdf.min.js"]');
    if (existing) {
      existing.addEventListener('load', () => {
        resolve(window['pdfjs-dist/build/pdf'] || window.pdfjsLib);
      });
      existing.addEventListener('error', () => reject(new Error('Failed to load PDF.js engine.')));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.onload = () => {
      const lib = window['pdfjs-dist/build/pdf'] || window.pdfjsLib;
      if (lib && lib.GlobalWorkerOptions) {
        lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
      resolve(lib);
    };
    script.onerror = () => reject(new Error('Failed to load PDF.js library.'));
    document.head.appendChild(script);
  });
}

/**
 * Check if a selected File / path is password-protected
 * @param {File} file
 * @returns {Promise<boolean>}
 */
export async function checkPdfEncrypted(file) {
  try {
    if (window.api && typeof window.api.checkPdfEncrypted === 'function') {
      if (file.path) {
        return await window.api.checkPdfEncrypted({ filePath: file.path });
      }
      const arrayBuffer = await file.arrayBuffer();
      return await window.api.checkPdfEncrypted({ buffer: Array.from(new Uint8Array(arrayBuffer)) });
    }
    
    // In web browser fallback mode
    const pdfjsLib = await getPdfJsLib();
    if (!pdfjsLib) return true;

    if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    const arrayBuffer = await file.arrayBuffer();
    try {
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
      const doc = await (loadingTask.promise || loadingTask);
      if (typeof doc.destroy === 'function') doc.destroy();
      return false; // Loaded cleanly without password!
    } catch (pdfErr) {
      const msg = (pdfErr.message || '').toLowerCase();
      if (pdfErr.name === 'PasswordException' || msg.includes('password') || msg.includes('encrypted')) {
        return true;
      }
      return false;
    }
  } catch (err) {
    console.warn('checkPdfEncrypted client warning:', err);
    return false;
  }
}

/**
 * Parse CAS statement with password
 * @param {File} file
 * @param {string} password
 * @returns {Promise<{ success: boolean, data?: any, error?: string, needPassword?: boolean, isEncrypted?: boolean }>}
 */
export async function parseCASPdf(file, password = '') {
  try {
    // 1. Electron Main Process IPC (fastest, supports native binary decryptors)
    if (window.api && typeof window.api.parseCASFile === 'function') {
      if (file.path) {
        const res = await window.api.parseCASFile({ filePath: file.path, password });
        if (res) return res;
      }
      const arrayBuffer = await file.arrayBuffer();
      const res = await window.api.parseCASBuffer({
        buffer: Array.from(new Uint8Array(arrayBuffer)),
        password
      });
      if (res) return res;
    }

    // 2. In web browser fallback mode using PDF.js
    const pdfjsLib = await getPdfJsLib();
    if (!pdfjsLib) {
      return {
        success: false,
        error: 'PDF processing engine is not available. Please try in the MyCFO desktop application.'
      };
    }

    if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    const arrayBuffer = await file.arrayBuffer();
    
    // Normalize password variations
    const trimmed = (password || '').trim();
    const candidatePasswords = [trimmed];
    if (trimmed) {
      if (trimmed.toUpperCase() !== trimmed) candidatePasswords.push(trimmed.toUpperCase());
      if (trimmed.toLowerCase() !== trimmed) candidatePasswords.push(trimmed.toLowerCase());
      const cleanDelim = trimmed.replace(/[-/.]/g, '');
      if (cleanDelim !== trimmed) candidatePasswords.push(cleanDelim);
    } else {
      candidatePasswords.push(undefined);
    }

    let fullText = '';
    let lastError = null;

    for (const pwd of candidatePasswords) {
      try {
        const loadingTask = pdfjsLib.getDocument({
          data: arrayBuffer,
          password: pwd || undefined
        });

        const doc = await (loadingTask.promise || loadingTask);
        let extracted = '';
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map(item => item.str).join(' ');
          extracted += pageText + '\n\n';
        }
        if (typeof doc.destroy === 'function') doc.destroy();
        if (extracted.trim().length > 0) {
          fullText = extracted;
          break;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!fullText) {
      if (lastError && (lastError.name === 'PasswordException' || (lastError.message || '').toLowerCase().includes('password'))) {
        if (!password) {
          return { isEncrypted: true, needPassword: true, success: false, error: 'This PDF is password-protected. Please enter your CAS password.' };
        }
        return { isEncrypted: true, incorrectPassword: true, success: false, error: 'Incorrect password. Please verify your CAS password (often your PAN in UPPERCASE or DOB in ddmmyyyy) and try again.' };
      }
      return { success: false, error: lastError?.message || 'Failed to read PDF document.' };
    }

    const parsedData = extractCASData(fullText);
    if (!parsedData.isValidCAS || parsedData.schemes.length === 0) {
      return {
        success: false,
        error: parsedData.error || 'Could not recognize mutual fund holdings in this CAS document. Please verify that this is a valid CAMS, KFintech, or NSDL/CDSL statement.'
      };
    }

    return {
      success: true,
      data: parsedData
    };
  } catch (err) {
    console.error('parseCASPdf error:', err);
    return {
      success: false,
      error: err.message || 'Failed to parse CAS statement.'
    };
  }
}
