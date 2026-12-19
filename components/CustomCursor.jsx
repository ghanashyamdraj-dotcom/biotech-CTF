'use client'

import { useEffect, useRef } from 'react';

const TEXT_INPUT_SELECTOR =
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]), textarea, [contenteditable="true"]';
const BUTTON_SELECTOR = 'button:not(:disabled), [role="button"]:not([aria-disabled="true"]), input[type="submit"]:not(:disabled), input[type="button"]:not(:disabled)';
const LINK_SELECTOR = 'a[href]';

function getPointerTargetState(target) {
  if (!(target instanceof Element)) return 'default';
  if (target.closest('button:disabled, input:disabled, textarea:disabled, fieldset:disabled')) {
    return 'native';
  }
  if (target.closest(TEXT_INPUT_SELECTOR)) return 'text';
  if (target.closest(BUTTON_SELECTOR)) return 'button';
  if (target.closest(LINK_SELECTOR)) return 'link';
  return 'default';
}

export default function CustomCursor() {
  const containerRef = useRef(null);
  const dotPosRef = useRef(null);
  const ringPosRef = useRef(null);

  useEffect(() => {
    const root = containerRef.current;
    const dotEl = dotPosRef.current;
    const ringEl = ringPosRef.current;
    if (!root || !dotEl || !ringEl) return undefined;

    const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let isFinePointer = finePointerQuery.matches;
    let prefersReducedMotion = reducedMotionQuery.matches;
    let hasEntered = false;
    let isPressed = false;
    let currentState = 'default';

    const target = { x: -100, y: -100 };
    const ring = { x: -100, y: -100 };
    let frameId = 0;
    let lastTime = 0;

    const setCursorVisible = (visible) => {
      root.dataset.visible = visible ? 'true' : 'false';
    };

    const setCursorState = (nextState) => {
      if (currentState === nextState) return;
      currentState = nextState;
      root.dataset.state = nextState;
    };

    const applyDotTransform = (x, y) => {
      dotEl.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    };

    const applyRingTransform = (x, y) => {
      ringEl.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    };

    const stopLoop = () => {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    const tick = (now) => {
      frameId = 0;
      if (!isFinePointer || !hasEntered) return;

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      // Frame-rate independent smooth follow with restrained precision (no elastic bounce)
      const ease = 1 - Math.exp(-18 * dt);
      ring.x += (target.x - ring.x) * ease;
      ring.y += (target.y - ring.y) * ease;

      applyRingTransform(ring.x, ring.y);

      const dx = Math.abs(target.x - ring.x);
      const dy = Math.abs(target.y - ring.y);
      if (dx > 0.08 || dy > 0.08) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        ring.x = target.x;
        ring.y = target.y;
        applyRingTransform(ring.x, ring.y);
      }
    };

    const ensureLoop = () => {
      if (prefersReducedMotion || frameId || !isFinePointer || !hasEntered) return;
      lastTime = performance.now();
      frameId = window.requestAnimationFrame(tick);
    };

    const syncCapability = () => {
      isFinePointer = finePointerQuery.matches;
      document.documentElement.classList.toggle('has-custom-cursor', isFinePointer);
      if (!isFinePointer) {
        stopLoop();
        hasEntered = false;
        setCursorVisible(false);
        setCursorState('default');
      }
    };

    const handlePointerMove = (e) => {
      if (!isFinePointer || e.pointerType === 'touch') return;

      target.x = e.clientX;
      target.y = e.clientY;

      if (!hasEntered) {
        hasEntered = true;
        ring.x = e.clientX;
        ring.y = e.clientY;
        applyRingTransform(ring.x, ring.y);
      }

      applyDotTransform(target.x, target.y);

      if (prefersReducedMotion) {
        ring.x = target.x;
        ring.y = target.y;
        applyRingTransform(ring.x, ring.y);
      } else {
        ensureLoop();
      }

      const nextState = getPointerTargetState(e.target);
      setCursorState(nextState);
      // Stay visible over every page target including text inputs; the fixed overlay is pointer-events:none,
      // preserving native input focus, caret, text selection, and control interactions.
      setCursorVisible(nextState !== 'native');
    };

    const handlePointerDown = (e) => {
      if (!isFinePointer || e.pointerType === 'touch') return;
      isPressed = true;
      root.dataset.pressed = 'true';
    };

    const handlePointerUp = () => {
      if (!isPressed) return;
      isPressed = false;
      root.dataset.pressed = 'false';
    };

    const handlePointerLeave = () => {
      hasEntered = false;
      isPressed = false;
      root.dataset.pressed = 'false';
      stopLoop();
      setCursorVisible(false);
    };

    const handleBlur = () => {
      hasEntered = false;
      isPressed = false;
      root.dataset.pressed = 'false';
      stopLoop();
      setCursorVisible(false);
    };

    const handleReducedMotionChange = (e) => {
      prefersReducedMotion = e.matches;
      if (prefersReducedMotion) {
        stopLoop();
        ring.x = target.x;
        ring.y = target.y;
        applyRingTransform(ring.x, ring.y);
      }
    };

    root.dataset.visible = 'false';
    root.dataset.state = 'default';
    root.dataset.pressed = 'false';
    syncCapability();

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('blur', handleBlur);
    document.documentElement.addEventListener('pointerleave', handlePointerLeave);
    finePointerQuery.addEventListener('change', syncCapability);
    reducedMotionQuery.addEventListener('change', handleReducedMotionChange);

    return () => {
      stopLoop();
      document.documentElement.classList.remove('has-custom-cursor');
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('blur', handleBlur);
      document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
      finePointerQuery.removeEventListener('change', syncCapability);
      reducedMotionQuery.removeEventListener('change', handleReducedMotionChange);
    };
  }, []);

  return (
    <div ref={containerRef} className="custom-cursor" aria-hidden="true">
      <div ref={ringPosRef} className="custom-cursor__pos">
        <div className="custom-cursor__ring" />
      </div>
      <div ref={dotPosRef} className="custom-cursor__pos">
        <div className="custom-cursor__dot" />
      </div>
    </div>
  );
}
