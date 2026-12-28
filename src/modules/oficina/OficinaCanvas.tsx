import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APP_CONFIG,
  BONE_MAP,
  SKELETON_BONES,
  VISUAL_METRICS,
  isFixedPartId,
} from '../../core/constants';
import {
  applyBoneDrag,
  clamp,
  computeForwardKinematics,
  computeLayerDrawBox,
  hitTestPart,
  normalizeDeg,
  radToDeg,
  round2,
  worldToPartLocal,
} from '../../core/kinematics';
import { getGizmoHandles, renderStage } from '../../core/renderer';
import {
  CharacterProject,
  ExtraElementConfig,
  IKChainId,
  JointId,
  KinematicsMode,
  OficinaTool,
  PartConfig,
  PoseFrame,
} from '../../core/types';

export type LayerPatch = Partial<PartConfig> & Partial<Pick<ExtraElementConfig, 'nome' | 'osso'>>;

interface OficinaCanvasProps {
  project: CharacterProject;
  pose: PoseFrame;
  tool: OficinaTool;
  selectedPartId: string;
  selectedJointId: JointId | null;
  kinematicsMode: KinematicsMode;
  ikBendFlips: Partial<Record<IKChainId, 1 | -1>>;
  showGrid: boolean;
  showBones: boolean;
  zoom: number;
  resetCameraTrigger: number;
  onZoomChange: (zoom: number) => void;
  onSelectPart: (partId: string) => void;
  onSelectJoint: (jointId: JointId | null) => void;
  onUpdatePart: (partId: string, patch: LayerPatch) => void;
  onUpdatePose: (pose: PoseFrame) => void;
}

type DragState =
  | { kind: 'pan'; startScreenX: number; startScreenY: number; startCamX: number; startCamY: number }
  | { kind: 'joint'; jointId: JointId }
  | {
      kind: 'part-move';
      partId: string;
      startWorldX: number;
      startWorldY: number;
      startOffsetX: number;
      startOffsetY: number;
      boneAngleRad: number;
    }
  | {
      kind: 'part-scale';
      partId: string;
      pivotWorldX: number;
      pivotWorldY: number;
      startDist: number;
      startScale: number;
    }
  | {
      kind: 'part-rotate';
      partId: string;
      pivotWorldX: number;
      pivotWorldY: number;
      startPointerDeg: number;
      startRotation: number;
    };

export const OficinaCanvas: React.FC<OficinaCanvasProps> = ({
  project,
  pose,
  tool,
  selectedPartId,
  selectedJointId,
  kinematicsMode,
  ikBendFlips,
  showGrid,
  showBones,
  zoom,
  resetCameraTrigger,
  onZoomChange,
  onSelectPart,
  onSelectJoint,
  onUpdatePart,
  onUpdatePose,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const [size, setSize] = useState({ width: 800, height: 520 });
  const [camera, setCamera] = useState({ x: 400, y: 400 });
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [hoveredJointId, setHoveredJointId] = useState<JointId | null>(null);
  const [pointerWorld, setPointerWorld] = useState<{ x: number; y: number } | null>(null);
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

  // Observa o tamanho do contêiner para ajustar o Canvas em tempo real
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
    (clientX: number, clientY: number): { worldX: number; worldY: number; sx: number; sy: number } => {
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

  // Desenha o palco no Canvas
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
        pose,
        tool,
        selectedPartId,
        hoveredPartId,
        selectedJointId,
        hoveredJointId,
        kinematicsMode,
        showGrid,
        showBones,
        pointerWorld: tool === 'pivo' ? pointerWorld : null,
        imageCache: imageCacheRef.current,
      },
      () => {
        setRenderTick((t) => t + 1);
      }
    );
  }, [
    size,
    camera,
    zoom,
    project,
    pose,
    tool,
    selectedPartId,
    hoveredPartId,
    selectedJointId,
    hoveredJointId,
    kinematicsMode,
    showGrid,
    showBones,
    pointerWorld,
    renderTick,
  ]);

  const findNearestJoint = useCallback(
    (worldX: number, worldY: number): JointId | null => {
      const fk = computeForwardKinematics(pose, project.escalaBase);
      const hitRadius = VISUAL_METRICS.JOINT_HIT_RADIUS / Math.max(zoom, 0.35);

      let bestId: JointId | null = null;
      let bestDist = hitRadius;

      // Testa ponta dos ossos primeiro (braços/pernas/arma/cabeça/torso)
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

      // Testa âncora do quadril (raio um pouco maior para pegar fácil no toque)
      const dHip = Math.hypot(worldX - fk.quadril.anchorX, worldY - fk.quadril.anchorY);
      if (dHip < hitRadius * 1.15 && (!bestId || dHip < bestDist)) {
        bestId = 'quadril';
      }

      return bestId;
    },
    [pose, project.escalaBase, zoom]
  );

  const getLayerConfig = useCallback(
    (layerId: string) =>
      isFixedPartId(layerId)
        ? project.pecas[layerId]
        : project.elementosExtras?.[layerId],
    [project]
  );

  const findTopPartAt = useCallback(
    (worldX: number, worldY: number): string | null => {
      const fk = computeForwardKinematics(pose, project.escalaBase);
      const pad = 8 / Math.max(zoom, 0.35);

      // Percorre de cima (frente) para baixo (trás)
      for (let i = project.camadas.length - 1; i >= 0; i--) {
        const layerId = project.camadas[i];
        const cfg = getLayerConfig(layerId);
        if (!cfg || !cfg.visible) continue;
        const box = computeLayerDrawBox(layerId, project, fk);
        if (box && hitTestPart(worldX, worldY, box, pad)) {
          return layerId;
        }
      }
      return null;
    },
    [pose, project, zoom, getLayerConfig]
  );

  const applyPivotAtWorld = useCallback(
    (worldX: number, worldY: number) => {
      const cfg = getLayerConfig(selectedPartId);
      if (!cfg) return;
      const fk = computeForwardKinematics(pose, project.escalaBase);
      const box = computeLayerDrawBox(selectedPartId, project, fk);
      if (!box) return;
      const bone = fk[box.boneId];
      const { normX, normY } = worldToPartLocal(worldX, worldY, box);

      const clampedPivotX = clamp(round2(normX), -0.3, 1.3);
      const clampedPivotY = clamp(round2(normY), -0.3, 1.3);

      // Compensa o offset para a peça não pular da posição onde o usuário clicou
      const dPivotLocalX = (clampedPivotX - cfg.pivotX) * box.width;
      const dPivotLocalY = (clampedPivotY - cfg.pivotY) * box.height;

      // Converte deslocamento local da peça (rotacionada por cfg.rotation) para o espaço do osso
      const rotRad = (cfg.rotation * Math.PI) / 180;
      const cosR = Math.cos(rotRad);
      const sinR = Math.sin(rotRad);
      const dBoneX = (dPivotLocalX * cosR - dPivotLocalY * sinR) / Math.max(project.escalaBase, 0.01);
      const dBoneY = (dPivotLocalX * sinR + dPivotLocalY * cosR) / Math.max(project.escalaBase, 0.01);

      // Segurança caso osso exista
      if (bone) {
        onUpdatePart(selectedPartId, {
          pivotX: clampedPivotX,
          pivotY: clampedPivotY,
          offsetX: round2(cfg.offsetX + dBoneX),
          offsetY: round2(cfg.offsetY + dBoneY),
        });
      }
    },
    [project, pose, selectedPartId, onUpdatePart]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Pinch-to-zoom com dois dedos no tablet/celular
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = { startDist: Math.max(dist, 10), startZoom: zoom };
      dragRef.current = null;
      return;
    }

    const { worldX, worldY, sx, sy } = screenToWorld(e.clientX, e.clientY);

    // Botão do meio sempre faz pan
    if (e.button === 1) {
      dragRef.current = {
        kind: 'pan',
        startScreenX: sx,
        startScreenY: sy,
        startCamX: camera.x,
        startCamY: camera.y,
      };
      return;
    }

    if (tool === 'testar') {
      const jointId = findNearestJoint(worldX, worldY);
      if (jointId) {
        onSelectJoint(jointId);
        dragRef.current = { kind: 'joint', jointId };
        return;
      }
      // Arrastar fundo faz pan
      dragRef.current = {
        kind: 'pan',
        startScreenX: sx,
        startScreenY: sy,
        startCamX: camera.x,
        startCamY: camera.y,
      };
      return;
    }

    if (tool === 'pivo') {
      applyPivotAtWorld(worldX, worldY);
      return;
    }

    // Modo Ajustar Peça: primeiro testa alças de escala e rotação da peça selecionada
    const fk = computeForwardKinematics(pose, project.escalaBase);
    const selCfg = getLayerConfig(selectedPartId);
    if (selCfg) {
      const box = computeLayerDrawBox(selectedPartId, project, fk);
      if (box) {
        const handles = getGizmoHandles(box, zoom);
        const hitR = VISUAL_METRICS.GIZMO_HIT_RADIUS / Math.max(zoom, 0.35);

        if (Math.hypot(worldX - handles.scaleHandle.x, worldY - handles.scaleHandle.y) <= hitR) {
          dragRef.current = {
            kind: 'part-scale',
            partId: selectedPartId,
            pivotWorldX: box.worldPivotX,
            pivotWorldY: box.worldPivotY,
            startDist: Math.max(
              Math.hypot(worldX - box.worldPivotX, worldY - box.worldPivotY),
              12
            ),
            startScale: selCfg.scale,
          };
          return;
        }

        if (Math.hypot(worldX - handles.rotateHandle.x, worldY - handles.rotateHandle.y) <= hitR) {
          dragRef.current = {
            kind: 'part-rotate',
            partId: selectedPartId,
            pivotWorldX: box.worldPivotX,
            pivotWorldY: box.worldPivotY,
            startPointerDeg: radToDeg(
              Math.atan2(worldY - box.worldPivotY, worldX - box.worldPivotX)
            ),
            startRotation: selCfg.rotation,
          };
          return;
        }

        // Se clicar dentro da própria peça selecionada, move ela diretamente
        if (selCfg.visible && hitTestPart(worldX, worldY, box, 8 / Math.max(zoom, 0.35))) {
          dragRef.current = {
            kind: 'part-move',
            partId: selectedPartId,
            startWorldX: worldX,
            startWorldY: worldY,
            startOffsetX: selCfg.offsetX,
            startOffsetY: selCfg.offsetY,
            boneAngleRad: fk[box.boneId].worldAngleRad,
          };
          return;
        }
      }
    }

    // Se clicar em outra peça ou elemento extra, seleciona e já permite arrastar
    const hitPart = findTopPartAt(worldX, worldY);
    if (hitPart) {
      onSelectPart(hitPart);
      const targetCfg = getLayerConfig(hitPart);
      const box = computeLayerDrawBox(hitPart, project, fk);
      if (targetCfg && box) {
        dragRef.current = {
          kind: 'part-move',
          partId: hitPart,
          startWorldX: worldX,
          startWorldY: worldY,
          startOffsetX: targetCfg.offsetX,
          startOffsetY: targetCfg.offsetY,
          boneAngleRad: fk[box.boneId].worldAngleRad,
        };
        return;
      }
    }

    // Fundo vazio: pan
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

    // Atualiza zoom de pinça com dois dedos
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
    setPointerWorld({ x: worldX, y: worldY });

    const drag = dragRef.current;
    if (!drag) {
      if (tool === 'testar') {
        setHoveredJointId(findNearestJoint(worldX, worldY));
        setHoveredPartId(null);
      } else if (tool === 'ajustar') {
        setHoveredPartId(findTopPartAt(worldX, worldY));
        setHoveredJointId(null);
      } else {
        setHoveredJointId(null);
        setHoveredPartId(null);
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
        pose,
        drag.jointId,
        worldX,
        worldY,
        kinematicsMode,
        ikBendFlips,
        project.escalaBase
      );
      onUpdatePose(nextPose);
      return;
    }

    if (drag.kind === 'part-move') {
      const dxW = worldX - drag.startWorldX;
      const dyW = worldY - drag.startWorldY;
      // Converte deslocamento mundial para o espaço local do osso pai
      const cos = Math.cos(-drag.boneAngleRad);
      const sin = Math.sin(-drag.boneAngleRad);
      const dLocalX = (dxW * cos - dyW * sin) / Math.max(project.escalaBase, 0.01);
      const dLocalY = (dxW * sin + dyW * cos) / Math.max(project.escalaBase, 0.01);
      onUpdatePart(drag.partId, {
        offsetX: round2(drag.startOffsetX + dLocalX),
        offsetY: round2(drag.startOffsetY + dLocalY),
      });
      return;
    }

    if (drag.kind === 'part-scale') {
      const curDist = Math.max(
        Math.hypot(worldX - drag.pivotWorldX, worldY - drag.pivotWorldY),
        4
      );
      const factor = curDist / drag.startDist;
      const nextScale = clamp(
        round2(drag.startScale * factor),
        APP_CONFIG.MIN_PART_SCALE,
        APP_CONFIG.MAX_PART_SCALE
      );
      onUpdatePart(drag.partId, { scale: nextScale });
      return;
    }

    if (drag.kind === 'part-rotate') {
      const curDeg = radToDeg(
        Math.atan2(worldY - drag.pivotWorldY, worldX - drag.pivotWorldX)
      );
      const delta = curDeg - drag.startPointerDeg;
      onUpdatePart(drag.partId, {
        rotation: round2(normalizeDeg(drag.startRotation + delta)),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (dragRef.current) {
      dragRef.current = null;
    }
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

  const cursorClass =
    tool === 'pivo'
      ? 'cursor-crosshair'
      : tool === 'testar'
      ? hoveredJointId
        ? 'cursor-grab active:cursor-grabbing'
        : 'cursor-default'
      : hoveredPartId
      ? 'cursor-move'
      : 'cursor-default';

  const activeJointLabel =
    tool === 'testar' && selectedJointId ? BONE_MAP[selectedJointId]?.label : null;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[#0E1016] select-none"
    >
      <canvas
        ref={canvasRef}
        className={`block h-full w-full touch-none ${cursorClass}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          setPointerWorld(null);
          setHoveredPartId(null);
          setHoveredJointId(null);
        }}
        onWheel={handleWheel}
      />

      {/* Instrução curta contextual no canto superior esquerdo do palco */}
      <div className="pointer-events-none absolute top-3 left-3 text-xs text-[#9AA3B8]">
        {tool === 'ajustar' && 'Arraste a peça · quadrado azul redimensiona · círculo azul gira'}
        {tool === 'pivo' && 'Toque ou clique na peça para marcar o pivô (bolinha rosa)'}
        {tool === 'testar' && (
          <span>
            Arraste qualquer junta para dobrar
            {activeJointLabel ? ` · ${activeJointLabel}` : ''}
          </span>
        )}
      </div>
    </div>
  );
};
