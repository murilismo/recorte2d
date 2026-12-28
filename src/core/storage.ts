import {
  APP_CONFIG,
  BONE_MAP,
  DEFAULT_LAYER_ORDER,
  EXTRA_ELEMENT_DEFAULTS,
  PART_DEFINITIONS,
  isFixedPartId,
} from './constants';
import { createNeutralPose } from './kinematics';
import {
  AnimationPreset,
  CharacterProject,
  ExtraElementConfig,
  JointId,
  PartConfig,
  PartId,
  SaveResult,
} from './types';

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createUniqueName(baseName: string, existingNames: string[]): string {
  const clean = baseName.trim() || 'Nova animação';
  const lowerSet = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  if (!lowerSet.has(clean.toLowerCase())) return clean;
  let counter = 2;
  while (lowerSet.has(`${clean} ${counter}`.toLowerCase())) {
    counter++;
  }
  return `${clean} ${counter}`;
}

export function createDefaultPartConfig(partId: PartId): PartConfig {
  const def = PART_DEFINITIONS.find((p) => p.id === partId)!;
  return {
    id: partId,
    imageDataUrl: null,
    imageWidth: 0,
    imageHeight: 0,
    fileName: null,
    offsetX: def.defaultOffsetX,
    offsetY: def.defaultOffsetY,
    scale: 1,
    rotation: def.defaultRotation,
    pivotX: def.defaultPivotX,
    pivotY: def.defaultPivotY,
    visible: true,
  };
}

export function createExtraElement(
  nome: string | undefined,
  existingNames: string[],
  osso: JointId = EXTRA_ELEMENT_DEFAULTS.DEFAULT_BONE
): ExtraElementConfig {
  const uniqueName = createUniqueName(
    nome?.trim() || EXTRA_ELEMENT_DEFAULTS.DEFAULT_NAME,
    existingNames
  );
  return {
    id: makeId('extra'),
    nome: uniqueName,
    osso,
    imageDataUrl: null,
    imageWidth: 0,
    imageHeight: 0,
    fileName: null,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotation: 0,
    pivotX: EXTRA_ELEMENT_DEFAULTS.DEFAULT_PIVOT_X,
    pivotY: EXTRA_ELEMENT_DEFAULTS.DEFAULT_PIVOT_Y,
    visible: true,
  };
}

export function duplicateExtraElement(
  source: ExtraElementConfig,
  existingNames: string[]
): ExtraElementConfig {
  const uniqueName = createUniqueName(`${source.nome} cópia`, existingNames);
  return {
    ...source,
    id: makeId('extra'),
    nome: uniqueName,
  };
}

export function createBlankCharacter(nome?: string): CharacterProject {
  const now = Date.now();
  const pecas = {} as Record<PartId, PartConfig>;
  for (const def of PART_DEFINITIONS) {
    pecas[def.id] = createDefaultPartConfig(def.id);
  }

  return {
    id: makeId('char'),
    nome: nome?.trim() || APP_CONFIG.DEFAULT_CHARACTER_NAME,
    criadoEm: now,
    atualizadoEm: now,
    escalaBase: 1,
    camadas: [...DEFAULT_LAYER_ORDER],
    pecas,
    elementosExtras: {},
    animacoes: [
      {
        id: makeId('anim'),
        nome: 'idle',
        fps: APP_CONFIG.DEFAULT_FPS,
        loop: APP_CONFIG.DEFAULT_LOOP,
        quadros: [createNeutralPose(makeId('frame'))],
      },
    ],
  };
}

export function duplicateCharacter(source: CharacterProject): CharacterProject {
  const now = Date.now();
  const clone: CharacterProject = JSON.parse(JSON.stringify(source));
  clone.id = makeId('char');
  clone.nome = `${source.nome} (cópia)`;
  clone.criadoEm = now;
  clone.atualizadoEm = now;
  return clone;
}

export function loadProjectsFromStorage(): {
  projects: CharacterProject[];
  activeId: string;
} {
  try {
    const raw = localStorage.getItem(APP_CONFIG.STORAGE_PROJECTS_KEY);
    const activeRaw = localStorage.getItem(APP_CONFIG.STORAGE_ACTIVE_ID_KEY);

    if (raw) {
      const parsed = JSON.parse(raw) as CharacterProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Garante que todas as peças existam mesmo após atualizações de esquema
        const normalized = parsed.map(normalizeCharacterProject);
        const foundActive = normalized.some((p) => p.id === activeRaw)
          ? (activeRaw as string)
          : normalized[0].id;
        return { projects: normalized, activeId: foundActive };
      }
    }
  } catch {
    // Se o armazenamento estiver corrompido ou bloqueado, inicia limpo
  }

  const initial = createBlankCharacter(APP_CONFIG.DEFAULT_CHARACTER_NAME);
  return { projects: [initial], activeId: initial.id };
}

export function normalizeCharacterProject(project: CharacterProject): CharacterProject {
  const pecas = { ...project.pecas } as Record<PartId, PartConfig>;
  for (const def of PART_DEFINITIONS) {
    if (!pecas[def.id]) {
      pecas[def.id] = createDefaultPartConfig(def.id);
    }
  }
  const rawExtras =
    project.elementosExtras && typeof project.elementosExtras === 'object'
      ? project.elementosExtras
      : {};
  const elementosExtras: Record<string, ExtraElementConfig> = {};
  for (const [id, extra] of Object.entries(rawExtras)) {
    if (!extra || typeof extra !== 'object') continue;
    const safeOsso: JointId =
      typeof extra.osso === 'string' && Object.prototype.hasOwnProperty.call(BONE_MAP, extra.osso)
        ? (extra.osso as JointId)
        : EXTRA_ELEMENT_DEFAULTS.DEFAULT_BONE;
    elementosExtras[id] = {
      id,
      nome:
        typeof extra.nome === 'string' && extra.nome.trim()
          ? extra.nome
          : EXTRA_ELEMENT_DEFAULTS.DEFAULT_NAME,
      osso: safeOsso,
      imageDataUrl: typeof extra.imageDataUrl === 'string' ? extra.imageDataUrl : null,
      imageWidth: typeof extra.imageWidth === 'number' ? extra.imageWidth : 0,
      imageHeight: typeof extra.imageHeight === 'number' ? extra.imageHeight : 0,
      fileName: typeof extra.fileName === 'string' ? extra.fileName : null,
      offsetX: typeof extra.offsetX === 'number' ? extra.offsetX : 0,
      offsetY: typeof extra.offsetY === 'number' ? extra.offsetY : 0,
      scale: typeof extra.scale === 'number' && extra.scale > 0 ? extra.scale : 1,
      rotation: typeof extra.rotation === 'number' ? extra.rotation : 0,
      pivotX:
        typeof extra.pivotX === 'number'
          ? extra.pivotX
          : EXTRA_ELEMENT_DEFAULTS.DEFAULT_PIVOT_X,
      pivotY:
        typeof extra.pivotY === 'number'
          ? extra.pivotY
          : EXTRA_ELEMENT_DEFAULTS.DEFAULT_PIVOT_Y,
      visible: typeof extra.visible === 'boolean' ? extra.visible : true,
    };
  }

  const existingLayers = Array.isArray(project.camadas) ? project.camadas : [];
  const camadas = existingLayers.filter(
    (id) => isFixedPartId(id) || Object.prototype.hasOwnProperty.call(elementosExtras, id)
  );
  // Remove eventuais duplicatas mantendo a primeira ocorrência
  const dedupedLayers: string[] = [];
  for (const id of camadas) {
    if (!dedupedLayers.includes(id)) dedupedLayers.push(id);
  }
  for (const id of DEFAULT_LAYER_ORDER) {
    if (!dedupedLayers.includes(id)) {
      dedupedLayers.push(id);
    }
  }
  for (const extraId of Object.keys(elementosExtras)) {
    if (!dedupedLayers.includes(extraId)) {
      dedupedLayers.push(extraId);
    }
  }
  const animacoes = Array.isArray(project.animacoes) && project.animacoes.length > 0
    ? project.animacoes
    : [
        {
          id: makeId('anim'),
          nome: 'idle',
          fps: APP_CONFIG.DEFAULT_FPS,
          loop: APP_CONFIG.DEFAULT_LOOP,
          quadros: [createNeutralPose(makeId('frame'))],
        },
      ];
  return {
    ...project,
    camadas: dedupedLayers,
    pecas,
    elementosExtras,
    escalaBase: typeof project.escalaBase === 'number' ? project.escalaBase : 1,
    animacoes,
  };
}

export function saveProjectsToStorage(
  projects: CharacterProject[],
  activeId: string
): SaveResult {
  try {
    const serialized = JSON.stringify(projects);
    const presetsRaw = localStorage.getItem(APP_CONFIG.STORAGE_PRESETS_KEY) ?? '';
    const usedBytes = new Blob([serialized]).size + new Blob([presetsRaw]).size;
    localStorage.setItem(APP_CONFIG.STORAGE_PROJECTS_KEY, serialized);
    localStorage.setItem(APP_CONFIG.STORAGE_ACTIVE_ID_KEY, activeId);
    return {
      ok: true,
      nearLimit: usedBytes >= APP_CONFIG.STORAGE_WARN_BYTES,
      usedBytes,
    };
  } catch (err) {
    return {
      ok: false,
      nearLimit: true,
      usedBytes: 0,
      error:
        err instanceof Error && err.name === 'QuotaExceededError'
          ? 'Armazenamento local cheio. Reduza o tamanho das imagens PNG ou remova personagens antigos.'
          : 'Não foi possível salvar no navegador.',
    };
  }
}

export function loadCustomPresetsFromStorage(): AnimationPreset[] {
  try {
    const raw = localStorage.getItem(APP_CONFIG.STORAGE_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AnimationPreset[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.id === 'string' && Array.isArray(p.quadros) && p.quadros.length > 0)
      .map((p) => ({ ...p, customizado: true }));
  } catch {
    return [];
  }
}

export function saveCustomPresetsToStorage(presets: AnimationPreset[]): SaveResult {
  try {
    const serialized = JSON.stringify(presets);
    const projectsRaw = localStorage.getItem(APP_CONFIG.STORAGE_PROJECTS_KEY) ?? '';
    const usedBytes = new Blob([serialized]).size + new Blob([projectsRaw]).size;
    localStorage.setItem(APP_CONFIG.STORAGE_PRESETS_KEY, serialized);
    return {
      ok: true,
      nearLimit: usedBytes >= APP_CONFIG.STORAGE_WARN_BYTES,
      usedBytes,
    };
  } catch (err) {
    return {
      ok: false,
      nearLimit: true,
      usedBytes: 0,
      error:
        err instanceof Error && err.name === 'QuotaExceededError'
          ? 'Armazenamento local cheio ao salvar preset.'
          : 'Não foi possível salvar o preset no navegador.',
    };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

