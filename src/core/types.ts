export type AppTab = 'oficina' | 'mesa' | 'exportacao';

export type OficinaTool = 'ajustar' | 'pivo' | 'testar';

export type KinematicsMode = 'fk' | 'ik';

export type JointId =
  | 'quadril'
  | 'torso'
  | 'cabeca'
  | 'ombro_frente'
  | 'cotovelo_frente'
  | 'mao_frente'
  | 'arma'
  | 'ombro_tras'
  | 'cotovelo_tras'
  | 'mao_tras'
  | 'quadril_frente'
  | 'joelho_frente'
  | 'pe_frente'
  | 'quadril_tras'
  | 'joelho_tras'
  | 'pe_tras';

export type PartId =
  | 'cabeca'
  | 'torso'
  | 'braco_frente'
  | 'antebraco_frente'
  | 'mao_frente'
  | 'braco_tras'
  | 'antebraco_tras'
  | 'mao_tras'
  | 'coxa_frente'
  | 'canela_frente'
  | 'pe_frente'
  | 'coxa_tras'
  | 'canela_tras'
  | 'pe_tras'
  | 'arma';

/** ID de qualquer camada: peça fixa do corpo ou elemento extra ("extra_...") */
export type LayerId = string;

export type IKChainId = 'braco_frente' | 'braco_tras' | 'perna_frente' | 'perna_tras';

export interface BoneDefinition {
  id: JointId;
  label: string;
  parentId: JointId | null;
  /** Ângulo em graus relativo ao osso pai na pose neutra (olhando para a direita) */
  restAngle: number;
  /** Deslocamento no espaço local do osso pai (+X aponta ao longo do pai) */
  anchorOffsetX: number;
  anchorOffsetY: number;
  /** Comprimento do osso em unidades do palco */
  length: number;
  /** Se true, este osso tem um alvo de arraste na sua ponta */
  draggableTip: boolean;
  /** Cadeia IK da qual faz parte, se aplicável */
  ikChain?: IKChainId;
  /** Papel dentro da cadeia IK */
  ikRole?: 'upper' | 'lower' | 'effector';
}

export interface IKChainDefinition {
  id: IKChainId;
  label: string;
  upperBone: JointId;
  lowerBone: JointId;
  effectorJoint: JointId;
  /** Direção natural da dobra em coordenadas Y para baixo (+1 = cotovelo para trás, -1 = joelho para frente) */
  defaultBendSign: 1 | -1;
}

export type FallbackShape =
  | 'head'
  | 'torso'
  | 'limb'
  | 'hand'
  | 'foot'
  | 'weapon';

export interface PartDefinition {
  id: PartId;
  label: string;
  boneId: JointId;
  /** Cor da forma simples colorida quando não há PNG enviado */
  fallbackColor: string;
  /** Contorno da forma simples */
  fallbackStroke: string;
  fallbackShape: FallbackShape;
  /** Dimensões padrão da forma simples (largura ao longo do osso, espessura) */
  fallbackLength: number;
  fallbackThickness: number;
  /** Pivô normalizado inicial (0..1) */
  defaultPivotX: number;
  defaultPivotY: number;
  /** Offset inicial em relação à âncora do osso (espaço local do osso) */
  defaultOffsetX: number;
  defaultOffsetY: number;
  /** Rotação extra inicial em graus */
  defaultRotation: number;
}

export interface PartConfig {
  id: PartId;
  /** Data URL PNG transparente, ou null para usar forma simples colorida */
  imageDataUrl: string | null;
  imageWidth: number;
  imageHeight: number;
  fileName: string | null;
  /** Deslocamento fino relativo ao osso (unidades do palco) */
  offsetX: number;
  offsetY: number;
  /** Escala da peça (1 = tamanho padrão) */
  scale: number;
  /** Rotação base da peça em graus relativa ao osso */
  rotation: number;
  /** Pivô normalizado (0..1) dentro da caixa da peça */
  pivotX: number;
  pivotY: number;
  /** Visibilidade da camada */
  visible: boolean;
}

export interface ExtraElementConfig extends Omit<PartConfig, 'id'> {
  id: string;
  /** Nome editável exibido na Oficina e exportado no JSON (ex.: "saia", "chapéu") */
  nome: string;
  /** Junta-mãe do esqueleto à qual o elemento acompanha movimento e rotação */
  osso: JointId;
}

export interface PoseFrame {
  id: string;
  hipX: number;
  hipY: number;
  /** Ângulos em graus relativos ao osso pai (0 = pose neutra) */
  angulos: Record<JointId, number>;
}

export interface AnimationClip {
  id: string;
  nome: string;
  fps: number;
  loop: boolean;
  quadros: PoseFrame[];
}

export interface CharacterProject {
  id: string;
  nome: string;
  criadoEm: number;
  atualizadoEm: number;
  escalaBase: number;
  /** Ordem de desenho de TRÁS para a FRENTE (último item = na frente); inclui peças fixas e extras */
  camadas: string[];
  pecas: Record<PartId, PartConfig>;
  /** Elementos extras livres (saia, chapéu, capa, cauda etc.) indexados por ID único */
  elementosExtras?: Record<string, ExtraElementConfig>;
  animacoes: AnimationClip[];
}

export interface WorldBoneTransform {
  id: JointId;
  parentId: JointId | null;
  anchorX: number;
  anchorY: number;
  tipX: number;
  tipY: number;
  /** Ângulo absoluto no palco (graus, 0 = direita, +90 = baixo) */
  worldAngleDeg: number;
  worldAngleRad: number;
  /** Ângulo relativo ao osso pai somando restAngle (graus) */
  localAngleDeg: number;
  /** Ângulo da pose atual (graus relativos ao repouso) */
  poseAngleDeg: number;
  length: number;
}

export interface SaveResult {
  ok: boolean;
  nearLimit: boolean;
  usedBytes: number;
  error?: string;
}

export interface PartDrawBox {
  partId: string;
  boneId: JointId;
  /** Centro geométrico do sprite no espaço local do osso (antes de girar pelo osso) */
  width: number;
  height: number;
  /** Posição do pivô em pixels dentro do sprite (0..width, 0..height) */
  pivotPxX: number;
  pivotPxY: number;
  /** Transformação completa do pivô no mundo */
  worldPivotX: number;
  worldPivotY: number;
  worldAngleRad: number;
  worldAngleDeg: number;
}

export interface AnimationPreset {
  id: string;
  nome: string;
  descricao: string;
  categoria: 'base' | 'movimento' | 'combate';
  customizado: boolean;
  fps: number;
  loop: boolean;
  quadros: PoseFrame[];
}

