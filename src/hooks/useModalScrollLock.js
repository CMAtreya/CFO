import { useEffect } from 'react';

/**
 * useModalScrollLock - Locks background page scrolling when a modal or drawer is open.
 * Strictly prevents scroll chaining, background scrolling, and infinite scroll leaks.
 * 
 * @param {boolean} isOpen Whether the modal or drawer is open
 */
export function useModalScrollLock(isOpen) {
  useEffect(() => {
    if (!isOpen) return;

    const scrollContainer = document.querySelector('.app-main-content-scroll');
    document.body.classList.add('modal-open');
    if (scrollContainer) {
      scrollContainer.classList.add('scroll-locked');
      scrollContainer.style.overflowY = 'hidden';
    }

    return () => {
      document.body.classList.remove('modal-open');
      if (scrollContainer) {
        scrollContainer.classList.remove('scroll-locked');
        scrollContainer.style.overflowY = 'auto';
      }
    };
  }, [isOpen]);
}

export default useModalScrollLock;
