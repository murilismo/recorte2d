import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APP_CONFIG,
  BONE_MAP,
  SKELETON_BONES,
  VISUAL_METRICS,
} from '../../core/constants';
import {
  applyBoneDrag,
  clamp,
  computeForwardKinematics,
} from '../../core/kinematics';
import { renderStage } from '../../core/renderer';
import {
  CharacterProject,
  IKChainId,
  JointId,
  KinematicsMode,
  PoseFrame,
} from '../../core/types';

interface MesaCanvasProps {
  project: CharacterProject;
  displayPose: PoseFrame;
  editPose: PoseFrame;
  onionPrevPose: PoseFrame | null;
  onionNextPose: PoseFrame | null;
  isPlaying: boolean;
  kinematicsMode: KinematicsMode;
  ikBendFlips: Partial<Record<IKChainId, 1 | -1>>;
  selectedJointId: JointId | null;
  showGrid: boolean;
  showBones: boolean;
  zoom: number;
  resetCameraTrigger: number;
  imageCache: Map<string, HTMLImageElement>;
  onZoomChange: (zoom: number) => void;
  onSelectJoint: (jointId: JointId | null) => void;
  onDragStartUndo: () => void;
  onUpdatePose: (pose: PoseFrame) => void;
  onImageLoaded?: () => void;
}

type DragState =
  | { kind: 'pan'; startScreenX: number; startScreenY: number; startCamX: number; startCamY: number }
  | { kind: 'joint'; jointId: JointId };

export const MesaCanvas: React.FC<MesaCanvasProps> = ({
  project,
  displayPose,
  editPose,
  onionPrevPose,
  onionNextPose,
  isPlaying,
  kinematicsMode,
  ikBendFlips,
  selectedJointId,
  showGrid,
  showBones,
  zoom,
  resetCameraTrigger,
  imageCache,
  onZoomChange,
  onSelectJoint,
  onDragStartUndo,
  onUpdatePose,
  onImageLoaded,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [size, setSize] = useState({ width: 800, height: 480 });
  const [camera, setCamera] = useState({ x: 400, y: 375 });
  const [hoveredJointId, setHoveredJointId] = useState<JointId | null>(null);
  const [renderTick, setRenderTick] = useState(0);

  const dragRef = useRef<DragState | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);

  const centerCamera = useCallback((w: number, h: number) => {
    setCamera({
      x: Math.round(w * 0.5),
      y: Math.round(h * 0.78),
    });
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(100, Math.round(rect.width));
      const h = Math.max(100, Math.round(rect.height));
      setSize((prev) => {
        if (prev.width !== w || prev.height !== h) {
          centerCamera(w, h);
        }
        return { width: w, height: h };
      });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [centerCamera]);

  useEffect(() => {
    if (resetCameraTrigger > 0) {
      centerCamera(size.width, size.height);
    }
  }, [resetCameraTrigger, size.width, size.height, centerCamera]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { worldX: 0, worldY: 0, sx: 0, sy: 0 };
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        sx,
        sy,
        worldX: (sx - camera.x) / zoom,
        worldY: (sy - camera.y) / zoom,
      };
    },
    [camera.x, camera.y, zoom]
  );

  // Renderiza o palco com casca de cebola dupla e juntas arrastáveis
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);

    renderStage(
      {
        ctx,
        width: size.width,
        height: size.height,
        dpr,
        cameraX: camera.x,
        cameraY: camera.y,
        zoom,
        project,
        pose: displayPose,
        tool: 'testar',
        selectedPartId: null,
        hoveredPartId: null,
        selectedJointId: isPlaying ? null : selectedJointId,
        hoveredJointId: isPlaying ? null : hoveredJointId,
        kinematicsMode,
        showGrid,
        showBones: isPlaying ? false : showBones,
        hideOverlay: isPlaying && !showBones,
        onionPrevPose: isPlaying ? null : onionPrevPose,
        onionNextPose: isPlaying ? null : onionNextPose,
        imageCache,
      },
      () => {
        setRenderTick((t) => t + 1);
        if (onImageLoaded) onImageLoaded();
      }
    );
  }, [
    size,
    camera,
    zoom,
    project,
    displayPose,
    onionPrevPose,
    onionNextPose,
    isPlaying,
    kinematicsMode,
    selectedJointId,
    hoveredJointId,
    showGrid,
    showBones,
    imageCache,
    onImageLoaded,
    renderTick,
  ]);

  const findNearestJoint = useCallback(
    (worldX: number, worldY: number): JointId | null => {
      const fk = computeForwardKinematics(editPose, project.escalaBase);
      const hitRadius = VISUAL_METRICS.JOINT_HIT_RADIUS / Math.max(zoom, 0.35);

      let bestId: JointId | null = null;
      let bestDist = hitRadius;

      for (let i = SKELETON_BONES.length - 1; i >= 0; i--) {
        const bone = SKELETON_BONES[i];
        if (!bone.draggableTip) continue;
        const wb = fk[bone.id];
        const d = Math.hypot(worldX - wb.tipX, worldY - wb.tipY);
        if (d < bestDist) {
          bestDist = d;
          bestId = bone.id;
        }
      }

      const dHip = Math.hypot(worldX - fk.quadril.anchorX, worldY - fk.quadril.anchorY);
      if (dHip < hitRadius * 1.15 && (!bestId || dHip < bestDist)) {
        bestId = 'quadril';
      }

      return bestId;
    },
    [editPose, project.escalaBase, zoom]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = { startDist: Math.max(dist, 10), startZoom: zoom };
      dragRef.current = null;
      return;
    }

    const { worldX, worldY, sx, sy } = screenToWorld(e.clientX, e.clientY);

    if (e.button === 1 || isPlaying) {
      dragRef.current = {
        kind: 'pan',
        startScreenX: sx,
        startScreenY: sy,
        startCamX: camera.x,
        startCamY: camera.y,
      };
      return;
    }

    const jointId = findNearestJoint(worldX, worldY);
    if (jointId) {
      onDragStartUndo();
      onSelectJoint(jointId);
      dragRef.current = { kind: 'joint', jointId };
      return;
    }

    dragRef.current = {
      kind: 'pan',
      startScreenX: sx,
      startScreenY: sy,
      startCamX: camera.x,
      startCamY: camera.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / pinchRef.current.startDist;
      const nextZoom = clamp(
        Math.round(pinchRef.current.startZoom * ratio * 100) / 100,
        APP_CONFIG.MIN_ZOOM,
        APP_CONFIG.MAX_ZOOM
      );
      onZoomChange(nextZoom);
      return;
    }

    const { worldX, worldY, sx, sy } = screenToWorld(e.clientX, e.clientY);
    const drag = dragRef.current;

    if (!drag) {
      if (!isPlaying) {
        setHoveredJointId(findNearestJoint(worldX, worldY));
      } else {
        setHoveredJointId(null);
      }
      return;
    }

    if (drag.kind === 'pan') {
      setCamera({
        x: drag.startCamX + (sx - drag.startScreenX),
        y: drag.startCamY + (sy - drag.startScreenY),
      });
      return;
    }

    if (drag.kind === 'joint') {
      const nextPose = applyBoneDrag(
        editPose,
        drag.jointId,
        worldX,
        worldY,
        kinematicsMode,
        ikBendFlips,
        project.escalaBase
      );
      onUpdatePose(nextPose);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    const nextZoom = clamp(
      Math.round(zoom * factor * 100) / 100,
      APP_CONFIG.MIN_ZOOM,
      APP_CONFIG.MAX_ZOOM
    );
    onZoomChange(nextZoom);
  };

  const activeLabel = selectedJointId ? BONE_MAP[selectedJointId]?.label : null;
  const activeAngle =
    selectedJointId && selectedJointId !== 'quadril'
      ? editPose.angulos[selectedJointId] ?? 0
      : null;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[#0E1016] select-none"
    >
      <canvas
        ref={canvasRef}
        className={`block h-full w-full touch-none ${
          !isPlaying && hoveredJointId
            ? 'cursor-grab active:cursor-grabbing'
            : 'cursor-default'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => setHoveredJointId(null)}
        onWheel={handleWheel}
      />

      {/* Dica discreta no canto superior esquerdo */}
      <div className="pointer-events-none absolute top-3 left-3 text-xs text-[#9AA3B8]">
        {isPlaying ? (
          'Reproduzindo · toque em Pausar ou Espaço para editar'
        ) : (
          <span>
            {kinematicsMode === 'ik'
              ? 'IK ligado: arraste pulsos ou tornozelos (azul-claro)'
              : 'FK: arraste qualquer bolinha · losango rosa move o corpo'}
            {activeLabel && (
              <span className="ml-2 font-[var(--font-mono)] text-[#E6E9F2] tabular-nums">
                · {activeLabel}
                {activeAngle !== null ? ` ${activeAngle.toFixed(1)}°` : ` (${editPose.hipX.toFixed(0)}, ${editPose.hipY.toFixed(0)})`}
              </span>
            )}
          </span>
        )}
      </div>

      {/* Legenda sutil quando casca de cebola está ativa */}
      {(onionPrevPose || onionNextPose) && !isPlaying && (
        <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-3 text-[11px] text-[#9AA3B8]">
          {onionPrevPose && (
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#7FD4FF]" />
              Anterior
            </span>
          )}
          {onionNextPose && (
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#FF2EC4]" />
              Próximo
            </span>
          )}
        </div>
      )}
    </div>
  );
};
