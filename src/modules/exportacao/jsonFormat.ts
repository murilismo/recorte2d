import {
  ALL_JOINT_IDS,
  APP_CONFIG,
  BONE_MAP,
  DEFAULT_LAYER_ORDER,
  EXTRA_ELEMENT_DEFAULTS,
  PART_DEFINITIONS,
  PART_MAP,
  SKELETON_BONES,
} from '../../core/constants';
import { createDefaultPartConfig, createUniqueName, makeId } from '../../core/storage';
import {
  AnimationClip,
  CharacterProject,
  ExtraElementConfig,
  JointId,
  PartConfig,
  PartId,
  PoseFrame,
} from '../../core/types';

/**
 * Formato público, limpo, estável e autodocumentado exportado pelo Recorte2D
 * para consumo direto em engines de jogo 2D.
 */
export interface ExportedSkeletonBone {
  id: JointId;
  nome: string;
  pai: JointId | null;
  anguloRepouso: number;
  ancoraX: number;
  ancoraY: number;
  comprimento: number;
}

export interface ExportedPart {
  osso: JointId;
  /** Data URL PNG transparente embutida em base64, ou null quando usa forma simples */
  imagem: string | null;
  nomeArquivo: string | null;
  larguraOriginal: number;
  alturaOriginal: number;
  offsetX: number;
  offsetY: number;
  escala: number;
  rotacaoBase: number;
  pivoX: number;
  pivoY: number;
  visivel: boolean;
}

export interface ExportedExtraElement extends ExportedPart {
  id: string;
  nome: string;
}

export interface ExportedFrame {
  quadrilX: number;
  quadrilY: number;
  /** Ângulos em graus relativos ao osso pai (0 = pose neutra de repouso) */
  angulos: Record<JointId, number>;
}

export interface ExportedAnimation {
  nome: string;
  fps: number;
  loop: boolean;
  quadros: ExportedFrame[];
}

export interface ExportedCharacterPayload {
  formato: typeof APP_CONFIG.EXPORT_FORMAT_NAME;
  versao: typeof APP_CONFIG.EXPORT_SCHEMA_VERSION;
  tipo: 'personagem';
  exportadoEm: string;
  unidadeAngulo: 'graus_relativos_ao_pai';
  direcaoPadrao: 'direita';
  personagem: {
    nome: string;
    escalaBase: number;
    /** Ordem de desenho de TRÁS para a FRENTE (último item = na frente), incluindo peças fixas e elementos extras */
    camadas: string[];
    esqueleto: ExportedSkeletonBone[];
    pecas: Record<PartId, ExportedPart>;
    elementosExtras?: Record<string, ExportedExtraElement>;
  };
  animacoes: ExportedAnimation[];
}

export interface ExportedAnimationsOnlyPayload {
  formato: typeof APP_CONFIG.EXPORT_FORMAT_NAME;
  versao: typeof APP_CONFIG.EXPORT_SCHEMA_VERSION;
  tipo: 'animacoes';
  exportadoEm: string;
  unidadeAngulo: 'graus_relativos_ao_pai';
  direcaoPadrao: 'direita';
  origemPersonagem: string;
  animacoes: ExportedAnimation[];
}

export type AnyExportedPayload =
  | ExportedCharacterPayload
  | ExportedAnimationsOnlyPayload;

export interface HeavyPartInfo {
  partId: string;
  label: string;
  bytes: number;
}

export interface JsonSizeReport {
  totalBytes: number;
  isLarge: boolean;
  heaviestParts: HeavyPartInfo[];
}

function roundNum(val: number, decimals = 3): number {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

function serializeAnimation(anim: AnimationClip): ExportedAnimation {
  return {
    nome: anim.nome,
    fps: anim.fps,
    loop: anim.loop,
    quadros: anim.quadros.map((q) => {
      const angulos = {} as Record<JointId, number>;
      for (const j of ALL_JOINT_IDS) {
        angulos[j] = roundNum(q.angulos[j] ?? 0, 2);
      }
      return {
        quadrilX: roundNum(q.hipX, 2),
        quadrilY: roundNum(q.hipY, 2),
        angulos,
      };
    }),
  };
}

export function buildCharacterExportPayload(
  project: CharacterProject
): ExportedCharacterPayload {
  const pecas = {} as Record<PartId, ExportedPart>;
  for (const def of PART_DEFINITIONS) {
    const cfg = project.pecas[def.id];
    pecas[def.id] = {
      osso: def.boneId,
      imagem: cfg.imageDataUrl,
      nomeArquivo: cfg.fileName,
      larguraOriginal: cfg.imageWidth,
      alturaOriginal: cfg.imageHeight,
      offsetX: roundNum(cfg.offsetX, 2),
      offsetY: roundNum(cfg.offsetY, 2),
      escala: roundNum(cfg.scale, 4),
      rotacaoBase: roundNum(cfg.rotation, 2),
      pivoX: roundNum(cfg.pivotX, 4),
      pivoY: roundNum(cfg.pivotY, 4),
      visivel: cfg.visible,
    };
  }

  const elementosExtras: Record<string, ExportedExtraElement> = {};
  for (const [id, extra] of Object.entries(project.elementosExtras ?? {})) {
    elementosExtras[id] = {
      id: extra.id,
      nome: extra.nome,
      osso: extra.osso,
      imagem: extra.imageDataUrl,
      nomeArquivo: extra.fileName,
      larguraOriginal: extra.imageWidth,
      alturaOriginal: extra.imageHeight,
      offsetX: roundNum(extra.offsetX, 2),
      offsetY: roundNum(extra.offsetY, 2),
      escala: roundNum(extra.scale, 4),
      rotacaoBase: roundNum(extra.rotation, 2),
      pivoX: roundNum(extra.pivotX, 4),
      pivoY: roundNum(extra.pivotY, 4),
      visivel: extra.visible,
    };
  }

  return {
    formato: APP_CONFIG.EXPORT_FORMAT_NAME,
    versao: APP_CONFIG.EXPORT_SCHEMA_VERSION,
    tipo: 'personagem',
    exportadoEm: new Date().toISOString(),
    unidadeAngulo: 'graus_relativos_ao_pai',
    direcaoPadrao: 'direita',
    personagem: {
      nome: project.nome,
      escalaBase: roundNum(project.escalaBase, 4),
      camadas: [...project.camadas],
      esqueleto: SKELETON_BONES.map((b) => ({
        id: b.id,
        nome: b.label,
        pai: b.parentId,
        anguloRepouso: b.restAngle,
        ancoraX: b.anchorOffsetX,
        ancoraY: b.anchorOffsetY,
        comprimento: b.length,
      })),
      pecas,
      ...(Object.keys(elementosExtras).length > 0 ? { elementosExtras } : {}),
    },
    animacoes: project.animacoes.map(serializeAnimation),
  };
}

export function buildAnimationsOnlyExportPayload(
  project: CharacterProject,
  animations: AnimationClip[]
): ExportedAnimationsOnlyPayload {
  return {
    formato: APP_CONFIG.EXPORT_FORMAT_NAME,
    versao: APP_CONFIG.EXPORT_SCHEMA_VERSION,
    tipo: 'animacoes',
    exportadoEm: new Date().toISOString(),
    unidadeAngulo: 'graus_relativos_ao_pai',
    direcaoPadrao: 'direita',
    origemPersonagem: project.nome,
    animacoes: animations.map(serializeAnimation),
  };
}

export function analyzeCharacterJsonSize(
  project: CharacterProject
): JsonSizeReport {
  const payload = buildCharacterExportPayload(project);
  const serialized = JSON.stringify(payload);
  const totalBytes = new Blob([serialized]).size;

  const fixedSizes: HeavyPartInfo[] = PART_DEFINITIONS.map((def) => {
    const img = project.pecas[def.id]?.imageDataUrl;
    const bytes = img ? new Blob([img]).size : 0;
    return { partId: def.id, label: def.label, bytes };
  });

  const extraSizes: HeavyPartInfo[] = Object.values(project.elementosExtras ?? {}).map(
    (extra) => {
      const bytes = extra.imageDataUrl ? new Blob([extra.imageDataUrl]).size : 0;
      return { partId: extra.id, label: extra.nome, bytes };
    }
  );

  const partsWithSize = [...fixedSizes, ...extraSizes]
    .filter((item) => item.bytes > 0)
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 4);

  return {
    totalBytes,
    isLarge: totalBytes >= APP_CONFIG.JSON_WARN_BYTES,
    heaviestParts: partsWithSize,
  };
}

function parseAnimation(raw: unknown, index: number): AnimationClip | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawFrames = Array.isArray(obj.quadros) ? obj.quadros : [];
  if (rawFrames.length === 0) return null;

  const quadros: PoseFrame[] = rawFrames.map((fRaw, fIdx) => {
    const fObj = (fRaw && typeof fRaw === 'object' ? fRaw : {}) as Record<string, unknown>;
    const rawAngles = (fObj.angulos && typeof fObj.angulos === 'object'
      ? fObj.angulos
      : {}) as Record<string, unknown>;
    const angulos = {} as Record<JointId, number>;
    for (const j of ALL_JOINT_IDS) {
      const val = rawAngles[j];
      angulos[j] = typeof val === 'number' && Number.isFinite(val) ? val : 0;
    }
    const hipX =
      typeof fObj.quadrilX === 'number' && Number.isFinite(fObj.quadrilX)
        ? fObj.quadrilX
        : typeof fObj.hipX === 'number' && Number.isFinite(fObj.hipX)
        ? fObj.hipX
        : 0;
    const hipY =
      typeof fObj.quadrilY === 'number' && Number.isFinite(fObj.quadrilY)
        ? fObj.quadrilY
        : typeof fObj.hipY === 'number' && Number.isFinite(fObj.hipY)
        ? fObj.hipY
        : APP_CONFIG.DEFAULT_HIP_Y;

    return {
      id: makeId(`frame_${fIdx}`),
      hipX,
      hipY,
      angulos,
    };
  });

  const fpsNum =
    typeof obj.fps === 'number' && Number.isFinite(obj.fps) && obj.fps > 0
      ? Math.round(obj.fps)
      : APP_CONFIG.DEFAULT_FPS;

  return {
    id: makeId('anim'),
    nome:
      typeof obj.nome === 'string' && obj.nome.trim()
        ? obj.nome.trim()
        : `Animação ${index + 1}`,
    fps: fpsNum,
    loop: typeof obj.loop === 'boolean' ? obj.loop : APP_CONFIG.DEFAULT_LOOP,
    quadros,
  };
}

export type ImportParseResult =
  | {
      ok: true;
      kind: 'personagem';
      character: CharacterProject;
    }
  | {
      ok: true;
      kind: 'animacoes';
      animations: AnimationClip[];
      sourceName?: string;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Lê e valida um JSON exportado (personagem completo OU só animações).
 * Restaura fielmente pivôs, offsets, escalas, rotações base, camadas, imagens e ângulos.
 */
export function parseImportedJson(
  rawText: string,
  existingCharacterNames: string[],
  existingAnimationNames: string[]
): ImportParseResult {
  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }

  if (!data || typeof data !== 'object') {
    return { ok: false, error: 'Estrutura do JSON inválida.' };
  }

  const obj = data as Record<string, unknown>;

  if (obj.formato !== APP_CONFIG.EXPORT_FORMAT_NAME) {
    return {
      ok: false,
      error: 'Este arquivo não foi exportado pelo Recorte2D (campo "formato" inválido).',
    };
  }

  const rawAnims = Array.isArray(obj.animacoes) ? obj.animacoes : [];
  const parsedAnims = rawAnims
    .map((a, idx) => parseAnimation(a, idx))
    .filter((a): a is AnimationClip => a !== null);

  // Caso 1: Só animações
  if (obj.tipo === 'animacoes') {
    if (parsedAnims.length === 0) {
      return { ok: false, error: 'Nenhuma animação válida encontrada neste arquivo.' };
    }
    const usedNames = [...existingAnimationNames];
    const renamedAnims = parsedAnims.map((anim) => {
      const unique = createUniqueName(anim.nome, usedNames);
      usedNames.push(unique);
      return { ...anim, nome: unique };
    });
    return {
      ok: true,
      kind: 'animacoes',
      animations: renamedAnims,
      sourceName:
        typeof obj.origemPersonagem === 'string' ? obj.origemPersonagem : undefined,
    };
  }

  // Caso 2: Personagem completo
  if (obj.tipo === 'personagem' || (obj.personagem && typeof obj.personagem === 'object')) {
    const pObj = obj.personagem as Record<string, unknown> | undefined;
    if (!pObj || typeof pObj !== 'object') {
      return { ok: false, error: 'Dados do personagem ausentes no JSON.' };
    }

    const rawName =
      typeof pObj.nome === 'string' && pObj.nome.trim()
        ? pObj.nome.trim()
        : 'Personagem importado';
    const uniqueName = createUniqueName(rawName, existingCharacterNames);

    const rawParts = (pObj.pecas && typeof pObj.pecas === 'object'
      ? pObj.pecas
      : {}) as Record<string, unknown>;

    const pecas = {} as Record<PartId, PartConfig>;
    for (const def of PART_DEFINITIONS) {
      const defaults = createDefaultPartConfig(def.id);
      const rPart = rawParts[def.id];
      if (!rPart || typeof rPart !== 'object') {
        pecas[def.id] = defaults;
        continue;
      }
      const rp = rPart as Record<string, unknown>;
      const imageDataUrl =
        typeof rp.imagem === 'string' && rp.imagem.startsWith('data:image/')
          ? rp.imagem
          : null;

      pecas[def.id] = {
        id: def.id,
        imageDataUrl,
        imageWidth:
          typeof rp.larguraOriginal === 'number' && Number.isFinite(rp.larguraOriginal)
            ? rp.larguraOriginal
            : 0,
        imageHeight:
          typeof rp.alturaOriginal === 'number' && Number.isFinite(rp.alturaOriginal)
            ? rp.alturaOriginal
            : 0,
        fileName:
          typeof rp.nomeArquivo === 'string'
            ? rp.nomeArquivo
            : imageDataUrl
            ? `${def.id}.png`
            : null,
        offsetX:
          typeof rp.offsetX === 'number' && Number.isFinite(rp.offsetX)
            ? rp.offsetX
            : defaults.offsetX,
        offsetY:
          typeof rp.offsetY === 'number' && Number.isFinite(rp.offsetY)
            ? rp.offsetY
            : defaults.offsetY,
        scale:
          typeof rp.escala === 'number' && Number.isFinite(rp.escala) && rp.escala > 0
            ? rp.escala
            : defaults.scale,
        rotation:
          typeof rp.rotacaoBase === 'number' && Number.isFinite(rp.rotacaoBase)
            ? rp.rotacaoBase
            : defaults.rotation,
        pivotX:
          typeof rp.pivoX === 'number' && Number.isFinite(rp.pivoX)
            ? rp.pivoX
            : defaults.pivotX,
        pivotY:
          typeof rp.pivoY === 'number' && Number.isFinite(rp.pivoY)
            ? rp.pivoY
            : defaults.pivotY,
        visible: typeof rp.visivel === 'boolean' ? rp.visivel : true,
      };
    }

    // Elementos extras livres (opcional para compatibilidade com JSONs antigos)
    const elementosExtras: Record<string, ExtraElementConfig> = {};
    const rawExtras =
      pObj.elementosExtras && typeof pObj.elementosExtras === 'object'
        ? (pObj.elementosExtras as Record<string, unknown>)
        : {};
    for (const [rawKey, rawVal] of Object.entries(rawExtras)) {
      if (!rawVal || typeof rawVal !== 'object') continue;
      const re = rawVal as Record<string, unknown>;
      const id =
        typeof re.id === 'string' && re.id.trim()
          ? re.id.trim()
          : rawKey.trim();
      if (!id || Object.prototype.hasOwnProperty.call(PART_MAP, id)) continue;

      const rawBone = typeof re.osso === 'string' ? re.osso : '';
      const osso: JointId = Object.prototype.hasOwnProperty.call(BONE_MAP, rawBone)
        ? (rawBone as JointId)
        : EXTRA_ELEMENT_DEFAULTS.DEFAULT_BONE;
      const imageDataUrl =
        typeof re.imagem === 'string' && re.imagem.startsWith('data:image/')
          ? re.imagem
          : null;
      const nome =
        typeof re.nome === 'string' && re.nome.trim()
          ? re.nome.trim()
          : EXTRA_ELEMENT_DEFAULTS.DEFAULT_NAME;

      elementosExtras[id] = {
        id,
        nome,
        osso,
        imageDataUrl,
        imageWidth:
          typeof re.larguraOriginal === 'number' && Number.isFinite(re.larguraOriginal)
            ? re.larguraOriginal
            : 0,
        imageHeight:
          typeof re.alturaOriginal === 'number' && Number.isFinite(re.alturaOriginal)
            ? re.alturaOriginal
            : 0,
        fileName:
          typeof re.nomeArquivo === 'string'
            ? re.nomeArquivo
            : imageDataUrl
            ? `${nome}.png`
            : null,
        offsetX:
          typeof re.offsetX === 'number' && Number.isFinite(re.offsetX) ? re.offsetX : 0,
        offsetY:
          typeof re.offsetY === 'number' && Number.isFinite(re.offsetY) ? re.offsetY : 0,
        scale:
          typeof re.escala === 'number' && Number.isFinite(re.escala) && re.escala > 0
            ? re.escala
            : 1,
        rotation:
          typeof re.rotacaoBase === 'number' && Number.isFinite(re.rotacaoBase)
            ? re.rotacaoBase
            : 0,
        pivotX:
          typeof re.pivoX === 'number' && Number.isFinite(re.pivoX)
            ? re.pivoX
            : EXTRA_ELEMENT_DEFAULTS.DEFAULT_PIVOT_X,
        pivotY:
          typeof re.pivoY === 'number' && Number.isFinite(re.pivoY)
            ? re.pivoY
            : EXTRA_ELEMENT_DEFAULTS.DEFAULT_PIVOT_Y,
        visible: typeof re.visivel === 'boolean' ? re.visivel : true,
      };
    }

    const validPartSet = new Set(Object.keys(PART_MAP));
    const validExtraSet = new Set(Object.keys(elementosExtras));
    const rawLayers = Array.isArray(pObj.camadas) ? pObj.camadas : [];
    const camadas: string[] = [];
    for (const item of rawLayers) {
      if (
        typeof item === 'string' &&
        (validPartSet.has(item) || validExtraSet.has(item)) &&
        !camadas.includes(item)
      ) {
        camadas.push(item);
      }
    }
    for (const fallbackId of DEFAULT_LAYER_ORDER) {
      if (!camadas.includes(fallbackId)) {
        camadas.push(fallbackId);
      }
    }
    for (const extraId of validExtraSet) {
      if (!camadas.includes(extraId)) {
        camadas.push(extraId);
      }
    }

    const now = Date.now();
    const character: CharacterProject = {
      id: makeId('char'),
      nome: uniqueName,
      criadoEm: now,
      atualizadoEm: now,
      escalaBase:
        typeof pObj.escalaBase === 'number' && Number.isFinite(pObj.escalaBase) && pObj.escalaBase > 0
          ? pObj.escalaBase
          : 1,
      camadas,
      pecas,
      elementosExtras,
      animacoes:
        parsedAnims.length > 0
          ? parsedAnims
          : [
              {
                id: makeId('anim'),
                nome: 'idle',
                fps: APP_CONFIG.DEFAULT_FPS,
                loop: APP_CONFIG.DEFAULT_LOOP,
                quadros: [
                  {
                    id: makeId('frame'),
                    hipX: APP_CONFIG.DEFAULT_HIP_X,
                    hipY: APP_CONFIG.DEFAULT_HIP_Y,
                    angulos: ALL_JOINT_IDS.reduce((acc, j) => {
                      acc[j] = 0;
                      return acc;
                    }, {} as Record<JointId, number>),
                  },
                ],
              },
            ],
    };

    return { ok: true, kind: 'personagem', character };
  }

  return { ok: false, error: 'Tipo de JSON não reconhecido.' };
}

export function slugifyFileName(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'recorte2d'
  );
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function downloadJson(payload: AnyExportedPayload, fileName: string): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, fileName);
}
