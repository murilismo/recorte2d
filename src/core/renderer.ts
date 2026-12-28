import {
  APP_CONFIG,
  BONE_MAP,
  EXTRA_ELEMENT_DEFAULTS,
  PART_MAP,
  SKELETON_BONES,
  STUDIO_COLORS,
  VISUAL_METRICS,
  isFixedPartId,
} from './constants';
import {
  computeForwardKinematics,
  computeLayerDrawBox,
  partLocalOffsetToWorld,
} from './kinematics';
import {
  CharacterProject,
  JointId,
  KinematicsMode,
  OficinaTool,
  PartDrawBox,
  PartId,
  PoseFrame,
  WorldBoneTransform,
} from './types';

export interface RenderStageOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
  cameraX: number;
  cameraY: number;
  zoom: number;
  project: CharacterProject;
  pose: PoseFrame;
  tool: OficinaTool;
  selectedPartId: string | null;
  hoveredPartId: string | null;
  selectedJointId: JointId | null;
  hoveredJointId: JointId | null;
  kinematicsMode: KinematicsMode;
  showGrid: boolean;
  showBones: boolean;
  pointerWorld?: { x: number; y: number } | null;
  /** Casca de cebola dupla: anterior (azul-claro) e próximo (rosa neon) */
  onionPose?: PoseFrame | null;
  onionAlpha?: number;
  onionPrevPose?: PoseFrame | null;
  onionNextPose?: PoseFrame | null;
  /** Quando true (Etapa 3 export), oculta guias, grade e juntas */
  cleanExport?: boolean;
  /** Quando true durante reprodução na Mesa, oculta ossos/juntas para visualização limpa */
  hideOverlay?: boolean;
  imageCache: Map<string, HTMLImageElement>;
}

export interface GizmoHandlesWorld {
  scaleHandle: { x: number; y: number };
  rotateHandle: { x: number; y: number };
  corners: Array<{ x: number; y: number }>;
}

export function getGizmoHandles(box: PartDrawBox, zoom: number): GizmoHandlesWorld {
  const left = -box.pivotPxX;
  const top = -box.pivotPxY;
  const right = box.width - box.pivotPxX;
  const bottom = box.height - box.pivotPxY;

  const corners = [
    partLocalOffsetToWorld(left, top, box),
    partLocalOffsetToWorld(right, top, box),
    partLocalOffsetToWorld(right, bottom, box),
    partLocalOffsetToWorld(left, bottom, box),
  ];

  // Alça de redimensionar no canto inferior direito
  const scaleHandle = corners[2];
  // Alça de rotação um pouco acima da borda superior
  const rotDist = 28 / Math.max(zoom, 0.35);
  const rotateHandle = partLocalOffsetToWorld((left + right) / 2, top - rotDist, box);

  return { scaleHandle, rotateHandle, corners };
}

export function getOrLoadImage(
  cache: Map<string, HTMLImageElement>,
  dataUrl: string,
  onLoad?: () => void
): HTMLImageElement | null {
  const existing = cache.get(dataUrl);
  if (existing) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  const img = new Image();
  img.onload = () => {
    if (onLoad) onLoad();
  };
  img.src = dataUrl;
  cache.set(dataUrl, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Desenha uma peça como forma geométrica colorida limpa quando não há PNG */
function drawFallbackShape(
  ctx: CanvasRenderingContext2D,
  partId: PartId,
  width: number,
  height: number,
  alpha = 1
): void {
  const def = PART_MAP[partId];
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = def.fallbackColor;
  ctx.strokeStyle = def.fallbackStroke;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const r = Math.min(width, height);

  if (def.fallbackShape === 'head') {
    // Cabeça em vista lateral virada para a direita (local +X aponta para CIMA da cabeça)
    // Como o osso da cabeça aponta para cima (-90°), +Y local aponta para TRÁS (-X tela) e -Y local aponta para FRENTE (+X tela).
    // Vamos conferir: cos(-90)=0, sin(-90)=-1. Local (0, +1) -> tela (-sin, cos) = (+1, 0) = DIREITA!
    // Portanto +Y local = FRENTE (direita do personagem).
    const cx = width * 0.52;
    const cy = height * 0.5;
    const rx = width * 0.44;
    const ry = height * 0.42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pequeno visor / linha frontal indicando que olha para a direita (+Y local)
    ctx.beginPath();
    ctx.strokeStyle = STUDIO_COLORS.SKY_CYAN;
    ctx.lineWidth = 2.4;
    ctx.moveTo(cx + rx * 0.14, cy + ry * 0.48);
    ctx.lineTo(cx + rx * 0.14, cy + ry * 0.88);
    ctx.stroke();

    // Pequeno ponto de olho no lado frontal
    ctx.fillStyle = STUDIO_COLORS.SKY_CYAN;
    ctx.beginPath();
    ctx.arc(cx + rx * 0.15, cy + ry * 0.56, Math.max(2, r * 0.065), 0, Math.PI * 2);
    ctx.fill();
  } else if (def.fallbackShape === 'torso') {
    // Torso levemente afunilado na cintura (x=0 quadril -> x=width ombros)
    ctx.beginPath();
    ctx.moveTo(width * 0.08, height * 0.22);
    ctx.quadraticCurveTo(width * 0.5, height * 0.08, width * 0.86, height * 0.06);
    ctx.quadraticCurveTo(width * 0.98, height * 0.5, width * 0.86, height * 0.94);
    ctx.quadraticCurveTo(width * 0.5, height * 0.92, width * 0.08, height * 0.78);
    ctx.quadraticCurveTo(0, height * 0.5, width * 0.08, height * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Linha sutil indicando a frente (peitoral, lado +Y local)
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(width * 0.26, height * 0.78);
    ctx.lineTo(width * 0.76, height * 0.8);
    ctx.stroke();
  } else if (def.fallbackShape === 'weapon') {
    // Forma simples de lâmina/bastão com guarda (aponta ao longo de +X)
    const cy = height * 0.5;
    // Cabo
    ctx.fillStyle = '#33253B';
    ctx.beginPath();
    ctx.roundRect(0, cy - height * 0.22, width * 0.22, height * 0.44, 3);
    ctx.fill();
    ctx.stroke();

    // Guarda
    ctx.fillStyle = '#FF2EC4';
    ctx.beginPath();
    ctx.roundRect(width * 0.2, cy - height * 0.52, width * 0.06, height * 1.04, 2);
    ctx.fill();

    // Lâmina
    ctx.fillStyle = def.fallbackColor;
    ctx.strokeStyle = def.fallbackStroke;
    ctx.beginPath();
    ctx.moveTo(width * 0.26, cy - height * 0.32);
    ctx.lineTo(width * 0.84, cy - height * 0.24);
    ctx.lineTo(width, cy);
    ctx.lineTo(width * 0.84, cy + height * 0.26);
    ctx.lineTo(width * 0.26, cy + height * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (def.fallbackShape === 'foot') {
    // Pé plano em baixo com ponta arredondada para a direita (+X)
    const rad = Math.min(height * 0.42, 7);
    ctx.beginPath();
    ctx.roundRect(0, height * 0.08, width, height * 0.84, [rad, rad * 1.4, rad * 0.5, rad * 0.4]);
    ctx.fill();
    ctx.stroke();
  } else if (def.fallbackShape === 'hand') {
    ctx.beginPath();
    ctx.roundRect(0, height * 0.08, width, height * 0.84, height * 0.4);
    ctx.fill();
    ctx.stroke();
  } else {
    // Cápsula afunilada para membros (braços, antebraços, coxas, canelas)
    const rStart = height * 0.46;
    const rEnd = height * 0.34;
    const cy = height * 0.5;
    ctx.beginPath();
    ctx.arc(rStart, cy, rStart, Math.PI * 0.5, Math.PI * 1.5);
    ctx.lineTo(width - rEnd, cy - rEnd);
    ctx.arc(width - rEnd, cy, rEnd, Math.PI * 1.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawGridAndGround(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cameraX: number,
  cameraY: number,
  zoom: number,
  showGrid: boolean
): void {
  const worldLeft = -cameraX / zoom;
  const worldRight = (width - cameraX) / zoom;
  const worldTop = -cameraY / zoom;
  const worldBottom = (height - cameraY) / zoom;

  if (showGrid) {
    const step = VISUAL_METRICS.GRID_STEP;
    const startX = Math.floor(worldLeft / step) * step;
    const endX = Math.ceil(worldRight / step) * step;
    const startY = Math.floor(worldTop / step) * step;
    const endY = Math.ceil(worldBottom / step) * step;

    ctx.save();
    ctx.lineWidth = 1 / zoom;

    for (let x = startX; x <= endX; x += step) {
      ctx.strokeStyle = x % (step * 4) === 0 ? STUDIO_COLORS.GRID_MAJOR : STUDIO_COLORS.GRID_MINOR;
      ctx.beginPath();
      ctx.moveTo(x, worldTop);
      ctx.lineTo(x, worldBottom);
      ctx.stroke();
    }

    for (let y = startY; y <= endY; y += step) {
      ctx.strokeStyle = y % (step * 4) === 0 ? STUDIO_COLORS.GRID_MAJOR : STUDIO_COLORS.GRID_MINOR;
      ctx.beginPath();
      ctx.moveTo(worldLeft, y);
      ctx.lineTo(worldRight, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Linha de chão principal (y = 0)
  ctx.save();
  ctx.strokeStyle = STUDIO_COLORS.GROUND_LINE;
  ctx.lineWidth = 2 / zoom;
  ctx.beginPath();
  ctx.moveTo(Math.min(worldLeft, -VISUAL_METRICS.GROUND_HALF_WIDTH), 0);
  ctx.lineTo(Math.max(worldRight, VISUAL_METRICS.GROUND_HALF_WIDTH), 0);
  ctx.stroke();

  // Pequena sombra / guia de profundidade logo abaixo da linha de chão
  const grad = ctx.createLinearGradient(0, 0, 0, 26 / zoom);
  grad.addColorStop(0, 'rgba(127, 212, 255, 0.08)');
  grad.addColorStop(1, 'rgba(127, 212, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(worldLeft, 0, worldRight - worldLeft, 26 / zoom);

  // Marcação central (x = 0) e seta sutil indicando "frente →"
  ctx.strokeStyle = 'rgba(127, 212, 255, 0.25)';
  ctx.lineWidth = 1 / zoom;
  ctx.beginPath();
  ctx.moveTo(0, -10 / zoom);
  ctx.lineTo(0, 10 / zoom);
  ctx.stroke();

  ctx.fillStyle = 'rgba(154, 163, 184, 0.5)';
  ctx.font = `${Math.round(11 / Math.sqrt(zoom))}px "DM Sans", sans-serif`;
  ctx.textBaseline = 'top';
  ctx.fillText('chão', -14 / zoom, 8 / zoom);
  ctx.fillText('frente →', 60 / zoom, 8 / zoom);
  ctx.restore();
}

function drawSkeletonOverlay(
  ctx: CanvasRenderingContext2D,
  fk: Record<JointId, WorldBoneTransform>,
  zoom: number,
  tool: OficinaTool,
  selectedJointId: JointId | null,
  hoveredJointId: JointId | null,
  kinematicsMode: KinematicsMode
): void {
  const interactive = tool === 'testar';
  const boneAlpha = interactive ? 0.92 : 0.45;
  const invZoom = 1 / Math.max(zoom, 0.35);

  ctx.save();
  // Ossos
  for (const boneDef of SKELETON_BONES) {
    if (boneDef.length <= 0) continue;
    const wb = fk[boneDef.id];
    const isHighlighted =
      interactive && (selectedJointId === boneDef.id || hoveredJointId === boneDef.id);
    const isIKBone =
      interactive && kinematicsMode === 'ik' && Boolean(boneDef.ikChain) && boneDef.ikRole !== 'effector';

    ctx.strokeStyle = isHighlighted
      ? STUDIO_COLORS.BONE_ACTIVE
      : isIKBone
      ? 'rgba(127, 212, 255, 0.78)'
      : STUDIO_COLORS.BONE_DEFAULT;
    ctx.globalAlpha = isHighlighted ? 1 : boneAlpha;
    ctx.lineWidth = (isHighlighted ? VISUAL_METRICS.BONE_STROKE_WIDTH + 1 : VISUAL_METRICS.BONE_STROKE_WIDTH) * invZoom;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wb.anchorX, wb.anchorY);
    ctx.lineTo(wb.tipX, wb.tipY);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;

  // Juntas arrastáveis na ponta de cada osso
  for (const boneDef of SKELETON_BONES) {
    if (!boneDef.draggableTip) continue;
    const wb = fk[boneDef.id];
    const isSelected = interactive && selectedJointId === boneDef.id;
    const isHovered = interactive && hoveredJointId === boneDef.id;
    const isIKEffector =
      interactive && kinematicsMode === 'ik' && boneDef.ikRole === 'lower';

    const radius =
      (isSelected || isHovered
        ? VISUAL_METRICS.JOINT_ACTIVE_RADIUS
        : interactive
        ? VISUAL_METRICS.JOINT_RADIUS
        : 3.5) * invZoom;

    if (isSelected || isHovered) {
      ctx.beginPath();
      ctx.fillStyle = isIKEffector
        ? 'rgba(127, 212, 255, 0.22)'
        : 'rgba(255, 46, 196, 0.22)';
      ctx.arc(wb.tipX, wb.tipY, radius * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.fillStyle = isSelected
      ? STUDIO_COLORS.NEON_PINK
      : isIKEffector
      ? STUDIO_COLORS.SKY_CYAN
      : STUDIO_COLORS.JOINT_FILL;
    ctx.strokeStyle = isSelected
      ? '#FFFFFF'
      : isHovered
      ? STUDIO_COLORS.NEON_PINK
      : isIKEffector
      ? '#0E1016'
      : STUDIO_COLORS.JOINT_STROKE;
    ctx.lineWidth = (isIKEffector ? 2 : 1.8) * invZoom;
    ctx.arc(wb.tipX, wb.tipY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Alça do quadril (raiz que move o corpo inteiro)
  const hip = fk.quadril;
  const hipActive = interactive && (selectedJointId === 'quadril' || hoveredJointId === 'quadril');
  const hr = (hipActive ? VISUAL_METRICS.HIP_HANDLE_RADIUS + 2 : interactive ? VISUAL_METRICS.HIP_HANDLE_RADIUS : 5) * invZoom;

  ctx.save();
  ctx.translate(hip.anchorX, hip.anchorY);
  if (hipActive) {
    ctx.beginPath();
    ctx.fillStyle = 'rgba(255, 46, 196, 0.22)';
    ctx.arc(0, 0, hr * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = STUDIO_COLORS.HIP_FILL;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.6 * invZoom;
  ctx.fillRect(-hr * 0.72, -hr * 0.72, hr * 1.44, hr * 1.44);
  ctx.strokeRect(-hr * 0.72, -hr * 0.72, hr * 1.44, hr * 1.44);
  ctx.restore();

  // Dica de etiqueta curta apenas na junta sendo arrastada / hovered no modo Teste
  if (interactive && (hoveredJointId || selectedJointId)) {
    const labelId = hoveredJointId ?? selectedJointId!;
    const def = BONE_MAP[labelId];
    const wb = fk[labelId];
    const tx = labelId === 'quadril' ? wb.anchorX : wb.tipX;
    const ty = labelId === 'quadril' ? wb.anchorY : wb.tipY;
    const text =
      kinematicsMode === 'ik' && def.ikRole === 'lower'
        ? `${def.label} (IK)`
        : def.label;
    ctx.save();
    ctx.font = `500 ${11 * invZoom}px "DM Sans", sans-serif`;
    const tw = ctx.measureText(text).width;
    const padX = 7 * invZoom;
    const boxH = 20 * invZoom;
    const bx = tx - tw / 2 - padX;
    const by = ty - 30 * invZoom;
    ctx.fillStyle = 'rgba(14, 16, 22, 0.9)';
    ctx.strokeStyle = 'rgba(42, 48, 66, 0.95)';
    ctx.lineWidth = 1 * invZoom;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw + padX * 2, boxH, 5 * invZoom);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = STUDIO_COLORS.TEXT_PRIMARY;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + padX, by + boxH / 2);
    ctx.restore();
  }

  ctx.restore();
}

function drawPartGizmo(
  ctx: CanvasRenderingContext2D,
  box: PartDrawBox,
  zoom: number,
  tool: OficinaTool,
  pointerWorld?: { x: number; y: number } | null
): void {
  const invZoom = 1 / Math.max(zoom, 0.35);
  const { scaleHandle, rotateHandle, corners } = getGizmoHandles(box, zoom);

  ctx.save();
  // Caixa delimitadora tracejada em azul-claro
  ctx.strokeStyle = tool === 'pivo' ? 'rgba(255, 46, 196, 0.8)' : STUDIO_COLORS.SKY_CYAN;
  ctx.lineWidth = 1.4 * invZoom;
  ctx.setLineDash([5 * invZoom, 4 * invZoom]);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  if (tool === 'ajustar') {
    // Linha ligando o topo da caixa à alça de girar
    const topMidX = (corners[0].x + corners[1].x) / 2;
    const topMidY = (corners[0].y + corners[1].y) / 2;
    ctx.strokeStyle = STUDIO_COLORS.SKY_CYAN;
    ctx.lineWidth = 1.2 * invZoom;
    ctx.beginPath();
    ctx.moveTo(topMidX, topMidY);
    ctx.lineTo(rotateHandle.x, rotateHandle.y);
    ctx.stroke();

    // Alça de redimensionar (quadrado azul-claro)
    const sr = 6 * invZoom;
    ctx.fillStyle = STUDIO_COLORS.SKY_CYAN;
    ctx.strokeStyle = '#0E1016';
    ctx.lineWidth = 1.6 * invZoom;
    ctx.fillRect(scaleHandle.x - sr, scaleHandle.y - sr, sr * 2, sr * 2);
    ctx.strokeRect(scaleHandle.x - sr, scaleHandle.y - sr, sr * 2, sr * 2);

    // Alça de rotação (círculo azul-claro)
    ctx.beginPath();
    ctx.fillStyle = '#0E1016';
    ctx.strokeStyle = STUDIO_COLORS.SKY_CYAN;
    ctx.lineWidth = 2 * invZoom;
    ctx.arc(rotateHandle.x, rotateHandle.y, 7 * invZoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Mira do ponteiro no modo Marcar Pivô
  if (tool === 'pivo' && pointerWorld) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 46, 196, 0.7)';
    ctx.lineWidth = 1.2 * invZoom;
    const cLen = 14 * invZoom;
    ctx.beginPath();
    ctx.moveTo(pointerWorld.x - cLen, pointerWorld.y);
    ctx.lineTo(pointerWorld.x + cLen, pointerWorld.y);
    ctx.moveTo(pointerWorld.x, pointerWorld.y - cLen);
    ctx.lineTo(pointerWorld.x, pointerWorld.y + cLen);
    ctx.stroke();
    ctx.restore();
  }

  // Bolinha ROSA NEON marcando exatamente o PIVÔ
  const pr = VISUAL_METRICS.PIVOT_RADIUS * invZoom;
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255, 46, 196, 0.25)';
  ctx.arc(box.worldPivotX, box.worldPivotY, pr * 2.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.strokeStyle = STUDIO_COLORS.NEON_PINK;
  ctx.lineWidth = 1.2 * invZoom;
  ctx.moveTo(box.worldPivotX - pr * 1.9, box.worldPivotY);
  ctx.lineTo(box.worldPivotX + pr * 1.9, box.worldPivotY);
  ctx.moveTo(box.worldPivotX, box.worldPivotY - pr * 1.9);
  ctx.lineTo(box.worldPivotX, box.worldPivotY + pr * 1.9);
  ctx.stroke();

  ctx.beginPath();
  ctx.fillStyle = STUDIO_COLORS.NEON_PINK;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.8 * invZoom;
  ctx.arc(box.worldPivotX, box.worldPivotY, pr, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawExtraFallbackShape(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha = 1
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = EXTRA_ELEMENT_DEFAULTS.FALLBACK_COLOR;
  ctx.strokeStyle = EXTRA_ELEMENT_DEFAULTS.FALLBACK_STROKE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, Math.min(width, height) * 0.22);
  ctx.fill();
  ctx.stroke();

  // Cruz guia sutil no centro para facilitar visualizar rotação e pivô
  ctx.strokeStyle = 'rgba(255, 46, 196, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(width * 0.25, height * 0.5);
  ctx.lineTo(width * 0.75, height * 0.5);
  ctx.moveTo(width * 0.5, height * 0.25);
  ctx.lineTo(width * 0.5, height * 0.75);
  ctx.stroke();
  ctx.restore();
}

export function renderCharacterParts(
  ctx: CanvasRenderingContext2D,
  project: CharacterProject,
  fk: Record<JointId, WorldBoneTransform>,
  imageCache: Map<string, HTMLImageElement>,
  alpha = 1,
  onImageLoad?: () => void
): Record<string, PartDrawBox> {
  const boxes: Record<string, PartDrawBox> = {};

  for (const layerId of project.camadas) {
    const fixed = isFixedPartId(layerId);
    const config = fixed
      ? project.pecas[layerId]
      : project.elementosExtras?.[layerId];
    if (!config) continue;

    const box = computeLayerDrawBox(layerId, project, fk);
    if (!box) continue;
    boxes[layerId] = box;
    if (!config.visible) continue;

    ctx.save();
    ctx.translate(box.worldPivotX, box.worldPivotY);
    ctx.rotate(box.worldAngleRad);
    ctx.translate(-box.pivotPxX, -box.pivotPxY);

    if (config.imageDataUrl) {
      const img = getOrLoadImage(imageCache, config.imageDataUrl, onImageLoad);
      if (img) {
        ctx.globalAlpha *= alpha;
        ctx.drawImage(img, 0, 0, box.width, box.height);
      } else if (fixed) {
        drawFallbackShape(ctx, layerId, box.width, box.height, alpha * 0.6);
      } else {
        drawExtraFallbackShape(ctx, box.width, box.height, alpha * 0.6);
      }
    } else if (fixed) {
      drawFallbackShape(ctx, layerId, box.width, box.height, alpha);
    } else {
      drawExtraFallbackShape(ctx, box.width, box.height, alpha);
    }

    ctx.restore();
  }

  return boxes;
}

let sharedTintCanvas: HTMLCanvasElement | null = null;

function drawTintedOnionGhost(
  mainCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number,
  cameraX: number,
  cameraY: number,
  zoom: number,
  project: CharacterProject,
  pose: PoseFrame,
  tintColor: string,
  alpha: number,
  imageCache: Map<string, HTMLImageElement>,
  onImageLoad?: () => void
): void {
  if (!sharedTintCanvas) {
    sharedTintCanvas = document.createElement('canvas');
  }
  const offW = Math.max(1, Math.round(width * dpr));
  const offH = Math.max(1, Math.round(height * dpr));
  if (sharedTintCanvas.width !== offW || sharedTintCanvas.height !== offH) {
    sharedTintCanvas.width = offW;
    sharedTintCanvas.height = offH;
  }
  const octx = sharedTintCanvas.getContext('2d');
  if (!octx) return;

  octx.save();
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.clearRect(0, 0, offW, offH);
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  octx.translate(cameraX, cameraY);
  octx.scale(zoom, zoom);

  const fk = computeForwardKinematics(pose, project.escalaBase);
  renderCharacterParts(octx, project, fk, imageCache, 1, onImageLoad);

  // Tinge a silhueta inteira (PNG ou forma simples) com source-in
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.globalCompositeOperation = 'source-in';
  octx.fillStyle = tintColor;
  octx.fillRect(0, 0, offW, offH);
  octx.restore();

  mainCtx.save();
  mainCtx.setTransform(1, 0, 0, 1, 0, 0);
  mainCtx.globalAlpha = alpha;
  mainCtx.drawImage(sharedTintCanvas, 0, 0);
  mainCtx.restore();
}

export function renderStage(
  options: RenderStageOptions,
  onImageLoad?: () => void
): {
  fk: Record<JointId, WorldBoneTransform>;
  boxes: Record<string, PartDrawBox>;
} {
  const {
    ctx,
    width,
    height,
    dpr,
    cameraX,
    cameraY,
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
    onionPose,
    onionAlpha = 0.25,
    onionPrevPose,
    onionNextPose,
    cleanExport = false,
    hideOverlay = false,
    imageCache,
  } = options;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (cleanExport) {
    ctx.clearRect(0, 0, width, height);
  } else {
    ctx.fillStyle = STUDIO_COLORS.BG_CANVAS;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.translate(cameraX, cameraY);
  ctx.scale(zoom, zoom);

  if (!cleanExport) {
    drawGridAndGround(ctx, width, height, cameraX, cameraY, zoom, showGrid);
  }

  // Casca de cebola simples (compatibilidade)
  if (onionPose) {
    const onionFk = computeForwardKinematics(onionPose, project.escalaBase);
    renderCharacterParts(ctx, project, onionFk, imageCache, onionAlpha, onImageLoad);
  }

  ctx.restore();

  // Casca de cebola dupla com cores distintas (anterior azul-claro, próximo rosa neon)
  if (!cleanExport && onionPrevPose) {
    drawTintedOnionGhost(
      ctx,
      width,
      height,
      dpr,
      cameraX,
      cameraY,
      zoom,
      project,
      onionPrevPose,
      STUDIO_COLORS.ONION_PREV,
      APP_CONFIG.ONION_PREV_ALPHA,
      imageCache,
      onImageLoad
    );
  }

  if (!cleanExport && onionNextPose) {
    drawTintedOnionGhost(
      ctx,
      width,
      height,
      dpr,
      cameraX,
      cameraY,
      zoom,
      project,
      onionNextPose,
      STUDIO_COLORS.ONION_NEXT,
      APP_CONFIG.ONION_NEXT_ALPHA,
      imageCache,
      onImageLoad
    );
  }

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(cameraX, cameraY);
  ctx.scale(zoom, zoom);

  const fk = computeForwardKinematics(pose, project.escalaBase);
  const boxes = renderCharacterParts(ctx, project, fk, imageCache, 1, onImageLoad);

  if (!cleanExport && !hideOverlay) {
    // Contorno sutil no hover em modo Ajustar
    if (tool === 'ajustar' && hoveredPartId && hoveredPartId !== selectedPartId) {
      const hBox = boxes[hoveredPartId];
      const hVisible = isFixedPartId(hoveredPartId)
        ? project.pecas[hoveredPartId]?.visible
        : project.elementosExtras?.[hoveredPartId]?.visible;
      if (hBox && hVisible) {
        const { corners } = getGizmoHandles(hBox, zoom);
        ctx.save();
        ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
        ctx.lineWidth = 1 / Math.max(zoom, 0.35);
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }

    if (showBones || tool === 'testar') {
      drawSkeletonOverlay(
        ctx,
        fk,
        zoom,
        tool,
        selectedJointId,
        hoveredJointId,
        kinematicsMode
      );
    }

    if ((tool === 'ajustar' || tool === 'pivo') && selectedPartId && boxes[selectedPartId]) {
      drawPartGizmo(ctx, boxes[selectedPartId], zoom, tool, pointerWorld);
    }
  }

  ctx.restore();
  return { fk, boxes };
}

/** Renderiza uma miniatura compacta de uma pose para os cartões da linha de quadros */
export function renderPoseThumbnail(
  canvas: HTMLCanvasElement,
  project: CharacterProject,
  pose: PoseFrame,
  imageCache: Map<string, HTMLImageElement>,
  onImageLoad?: () => void
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Fundo sutil + linha de chão discreta
  ctx.fillStyle = STUDIO_COLORS.BG_CANVAS;
  ctx.fillRect(0, 0, w, h);

  const scale = Math.min(w, h) / 290;
  const groundScreenY = h * 0.86;
  const centerX = w * 0.5;

  ctx.strokeStyle = 'rgba(127, 212, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(4, groundScreenY);
  ctx.lineTo(w - 4, groundScreenY);
  ctx.stroke();

  ctx.save();
  ctx.translate(centerX, groundScreenY);
  ctx.scale(scale, scale);
  const fk = computeForwardKinematics(pose, project.escalaBase);
  renderCharacterParts(ctx, project, fk, imageCache, 1, onImageLoad);
  ctx.restore();
}
