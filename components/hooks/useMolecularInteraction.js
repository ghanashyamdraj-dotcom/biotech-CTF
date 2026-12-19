import { useEffect } from 'react';

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function buildMolecularGraph(width, height, isCompact) {
  const rand = createSeededRandom(20260419);
  const nodes = [];
  const bonds = [];

  const rightStart = isCompact ? width * 0.08 : width * 0.7;
  const rightSpan = isCompact ? width * 0.84 : width * 0.27;

  // Add authentic hexagonal aromatic ring motifs on the right molecular plane
  const ringConfigs = isCompact
    ? [
        { cx: width * 0.82, cy: height * 0.22, r: 34, depth: 0.9, rot: 0.2 },
        { cx: width * 0.18, cy: height * 0.78, r: 28, depth: 0.55, rot: -0.3 },
      ]
    : [
        { cx: width * 0.86, cy: height * 0.27, r: 46, depth: 1.0, rot: 0.26 },
        { cx: width * 0.91, cy: height * 0.59, r: 40, depth: 0.88, rot: -0.18 },
        { cx: width * 0.81, cy: height * 0.75, r: 34, depth: 0.65, rot: 0.42 },
      ];

  ringConfigs.forEach((ring) => {
    const startIndex = nodes.length;
    for (let i = 0; i < 6; i++) {
      const angle = ring.rot + (i * Math.PI * 2) / 6;
      const ax = ring.cx + Math.cos(angle) * ring.r;
      const ay = ring.cy + Math.sin(angle) * ring.r;
      nodes.push({
        anchorX: ax,
        anchorY: ay,
        x: ax,
        y: ay,
        vx: 0,
        vy: 0,
        radius: ring.depth > 0.8 ? (i % 2 === 0 ? 3.2 : 2.3) : 2.0,
        depth: ring.depth,
        phase: rand() * Math.PI * 2,
        driftX: 3 + rand() * 4,
        driftY: 4 + rand() * 4,
        glow: 0,
        isRing: true,
      });
    }
    for (let i = 0; i < 6; i++) {
      bonds.push({
        a: startIndex + i,
        b: startIndex + ((i + 1) % 6),
        double: i % 2 === 0,
        structural: true,
        depth: ring.depth,
      });
    }
    // Add one subtle side substituent bond extending from the ring
    const stemIdx = startIndex + Math.floor(rand() * 6);
    const stemNode = nodes[stemIdx];
    const outAngle = Math.atan2(stemNode.anchorY - ring.cy, stemNode.anchorX - ring.cx);
    const subX = stemNode.anchorX + Math.cos(outAngle) * (ring.r * 0.92);
    const subY = stemNode.anchorY + Math.sin(outAngle) * (ring.r * 0.92);
    const subIdx = nodes.length;
    nodes.push({
      anchorX: subX,
      anchorY: subY,
      x: subX,
      y: subY,
      vx: 0,
      vy: 0,
      radius: ring.depth > 0.8 ? 4.2 : 2.8,
      depth: ring.depth,
      phase: rand() * Math.PI * 2,
      driftX: 4 + rand() * 4,
      driftY: 4 + rand() * 5,
      glow: 0,
      isRing: false,
    });
    bonds.push({
      a: stemIdx,
      b: subIdx,
      double: false,
      structural: true,
      depth: ring.depth,
    });
  });

  // Add restrained organic satellite nodes for the right-side molecular network
  const extraCount = isCompact ? 12 : 26;
  for (let i = 0; i < extraCount; i++) {
    const depth = i % 3 === 0 ? 0.52 : 0.92;
    const ax = rightStart + rand() * rightSpan;
    const ay = height * (0.09 + rand() * 0.82);
    nodes.push({
      anchorX: ax,
      anchorY: ay,
      x: ax,
      y: ay,
      vx: 0,
      vy: 0,
      radius: depth > 0.8 ? 1.9 + rand() * 2.4 : 1.3 + rand() * 1.3,
      depth,
      phase: rand() * Math.PI * 2,
      driftX: 4 + rand() * 8,
      driftY: 5 + rand() * 9,
      glow: 0,
      isRing: false,
    });
  }

  // Connect nearby nodes across the same depth stratum to form delicate molecular bridges
  const maxDist = isCompact ? 115 : 138;
  for (let i = 0; i < nodes.length; i++) {
    let connections = 0;
    for (let j = i + 1; j < nodes.length; j++) {
      if (Math.abs(nodes[i].depth - nodes[j].depth) > 0.35) continue;
      const dx = nodes[i].anchorX - nodes[j].anchorX;
      const dy = nodes[i].anchorY - nodes[j].anchorY;
      const dist = Math.hypot(dx, dy);
      if (dist > 24 && dist < maxDist && connections < 3) {
        const exists = bonds.some(
          (bond) => (bond.a === i && bond.b === j) || (bond.a === j && bond.b === i),
        );
        if (!exists) {
          bonds.push({
            a: i,
            b: j,
            double: false,
            structural: false,
            depth: (nodes[i].depth + nodes[j].depth) * 0.5,
          });
          connections++;
        }
      }
    }
  }

  return { nodes, bonds };
}

export function useMolecularInteraction(canvasRef) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = reducedMotionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let isCompact = width < 900;
    let graph = buildMolecularGraph(width, height, isCompact);

    const pointer = { x: -9999, y: -9999, active: false };
    const parallax = { targetX: 0, targetY: 0, x: 0, y: 0 };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      isCompact = width < 900;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      graph = buildMolecularGraph(width, height, isCompact);
      if (prefersReducedMotion) {
        drawFrame(0, true);
      }
    };

    const handlePointerMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      parallax.targetX = (e.clientX / Math.max(width, 1) - 0.5) * 2;
      parallax.targetY = (e.clientY / Math.max(height, 1) - 0.5) * 2;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
      parallax.targetX = 0;
      parallax.targetY = 0;
    };

    let frameId = 0;
    let isTabHidden = document.hidden;
    let lastTime = performance.now();
    let elapsed = 0;

    function drawFrame(dt, staticOnly = false) {
      ctx.clearRect(0, 0, width, height);

      const { nodes, bonds } = graph;
      const influenceRadius = isCompact ? 130 : 195;
      const parallaxEase = 1 - Math.exp(-3.4 * dt);

      if (!staticOnly) {
        parallax.x += (parallax.targetX - parallax.x) * parallaxEase;
        parallax.y += (parallax.targetY - parallax.y) * parallaxEase;
      }

      // Update positions and cursor proximity response
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const driftOx = staticOnly ? 0 : Math.sin(elapsed * 0.48 + node.phase) * node.driftX;
        const driftOy = staticOnly ? 0 : Math.cos(elapsed * 0.39 + node.phase * 1.3) * node.driftY;

        const targetX = node.anchorX + driftOx - parallax.x * (node.depth * 18);
        const targetY = node.anchorY + driftOy - parallax.y * (node.depth * 14);

        if (staticOnly) {
          node.x = node.anchorX;
          node.y = node.anchorY;
          node.glow = 0;
          continue;
        }

        // Smooth restoring spring toward anchor + drift
        const spring = 0.045;
        node.vx += (targetX - node.x) * spring;
        node.vy += (targetY - node.y) * spring;

        // Cursor repulsion + gentle illumination halo
        let targetGlow = 0;
        if (pointer.active) {
          const dx = node.x - pointer.x;
          const dy = node.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          const localRadius = influenceRadius * (0.72 + node.depth * 0.32);

          if (dist < localRadius && dist > 0.001) {
            const factor = 1 - dist / localRadius;
            const eased = factor * factor;
            const push = eased * (1.75 + node.depth * 0.9);
            node.vx += (dx / dist) * push;
            node.vy += (dy / dist) * push;
            targetGlow = factor;
          }
        }

        // Velocity damping for organic liquid settling
        node.vx *= 0.84;
        node.vy *= 0.84;
        node.x += node.vx;
        node.y += node.vy;
        node.glow += (targetGlow - node.glow) * 0.14;
      }

      // Draw molecular connecting bonds dynamically using live node coordinates
      for (let i = 0; i < bonds.length; i++) {
        const bond = bonds[i];
        const a = nodes[bond.a];
        const b = nodes[bond.b];
        const prox = Math.max(a.glow, b.glow);
        const depthFade = bond.depth < 0.6 ? 0.62 : 1.0;
        const baseAlpha = (bond.structural ? 0.15 + bond.depth * 0.13 : 0.065 + bond.depth * 0.06) * depthFade;
        const alpha = Math.min(baseAlpha + prox * 0.44, 0.72);

        ctx.strokeStyle =
          prox > 0.18
            ? `rgba(82, 245, 218, ${alpha.toFixed(3)})`
            : `rgba(28, 178, 158, ${alpha.toFixed(3)})`;
        ctx.lineWidth = (bond.structural ? 0.92 : 0.68) + prox * 0.45;

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Double-bond aromatic ring interior parallel line
        if (bond.double) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = (-dy / len) * 3.6;
          const ny = (dx / len) * 3.6;
          ctx.beginPath();
          ctx.strokeStyle = `rgba(74, 236, 206, ${(alpha * 0.5).toFixed(3)})`;
          ctx.lineWidth = 0.62;
          ctx.moveTo(a.x + nx + dx * 0.14, a.y + ny + dy * 0.14);
          ctx.lineTo(b.x + nx - dx * 0.14, b.y + ny - dy * 0.14);
          ctx.stroke();
        }
      }

      // Draw translucent spherical molecular nodes with selectively brighter glowing hubs
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const isDistant = node.depth < 0.6;
        const isBrightHub = !isDistant && (i % 5 === 0 || node.radius >= 3.2);
        const r = node.radius + node.glow * 1.25;
        const hubBoost = isBrightHub ? 0.24 : 0;
        const haloStrength = Math.max(node.glow, isBrightHub ? 0.38 : isDistant ? 0.18 : 0.08);

        // Soft diffused turquoise halo (wider and softer on distant blurred nodes)
        if (haloStrength > 0.06) {
          const haloMult = isDistant ? 5.2 : isBrightHub ? 4.4 : 3.4;
          const haloRadius = r * (haloMult + node.glow * 1.8);
          const haloAlpha = Math.min((isDistant ? 0.12 : 0.26) * haloStrength + node.glow * 0.28, 0.55);
          const halo = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, haloRadius);
          halo.addColorStop(0, `rgba(116, 250, 228, ${haloAlpha.toFixed(3)})`);
          halo.addColorStop(0.42, `rgba(32, 198, 178, ${(haloAlpha * 0.4).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(2, 13, 12, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(node.x, node.y, haloRadius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Translucent spherical node body with off-center internal specular highlight
        const alpha = Math.min((isDistant ? 0.2 : 0.32) + node.depth * 0.22 + hubBoost + node.glow * 0.42, 0.94);
        const sphereGrad = ctx.createRadialGradient(
          node.x - r * 0.3,
          node.y - r * 0.3,
          r * 0.08,
          node.x,
          node.y,
          r,
        );
        if (isBrightHub || node.glow > 0.25) {
          sphereGrad.addColorStop(0, `rgba(218, 255, 248, ${alpha.toFixed(3)})`);
          sphereGrad.addColorStop(0.55, `rgba(74, 232, 206, ${(alpha * 0.85).toFixed(3)})`);
          sphereGrad.addColorStop(1, `rgba(14, 108, 98, ${(alpha * 0.55).toFixed(3)})`);
        } else {
          sphereGrad.addColorStop(0, `rgba(128, 235, 218, ${alpha.toFixed(3)})`);
          sphereGrad.addColorStop(0.65, `rgba(32, 168, 150, ${(alpha * 0.72).toFixed(3)})`);
          sphereGrad.addColorStop(1, `rgba(10, 74, 68, ${(alpha * 0.42).toFixed(3)})`);
        }
        ctx.fillStyle = sphereGrad;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.fill();

        // Delicate outer rim ring strictly on prominent foreground hubs
        if (isBrightHub || node.glow > 0.42) {
          ctx.strokeStyle = `rgba(98, 246, 222, ${(0.18 + node.glow * 0.38).toFixed(3)})`;
          ctx.lineWidth = 0.72;
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 3.0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    const tick = () => {
      if (isTabHidden || prefersReducedMotion) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.06);
      lastTime = now;
      elapsed += dt;
      drawFrame(dt, false);
      frameId = window.requestAnimationFrame(tick);
    };

    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
      window.cancelAnimationFrame(frameId);
      if (!isTabHidden && !prefersReducedMotion) {
        lastTime = performance.now();
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const handleReducedMotion = (e) => {
      prefersReducedMotion = e.matches;
      window.cancelAnimationFrame(frameId);
      if (prefersReducedMotion) {
        drawFrame(0, true);
      } else if (!isTabHidden) {
        lastTime = performance.now();
        frameId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    if (!prefersReducedMotion && !isTabHidden) {
      lastTime = performance.now();
      frameId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionQuery.addEventListener('change', handleReducedMotion);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionQuery.removeEventListener('change', handleReducedMotion);
    };
  }, [canvasRef]);
}
