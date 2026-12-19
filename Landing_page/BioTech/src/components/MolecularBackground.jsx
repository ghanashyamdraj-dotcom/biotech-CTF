import { useRef } from 'react';
import { useMolecularInteraction } from '../hooks/useMolecularInteraction.js';

export default function MolecularBackground() {
  const canvasRef = useRef(null);
  useMolecularInteraction(canvasRef);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      aria-hidden="true"
    />
  );
}
