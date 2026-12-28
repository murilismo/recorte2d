import {
  ALL_JOINT_IDS,
  APP_CONFIG,
  BONE_MAP,
  EXTRA_ELEMENT_DEFAULTS,
  IK_CHAINS,
  PART_MAP,
  SKELETON_BONES,
  isFixedPartId,
} from './constants';
import {
  CharacterProject,
  ExtraElementConfig,
  IKChainId,
  JointId,
  PartConfig,
  PartDrawBox,
  PartId,
  PoseFrame,
  WorldBoneTransform,
} from './types';

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Normaliza qualquer ângulo para o intervalo [-180, 180] graus */
export function normalizeDeg(deg: number): number {
  let result = ((deg + 180) % 360 + 360) % 360 - 180;
  if (Object.is(result, -0)) result = 0;
  return result;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function createNeutralPose(id = 'pose-neutra'): PoseFrame {
  const angulos = {} as Record<JointId, number>;
  for (const jointId of ALL_JOINT_IDS) {
    angulos[jointId] = 0;
  }
  return {
    id,
    hipX: APP_CONFIG.DEFAULT_HIP_X,
    hipY: APP_CONFIG.DEFAULT_HIP_Y,
    angulos,
  };
}

export function clonePose(pose: PoseFrame, newId?: string): PoseFrame {
  return {
    id: newId ?? pose.id,
    hipX: pose.hipX,
    hipY: pose.hipY,
    angulos: { ...pose.angulos },
  };
}

/**
 * Interpola linearmente duas poses usando o menor arco angular em [-180, 180],
 * evitando voltas completas de 360° ao cruzar zero.
 */
export function interpolatePoses(
  from: PoseFrame,
  to: PoseFrame,
  t: number
): PoseFrame {
  const k = clamp(t, 0, 1);
  const angulos = {} as Record<JointId, number>;
  for (const jointId of ALL_JOINT_IDS) {
    const a = from.angulos[jointId] ?? 0;
    const b = to.angulos[jointId] ?? 0;
    const diff = normalizeDeg(b - a);
    angulos[jointId] = a + diff * k;
  }
  return {
    id: `interp-${from.id}-${to.id}`,
    hipX: from.hipX + (to.hipX - from.hipX) * k,
    hipY: from.hipY + (to.hipY - from.hipY) * k,
    angulos,
  };
}

/**
 * Cinemática direta (FK): calcula posição mundial de âncora, ponta e ângulo
 * para todos os ossos do esqueleto a partir de uma pose.
 */
export function computeForwardKinematics(
  pose: PoseFrame,
  scale = 1
): Record<JointId, WorldBoneTransform> {
  const result = {} as Record<JointId, WorldBoneTransform>;

  for (const bone of SKELETON_BONES) {
    const poseAngleDeg = pose.angulos[bone.id] ?? 0;

    if (!bone.parentId) {
      const worldAngleDeg = bone.restAngle + poseAngleDeg;
      const worldAngleRad = degToRad(worldAngleDeg);
      const length = bone.length * scale;
      result[bone.id] = {
        id: bone.id,
        parentId: null,
        anchorX: pose.hipX,
        anchorY: pose.hipY,
        tipX: pose.hipX + Math.cos(worldAngleRad) * length,
        tipY: pose.hipY + Math.sin(worldAngleRad) * length,
        worldAngleDeg,
        worldAngleRad,
        localAngleDeg: worldAngleDeg,
        poseAngleDeg,
        length,
      };
      continue;
    }

    const parent = result[bone.parentId];
    const cosP = Math.cos(parent.worldAngleRad);
    const sinP = Math.sin(parent.worldAngleRad);
    const offX = bone.anchorOffsetX * scale;
    const offY = bone.anchorOffsetY * scale;

    const anchorX = parent.anchorX + offX * cosP - offY * sinP;
    const anchorY = parent.anchorY + offX * sinP + offY * cosP;

    const localAngleDeg = bone.restAngle + poseAngleDeg;
    const worldAngleDeg = parent.worldAngleDeg + localAngleDeg;
    const worldAngleRad = degToRad(worldAngleDeg);
    const length = bone.length * scale;

    result[bone.id] = {
      id: bone.id,
      parentId: bone.parentId,
      anchorX,
      anchorY,
      tipX: anchorX + Math.cos(worldAngleRad) * length,
      tipY: anchorY + Math.sin(worldAngleRad) * length,
      worldAngleDeg,
      worldAngleRad,
      localAngleDeg,
      poseAngleDeg,
      length,
    };
  }

  return result;
}

/**
 * Solver analítico de IK de 2 ossos (lei dos cossenos).
 * Retorna os ângulos mundiais em radianos para os ossos superior e inferior.
 */
export function solveTwoBoneIK(
  rootX: number,
  rootY: number,
  targetX: number,
  targetY: number,
  len1: number,
  len2: number,
  bendSign: 1 | -1
): { upperWorldDeg: number; lowerWorldDeg: number } {
  const dx = targetX - rootX;
  const dy = targetY - rootY;
  const minReach = Math.abs(len1 - len2) + 0.01;
  const maxReach = (len1 + len2) * 0.9999;
  const dist = clamp(Math.hypot(dx, dy), minReach, maxReach);

  const baseAngle = Math.atan2(dy, dx);

  const cosAlpha = clamp(
    (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist),
    -1,
    1
  );
  const alpha = Math.acos(cosAlpha);

  const cosInterior = clamp(
    (len1 * len1 + len2 * len2 - dist * dist) / (2 * len1 * len2),
    -1,
    1
  );
  const interior = Math.acos(cosInterior);
  const bend = Math.PI - interior;

  const upperWorldRad = baseAngle + bendSign * alpha;
  const lowerWorldRad = upperWorldRad - bendSign * bend;

  return {
    upperWorldDeg: radToDeg(upperWorldRad),
    lowerWorldDeg: radToDeg(lowerWorldRad),
  };
}

/**
 * Atualiza a pose ao arrastar a ponta de um osso (FK) ou o efetuador (IK).
 */
export function applyBoneDrag(
  pose: PoseFrame,
  boneId: JointId,
  targetWorldX: number,
  targetWorldY: number,
  mode: 'fk' | 'ik',
  ikBendFlips: Partial<Record<IKChainId, 1 | -1>>,
  scale = 1
): PoseFrame {
  const nextPose: PoseFrame = {
    ...pose,
    angulos: { ...pose.angulos },
  };

  if (boneId === 'quadril') {
    nextPose.hipX = round2(targetWorldX);
    nextPose.hipY = round2(targetWorldY);
    return nextPose;
  }

  const fk = computeForwardKinematics(pose, scale);
  const boneDef = BONE_MAP[boneId];
  const worldBone = fk[boneId];

  // Se modo IK estiver ativo e o osso arrastado for o final da cadeia (antebraço ou canela)
  if (mode === 'ik' && boneDef.ikChain && boneDef.ikRole === 'lower') {
    const chain = IK_CHAINS[boneDef.ikChain];
    const upperDef = BONE_MAP[chain.upperBone];
    const lowerDef = BONE_MAP[chain.lowerBone];
    const upperWorld = fk[chain.upperBone];
    const parentWorld = upperDef.parentId ? fk[upperDef.parentId] : null;
    const parentWorldDeg = parentWorld ? parentWorld.worldAngleDeg : 0;

    const bendSign = ikBendFlips[chain.id] ?? chain.defaultBendSign;
    const solved = solveTwoBoneIK(
      upperWorld.anchorX,
      upperWorld.anchorY,
      targetWorldX,
      targetWorldY,
      upperDef.length * scale,
      lowerDef.length * scale,
      bendSign
    );

    nextPose.angulos[chain.upperBone] = round2(
      normalizeDeg(solved.upperWorldDeg - parentWorldDeg - upperDef.restAngle)
    );
    nextPose.angulos[chain.lowerBone] = round2(
      normalizeDeg(solved.lowerWorldDeg - solved.upperWorldDeg - lowerDef.restAngle)
    );
    return nextPose;
  }

  // FK padrão: gira o osso para apontar diretamente para o ponteiro
  const dx = targetWorldX - worldBone.anchorX;
  const dy = targetWorldY - worldBone.anchorY;
  if (Math.hypot(dx, dy) < 1) {
    return nextPose;
  }

  const desiredWorldDeg = radToDeg(Math.atan2(dy, dx));
  const parentWorldDeg = boneDef.parentId ? fk[boneDef.parentId].worldAngleDeg : 0;
  const nextAngle = normalizeDeg(desiredWorldDeg - parentWorldDeg - boneDef.restAngle);

  nextPose.angulos[boneId] = round2(nextAngle);
  return nextPose;
}

/**
 * Calcula a caixa e transformação mundial de uma peça (sprite ou forma simples).
 * O pivô (pivotX, pivotY) ancora diretamente na âncora do osso (+ offsetX/offsetY).
 */
export function computePartDrawBox(
  partId: PartId,
  config: PartConfig,
  fk: Record<JointId, WorldBoneTransform>,
  baseScale = 1
): PartDrawBox {
  const def = PART_MAP[partId];
  const bone = fk[def.boneId];

  let width: number;
  let height: number;

  if (config.imageDataUrl && config.imageWidth > 0 && config.imageHeight > 0) {
    // Normaliza a dimensão inicial para que qualquer PNG caiba bem próximo do tamanho do osso
    const maxDim = Math.max(config.imageWidth, config.imageHeight);
    const refLength = Math.max(def.fallbackLength, 24);
    const fitFactor = (refLength * 1.15) / maxDim;
    width = config.imageWidth * fitFactor * config.scale * baseScale;
    height = config.imageHeight * fitFactor * config.scale * baseScale;
  } else {
    width = def.fallbackLength * config.scale * baseScale;
    height = def.fallbackThickness * config.scale * baseScale;
  }

  const pivotPxX = width * config.pivotX;
  const pivotPxY = height * config.pivotY;

  const cosB = Math.cos(bone.worldAngleRad);
  const sinB = Math.sin(bone.worldAngleRad);
  const offX = config.offsetX * baseScale;
  const offY = config.offsetY * baseScale;

  const worldPivotX = bone.anchorX + offX * cosB - offY * sinB;
  const worldPivotY = bone.anchorY + offX * sinB + offY * cosB;

  const worldAngleDeg = bone.worldAngleDeg + config.rotation;
  const worldAngleRad = degToRad(worldAngleDeg);

  return {
    partId,
    boneId: def.boneId,
    width,
    height,
    pivotPxX,
    pivotPxY,
    worldPivotX,
    worldPivotY,
    worldAngleRad,
    worldAngleDeg,
  };
}

/**
 * Calcula a caixa e transformação mundial de um elemento extra livre preso a uma junta escolhida.
 */
export function computeExtraDrawBox(
  extra: ExtraElementConfig,
  fk: Record<JointId, WorldBoneTransform>,
  baseScale = 1
): PartDrawBox {
  const bone = fk[extra.osso] ?? fk.quadril;

  let width: number;
  let height: number;

  if (extra.imageDataUrl && extra.imageWidth > 0 && extra.imageHeight > 0) {
    const maxDim = Math.max(extra.imageWidth, extra.imageHeight);
    const refLength = EXTRA_ELEMENT_DEFAULTS.DEFAULT_WIDTH * 1.15;
    const fitFactor = refLength / maxDim;
    width = extra.imageWidth * fitFactor * extra.scale * baseScale;
    height = extra.imageHeight * fitFactor * extra.scale * baseScale;
  } else {
    width = EXTRA_ELEMENT_DEFAULTS.DEFAULT_WIDTH * extra.scale * baseScale;
    height = EXTRA_ELEMENT_DEFAULTS.DEFAULT_HEIGHT * extra.scale * baseScale;
  }

  const pivotPxX = width * extra.pivotX;
  const pivotPxY = height * extra.pivotY;

  const cosB = Math.cos(bone.worldAngleRad);
  const sinB = Math.sin(bone.worldAngleRad);
  const offX = extra.offsetX * baseScale;
  const offY = extra.offsetY * baseScale;

  const worldPivotX = bone.anchorX + offX * cosB - offY * sinB;
  const worldPivotY = bone.anchorY + offX * sinB + offY * cosB;

  const worldAngleDeg = bone.worldAngleDeg + extra.rotation;
  const worldAngleRad = degToRad(worldAngleDeg);

  return {
    partId: extra.id,
    boneId: bone.id,
    width,
    height,
    pivotPxX,
    pivotPxY,
    worldPivotX,
    worldPivotY,
    worldAngleRad,
    worldAngleDeg,
  };
}

/** Resolve a caixa de desenho tanto para peças fixas do corpo quanto para elementos extras */
export function computeLayerDrawBox(
  layerId: string,
  project: CharacterProject,
  fk: Record<JointId, WorldBoneTransform>
): PartDrawBox | null {
  if (isFixedPartId(layerId)) {
    const cfg = project.pecas[layerId];
    if (!cfg) return null;
    return computePartDrawBox(layerId, cfg, fk, project.escalaBase);
  }
  const extra = project.elementosExtras?.[layerId];
  if (!extra) return null;
  return computeExtraDrawBox(extra, fk, project.escalaBase);
}

/** Converte um ponto do mundo para coordenadas locais (0..width, 0..height) da peça */
export function worldToPartLocal(
  worldX: number,
  worldY: number,
  box: PartDrawBox
): { localX: number; localY: number; normX: number; normY: number } {
  const dx = worldX - box.worldPivotX;
  const dy = worldY - box.worldPivotY;
  const cos = Math.cos(-box.worldAngleRad);
  const sin = Math.sin(-box.worldAngleRad);
  const relX = dx * cos - dy * sin;
  const relY = dx * sin + dy * cos;

  const localX = relX + box.pivotPxX;
  const localY = relY + box.pivotPxY;

  return {
    localX,
    localY,
    normX: box.width > 0 ? localX / box.width : 0.5,
    normY: box.height > 0 ? localY / box.height : 0.5,
  };
}

/** Converte um ponto local relativo ao pivô para coordenadas mundiais */
export function partLocalOffsetToWorld(
  relFromPivotX: number,
  relFromPivotY: number,
  box: PartDrawBox
): { x: number; y: number } {
  const cos = Math.cos(box.worldAngleRad);
  const sin = Math.sin(box.worldAngleRad);
  return {
    x: box.worldPivotX + relFromPivotX * cos - relFromPivotY * sin,
    y: box.worldPivotY + relFromPivotX * sin + relFromPivotY * cos,
  };
}

/** Testa se um ponto do mundo está dentro da caixa rotacionada de uma peça */
export function hitTestPart(
  worldX: number,
  worldY: number,
  box: PartDrawBox,
  padding = 6
): boolean {
  const { localX, localY } = worldToPartLocal(worldX, worldY, box);
  return (
    localX >= -padding &&
    localX <= box.width + padding &&
    localY >= -padding &&
    localY <= box.height + padding
  );
}
