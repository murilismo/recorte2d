import { ALL_JOINT_IDS, APP_CONFIG } from './constants';
import { computeForwardKinematics, round2 } from './kinematics';
import { AnimationPreset, JointId, PoseFrame } from './types';

type AnglePatch = Partial<Record<JointId, number>>;

/**
 * Monta um quadro completo a partir de ângulos parciais (graus relativos ao osso pai).
 * Quando keepFeetFlat = true, ajusta automaticamente os tornozelos para manter os pés
 * paralelos ao chão e calcula hipY para o pé mais baixo encostar exatamente em y = 0.
 */
function buildFrame(
  id: string,
  angles: AnglePatch,
  options?: {
    hipX?: number;
    hipY?: number;
    keepFeetFlat?: boolean;
    groundFoot?: boolean;
    airOffsetY?: number;
  }
): PoseFrame {
  const angulos = {} as Record<JointId, number>;
  for (const j of ALL_JOINT_IDS) {
    angulos[j] = angles[j] ?? 0;
  }

  if (options?.keepFeetFlat) {
    if (angles.pe_frente === undefined) {
      angulos.pe_frente = round2(-(angulos.quadril_frente + angulos.joelho_frente));
    }
    if (angles.pe_tras === undefined) {
      angulos.pe_tras = round2(-(angulos.quadril_tras + angulos.joelho_tras));
    }
  }

  let hipY = options?.hipY ?? APP_CONFIG.DEFAULT_HIP_Y;

  if (options?.groundFoot !== false && options?.hipY === undefined) {
    const tempPose: PoseFrame = { id, hipX: 0, hipY: 0, angulos };
    const fk = computeForwardKinematics(tempPose, 1);
    // Usa o tornozelo/ponta do pé mais baixo + metade da espessura do pé (7px)
    const lowestY = Math.max(
      fk.pe_frente.anchorY,
      fk.pe_frente.tipY,
      fk.pe_tras.anchorY,
      fk.pe_tras.tipY
    );
    hipY = round2(-(lowestY + 7));
  }

  if (options?.airOffsetY) {
    hipY = round2(hipY + options.airOffsetY);
  }

  return {
    id,
    hipX: options?.hipX ?? 0,
    hipY,
    angulos,
  };
}

/**
 * Os 10 presets padrão do esqueleto (4 a 8 quadros cada).
 * Como usam os mesmos IDs de junta em graus relativos ao osso pai,
 * qualquer personagem montado na Oficina se encaixa automaticamente.
 */
export const DEFAULT_PRESETS: readonly AnimationPreset[] = [
  // 1. IDLE (respirando) — 6 quadros, loop, 6 FPS
  {
    id: 'preset_idle',
    nome: 'idle (respirando)',
    descricao: 'Respiração leve e postura alerta pronta para combate.',
    categoria: 'base',
    customizado: false,
    fps: 6,
    loop: true,
    quadros: [
      buildFrame(
        'idle_1',
        {
          torso: 4,
          cabeca: -3,
          ombro_frente: -12,
          cotovelo_frente: -30,
          arma: -8,
          ombro_tras: -6,
          cotovelo_tras: -22,
          quadril_frente: -10,
          joelho_frente: 14,
          quadril_tras: 8,
          joelho_tras: 12,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'idle_2',
        {
          torso: 2,
          cabeca: -1,
          ombro_frente: -15,
          cotovelo_frente: -34,
          arma: -10,
          ombro_tras: -9,
          cotovelo_tras: -26,
          quadril_frente: -8,
          joelho_frente: 11,
          quadril_tras: 9,
          joelho_tras: 9,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'idle_3',
        {
          torso: 0,
          cabeca: 1,
          ombro_frente: -18,
          cotovelo_frente: -38,
          arma: -12,
          ombro_tras: -12,
          cotovelo_tras: -30,
          quadril_frente: -6,
          joelho_frente: 8,
          quadril_tras: 10,
          joelho_tras: 6,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'idle_4',
        {
          torso: 1,
          cabeca: 0,
          ombro_frente: -17,
          cotovelo_frente: -36,
          arma: -11,
          ombro_tras: -11,
          cotovelo_tras: -28,
          quadril_frente: -7,
          joelho_frente: 10,
          quadril_tras: 10,
          joelho_tras: 8,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'idle_5',
        {
          torso: 3,
          cabeca: -2,
          ombro_frente: -14,
          cotovelo_frente: -32,
          arma: -9,
          ombro_tras: -8,
          cotovelo_tras: -24,
          quadril_frente: -9,
          joelho_frente: 13,
          quadril_tras: 9,
          joelho_tras: 11,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'idle_6',
        {
          torso: 5,
          cabeca: -4,
          ombro_frente: -11,
          cotovelo_frente: -28,
          arma: -7,
          ombro_tras: -5,
          cotovelo_tras: -20,
          quadril_frente: -11,
          joelho_frente: 16,
          quadril_tras: 7,
          joelho_tras: 14,
        },
        { keepFeetFlat: true }
      ),
    ],
  },

  // 2. ANDAR — 8 quadros, loop, 8 FPS
  {
    id: 'preset_andar',
    nome: 'andar',
    descricao: 'Ciclo lateral clássico com contato, passagem e balanço de braços.',
    categoria: 'movimento',
    customizado: false,
    fps: 8,
    loop: true,
    quadros: [
      // Contato direito à frente
      buildFrame(
        'andar_1',
        {
          torso: 6,
          cabeca: -5,
          ombro_frente: 24,
          cotovelo_frente: -16,
          arma: 6,
          ombro_tras: -32,
          cotovelo_tras: -28,
          quadril_frente: -30,
          joelho_frente: 6,
          pe_frente: 12,
          quadril_tras: 24,
          joelho_tras: 22,
          pe_tras: -18,
        }
      ),
      // Descida / absorção
      buildFrame(
        'andar_2',
        {
          torso: 8,
          cabeca: -6,
          ombro_frente: 14,
          cotovelo_frente: -20,
          arma: 2,
          ombro_tras: -20,
          cotovelo_tras: -30,
          quadril_frente: -16,
          joelho_frente: 22,
          quadril_tras: 26,
          joelho_tras: 36,
        },
        { keepFeetFlat: true }
      ),
      // Passagem
      buildFrame(
        'andar_3',
        {
          torso: 5,
          cabeca: -4,
          ombro_frente: 0,
          cotovelo_frente: -22,
          arma: -4,
          ombro_tras: -4,
          cotovelo_tras: -26,
          quadril_frente: -2,
          joelho_frente: 10,
          quadril_tras: 6,
          joelho_tras: 52,
          pe_tras: -18,
        },
        { keepFeetFlat: true }
      ),
      // Elevação / impulso
      buildFrame(
        'andar_4',
        {
          torso: 7,
          cabeca: -5,
          ombro_frente: -20,
          cotovelo_frente: -26,
          arma: -10,
          ombro_tras: 14,
          cotovelo_tras: -18,
          quadril_frente: 14,
          joelho_frente: 6,
          quadril_tras: -24,
          joelho_tras: 30,
        },
        { keepFeetFlat: true }
      ),
      // Contato esquerdo à frente
      buildFrame(
        'andar_5',
        {
          torso: 6,
          cabeca: -5,
          ombro_frente: -30,
          cotovelo_frente: -28,
          arma: -12,
          ombro_tras: 24,
          cotovelo_tras: -16,
          quadril_frente: 24,
          joelho_frente: 22,
          pe_frente: -18,
          quadril_tras: -30,
          joelho_tras: 6,
          pe_tras: 12,
        }
      ),
      // Descida / absorção esquerda
      buildFrame(
        'andar_6',
        {
          torso: 8,
          cabeca: -6,
          ombro_frente: -18,
          cotovelo_frente: -30,
          arma: -8,
          ombro_tras: 14,
          cotovelo_tras: -20,
          quadril_frente: 26,
          joelho_frente: 36,
          quadril_tras: -16,
          joelho_tras: 22,
        },
        { keepFeetFlat: true }
      ),
      // Passagem esquerda
      buildFrame(
        'andar_7',
        {
          torso: 5,
          cabeca: -4,
          ombro_frente: -2,
          cotovelo_frente: -24,
          arma: -4,
          ombro_tras: 0,
          cotovelo_tras: -22,
          quadril_frente: 6,
          joelho_frente: 52,
          pe_frente: -18,
          quadril_tras: -2,
          joelho_tras: 10,
        },
        { keepFeetFlat: true }
      ),
      // Elevação esquerda
      buildFrame(
        'andar_8',
        {
          torso: 7,
          cabeca: -5,
          ombro_frente: 14,
          cotovelo_frente: -18,
          arma: 2,
          ombro_tras: -20,
          cotovelo_tras: -26,
          quadril_frente: -24,
          joelho_frente: 30,
          quadril_tras: 14,
          joelho_tras: 6,
        },
        { keepFeetFlat: true }
      ),
    ],
  },

  // 3. CORRER — 8 quadros, loop, 12 FPS
  {
    id: 'preset_correr',
    nome: 'correr',
    descricao: 'Corrida dinâmica inclinada à frente com fase aérea leve.',
    categoria: 'movimento',
    customizado: false,
    fps: 12,
    loop: true,
    quadros: [
      buildFrame(
        'correr_1',
        {
          torso: 20,
          cabeca: -16,
          ombro_frente: 38,
          cotovelo_frente: -68,
          arma: 10,
          ombro_tras: -50,
          cotovelo_tras: -76,
          quadril_frente: -46,
          joelho_frente: 22,
          quadril_tras: 40,
          joelho_tras: 68,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'correr_2',
        {
          torso: 22,
          cabeca: -18,
          ombro_frente: 16,
          cotovelo_frente: -78,
          arma: 4,
          ombro_tras: -26,
          cotovelo_tras: -78,
          quadril_frente: -18,
          joelho_frente: 36,
          quadril_tras: 22,
          joelho_tras: 86,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'correr_3',
        {
          torso: 24,
          cabeca: -20,
          ombro_frente: -20,
          cotovelo_frente: -76,
          arma: -4,
          ombro_tras: 12,
          cotovelo_tras: -66,
          quadril_frente: 22,
          joelho_frente: 18,
          quadril_tras: -34,
          joelho_tras: 88,
        },
        { keepFeetFlat: true }
      ),
      // Fase aérea 1
      buildFrame(
        'correr_4',
        {
          torso: 22,
          cabeca: -18,
          ombro_frente: -46,
          cotovelo_frente: -76,
          arma: -10,
          ombro_tras: 36,
          cotovelo_tras: -62,
          quadril_frente: 44,
          joelho_frente: 52,
          pe_frente: 16,
          quadril_tras: -54,
          joelho_tras: 52,
          pe_tras: 10,
        },
        { airOffsetY: -18 }
      ),
      buildFrame(
        'correr_5',
        {
          torso: 20,
          cabeca: -16,
          ombro_frente: -50,
          cotovelo_frente: -76,
          arma: -12,
          ombro_tras: 38,
          cotovelo_tras: -68,
          quadril_frente: 40,
          joelho_frente: 68,
          quadril_tras: -46,
          joelho_tras: 22,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'correr_6',
        {
          torso: 22,
          cabeca: -18,
          ombro_frente: -26,
          cotovelo_frente: -78,
          arma: -6,
          ombro_tras: 16,
          cotovelo_tras: -78,
          quadril_frente: 22,
          joelho_frente: 86,
          quadril_tras: -18,
          joelho_tras: 36,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'correr_7',
        {
          torso: 24,
          cabeca: -20,
          ombro_frente: 12,
          cotovelo_frente: -66,
          arma: 4,
          ombro_tras: -20,
          cotovelo_tras: -76,
          quadril_frente: -34,
          joelho_frente: 88,
          quadril_tras: 22,
          joelho_tras: 18,
        },
        { keepFeetFlat: true }
      ),
      // Fase aérea 2
      buildFrame(
        'correr_8',
        {
          torso: 22,
          cabeca: -18,
          ombro_frente: 36,
          cotovelo_frente: -62,
          arma: 10,
          ombro_tras: -46,
          cotovelo_tras: -76,
          quadril_frente: -54,
          joelho_frente: 52,
          pe_frente: 10,
          quadril_tras: 44,
          joelho_tras: 52,
          pe_tras: 16,
        },
        { airOffsetY: -18 }
      ),
    ],
  },

  // 4. PULAR — 6 quadros, sem loop, 8 FPS
  {
    id: 'preset_pular',
    nome: 'pular',
    descricao: 'Agachamento de impulso, salto no ar e aterrissagem.',
    categoria: 'movimento',
    customizado: false,
    fps: 8,
    loop: false,
    quadros: [
      // Antecipação (agacha)
      buildFrame(
        'pular_1',
        {
          torso: 22,
          cabeca: -16,
          ombro_frente: 26,
          cotovelo_frente: -28,
          arma: 8,
          ombro_tras: 22,
          cotovelo_tras: -24,
          quadril_frente: -50,
          joelho_frente: 78,
          quadril_tras: -42,
          joelho_tras: 72,
        },
        { keepFeetFlat: true }
      ),
      // Impulsão (estende)
      buildFrame(
        'pular_2',
        {
          torso: -4,
          cabeca: -4,
          ombro_frente: -92,
          cotovelo_frente: -20,
          arma: -24,
          ombro_tras: -80,
          cotovelo_tras: -18,
          quadril_frente: -12,
          joelho_frente: 4,
          pe_frente: 26,
          quadril_tras: 10,
          joelho_tras: 8,
          pe_tras: 24,
        },
        { airOffsetY: -24 }
      ),
      // Subindo
      buildFrame(
        'pular_3',
        {
          torso: 8,
          cabeca: -10,
          ombro_frente: -70,
          cotovelo_frente: -44,
          arma: -18,
          ombro_tras: -55,
          cotovelo_tras: -40,
          quadril_frente: -44,
          joelho_frente: 68,
          pe_frente: 12,
          quadril_tras: 12,
          joelho_tras: 46,
          pe_tras: 18,
        },
        { airOffsetY: -78 }
      ),
      // Ápice
      buildFrame(
        'pular_4',
        {
          torso: 12,
          cabeca: -8,
          ombro_frente: -42,
          cotovelo_frente: -54,
          arma: -12,
          ombro_tras: -34,
          cotovelo_tras: -46,
          quadril_frente: -52,
          joelho_frente: 82,
          pe_frente: 8,
          quadril_tras: -18,
          joelho_tras: 72,
          pe_tras: 10,
        },
        { airOffsetY: -94 }
      ),
      // Descendo (prepara pouso)
      buildFrame(
        'pular_5',
        {
          torso: 14,
          cabeca: -6,
          ombro_frente: -28,
          cotovelo_frente: -30,
          arma: -6,
          ombro_tras: 18,
          cotovelo_tras: -24,
          quadril_frente: -28,
          joelho_frente: 36,
          pe_frente: -8,
          quadril_tras: -10,
          joelho_tras: 44,
          pe_tras: -4,
        },
        { airOffsetY: -46 }
      ),
      // Aterrissagem absorvendo
      buildFrame(
        'pular_6',
        {
          torso: 24,
          cabeca: -14,
          ombro_frente: 18,
          cotovelo_frente: -42,
          arma: 4,
          ombro_tras: -14,
          cotovelo_tras: -38,
          quadril_frente: -54,
          joelho_frente: 84,
          quadril_tras: -44,
          joelho_tras: 76,
        },
        { keepFeetFlat: true }
      ),
    ],
  },

  // 5. AGACHAR — 4 quadros, sem loop, 8 FPS
  {
    id: 'preset_agachar',
    nome: 'agachar',
    descricao: 'Desce em postura baixa mantendo o olhar à frente.',
    categoria: 'base',
    customizado: false,
    fps: 8,
    loop: false,
    quadros: [
      buildFrame(
        'agachar_1',
        {
          torso: 4,
          cabeca: -3,
          ombro_frente: -12,
          cotovelo_frente: -28,
          arma: -8,
          ombro_tras: -8,
          cotovelo_tras: -24,
          quadril_frente: -10,
          joelho_frente: 14,
          quadril_tras: 8,
          joelho_tras: 12,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'agachar_2',
        {
          torso: 16,
          cabeca: -12,
          ombro_frente: -24,
          cotovelo_frente: -40,
          arma: -10,
          ombro_tras: -18,
          cotovelo_tras: -36,
          quadril_frente: -34,
          joelho_frente: 54,
          quadril_tras: -18,
          joelho_tras: 46,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'agachar_3',
        {
          torso: 26,
          cabeca: -22,
          ombro_frente: -34,
          cotovelo_frente: -54,
          arma: -14,
          ombro_tras: -24,
          cotovelo_tras: -46,
          quadril_frente: -56,
          joelho_frente: 90,
          quadril_tras: -38,
          joelho_tras: 82,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'agachar_4',
        {
          torso: 24,
          cabeca: -20,
          ombro_frente: -30,
          cotovelo_frente: -50,
          arma: -12,
          ombro_tras: -20,
          cotovelo_tras: -42,
          quadril_frente: -54,
          joelho_frente: 86,
          quadril_tras: -36,
          joelho_tras: 78,
        },
        { keepFeetFlat: true }
      ),
    ],
  },

  // 6. DEFENDER — 4 quadros, sem loop, 8 FPS
  {
    id: 'preset_defender',
    nome: 'defender',
    descricao: 'Erga o braço da frente e a arma em postura firme de bloqueio.',
    categoria: 'combate',
    customizado: false,
    fps: 8,
    loop: false,
    quadros: [
      buildFrame(
        'def_1',
        {
          torso: 4,
          cabeca: -3,
          ombro_frente: -14,
          cotovelo_frente: -32,
          arma: -10,
          ombro_tras: -8,
          cotovelo_tras: -24,
          quadril_frente: -10,
          joelho_frente: 14,
          quadril_tras: 8,
          joelho_tras: 12,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'def_2',
        {
          torso: -4,
          cabeca: 4,
          ombro_frente: -46,
          cotovelo_frente: -68,
          arma: -32,
          ombro_tras: -26,
          cotovelo_tras: -54,
          quadril_frente: -20,
          joelho_frente: 30,
          quadril_tras: 16,
          joelho_tras: 18,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'def_3',
        {
          torso: -8,
          cabeca: 10,
          ombro_frente: -66,
          cotovelo_frente: -82,
          mao_frente: 10,
          arma: -58,
          ombro_tras: -40,
          cotovelo_tras: -72,
          quadril_frente: -26,
          joelho_frente: 40,
          quadril_tras: 22,
          joelho_tras: 24,
        },
        { keepFeetFlat: true }
      ),
      buildFrame(
        'def_4',
        {
          torso: -6,
          cabeca: 8,
          ombro_frente: -62,
          cotovelo_frente: -78,
          mao_frente: 8,
          arma: -52,
          ombro_tras: -36,
          cotovelo_tras: -66,
          quadril_frente: -24,
          joelho_frente: 36,
          quadril_tras: 20,
          joelho_tras: 20,
        },
        { keepFeetFlat: true }
      ),
    ],
  },

  // 7. GOLPE LEVE — 5 quadros, sem loop, 12 FPS
  {
    id: 'preset_golpe_leve',
    nome: 'golpe leve',
    descricao: 'Ataque rápido frontal com antecipação curta e retorno.',
    categoria: 'combate',
    customizado: false,
    fps: 12,
    loop: false,
    quadros: [
      // Guarda
      buildFrame(
        'gl_1',
        {
          torso: 6,
          cabeca: -4,
          ombro_frente: -24,
          cotovelo_frente: -44,
          arma: -18,
          ombro_tras: -16,
          cotovelo_tras: -40,
          quadril_frente: -18,
          joelho_frente: 26,
          quadril_tras: 18,
          joelho_tras: 18,
        },
        { keepFeetFlat: true }
      ),
      // Antecipação curta
      buildFrame(
        'gl_2',
        {
          torso: -6,
          cabeca: 5,
          ombro_frente: 14,
          cotovelo_frente: -66,
          arma: -42,
          ombro_tras: -22,
          cotovelo_tras: -46,
          quadril_frente: -14,
          joelho_frente: 24,
          quadril_tras: 22,
          joelho_tras: 20,
        },
        { keepFeetFlat: true }
      ),
      // Estocada / corte rápido
      buildFrame(
        'gl_3',
        {
          torso: 16,
          cabeca: -10,
          ombro_frente: -82,
          cotovelo_frente: 14,
          arma: 42,
          ombro_tras: 16,
          cotovelo_tras: -28,
          quadril_frente: -32,
          joelho_frente: 36,
          quadril_tras: 28,
          joelho_tras: 12,
        },
        { keepFeetFlat: true, hipX: 14 }
      ),
      // Follow-through
      buildFrame(
        'gl_4',
        {
          torso: 20,
          cabeca: -14,
          ombro_frente: -66,
          cotovelo_frente: -6,
          arma: 56,
          ombro_tras: 24,
          cotovelo_tras: -22,
          quadril_frente: -34,
          joelho_frente: 40,
          quadril_tras: 30,
          joelho_tras: 14,
        },
        { keepFeetFlat: true, hipX: 16 }
      ),
      // Retorno
      buildFrame(
        'gl_5',
        {
          torso: 8,
          cabeca: -5,
          ombro_frente: -28,
          cotovelo_frente: -40,
          arma: -10,
          ombro_tras: -10,
          cotovelo_tras: -34,
          quadril_frente: -18,
          joelho_frente: 26,
          quadril_tras: 18,
          joelho_tras: 18,
        },
        { keepFeetFlat: true, hipX: 4 }
      ),
    ],
  },

  // 8. GOLPE MÉDIO — 7 quadros, sem loop, 12 FPS
  {
    id: 'preset_golpe_medio',
    nome: 'golpe médio',
    descricao: 'Recuo amplo, arco descendente pesado e recuperação firme.',
    categoria: 'combate',
    customizado: false,
    fps: 12,
    loop: false,
    quadros: [
      buildFrame(
        'gm_1',
        {
          torso: 6,
          cabeca: -4,
          ombro_frente: -22,
          cotovelo_frente: -42,
          arma: -16,
          ombro_tras: -14,
          cotovelo_tras: -36,
          quadril_frente: -18,
          joelho_frente: 26,
          quadril_tras: 16,
          joelho_tras: 18,
        },
        { keepFeetFlat: true }
      ),
      // Recuo forte erguendo arma
      buildFrame(
        'gm_2',
        {
          torso: -14,
          cabeca: 10,
          ombro_frente: -120,
          cotovelo_frente: -48,
          arma: -56,
          ombro_tras: -48,
          cotovelo_tras: -42,
          quadril_frente: -14,
          joelho_frente: 20,
          quadril_tras: 26,
          joelho_tras: 32,
        },
        { keepFeetFlat: true, hipX: -10 }
      ),
      // Pico da antecipação
      buildFrame(
        'gm_3',
        {
          torso: -20,
          cabeca: 14,
          ombro_frente: -142,
          cotovelo_frente: -62,
          arma: -66,
          ombro_tras: -60,
          cotovelo_tras: -48,
          quadril_frente: -10,
          joelho_frente: 14,
          quadril_tras: 30,
          joelho_tras: 38,
        },
        { keepFeetFlat: true, hipX: -14 }
      ),
      // Impulso / arco
      buildFrame(
        'gm_4',
        {
          torso: 10,
          cabeca: -6,
          ombro_frente: -102,
          cotovelo_frente: -4,
          arma: -22,
          ombro_tras: 8,
          cotovelo_tras: -34,
          quadril_frente: -32,
          joelho_frente: 36,
          quadril_tras: 32,
          joelho_tras: 18,
        },
        { keepFeetFlat: true, hipX: 10 }
      ),
      // Impacto
      buildFrame(
        'gm_5',
        {
          torso: 28,
          cabeca: -18,
          ombro_frente: -54,
          cotovelo_frente: 16,
          arma: 62,
          ombro_tras: 36,
          cotovelo_tras: -26,
          quadril_frente: -44,
          joelho_frente: 52,
          quadril_tras: 38,
          joelho_tras: 14,
        },
        { keepFeetFlat: true, hipX: 26 }
      ),
      // Desaceleração
      buildFrame(
        'gm_6',
        {
          torso: 24,
          cabeca: -16,
          ombro_frente: -32,
          cotovelo_frente: 6,
          arma: 78,
          ombro_tras: 26,
          cotovelo_tras: -24,
          quadril_frente: -38,
          joelho_frente: 46,
          quadril_tras: 32,
          joelho_tras: 18,
        },
        { keepFeetFlat: true, hipX: 22 }
      ),
      // Retorno à guarda
      buildFrame(
        'gm_7',
        {
          torso: 8,
          cabeca: -5,
          ombro_frente: -22,
          cotovelo_frente: -38,
          arma: -8,
          ombro_tras: -12,
          cotovelo_tras: -34,
          quadril_frente: -18,
          joelho_frente: 26,
          quadril_tras: 18,
          joelho_tras: 18,
        },
        { keepFeetFlat: true, hipX: 6 }
      ),
    ],
  },

  // 9. APANHAR — 4 quadros, sem loop, 12 FPS
  {
    id: 'preset_apanhar',
    nome: 'apanhar',
    descricao: 'Reação rápida a impacto jogando tronco e cabeça para trás.',
    categoria: 'combate',
    customizado: false,
    fps: 12,
    loop: false,
    quadros: [
      buildFrame(
        'ap_1',
        {
          torso: 4,
          cabeca: -3,
          ombro_frente: -14,
          cotovelo_frente: -32,
          arma: -8,
          ombro_tras: -10,
          cotovelo_tras: -28,
          quadril_frente: -12,
          joelho_frente: 16,
          quadril_tras: 10,
          joelho_tras: 14,
        },
        { keepFeetFlat: true }
      ),
      // Impacto forte
      buildFrame(
        'ap_2',
        {
          torso: -28,
          cabeca: -24,
          ombro_frente: -38,
          cotovelo_frente: 12,
          arma: 28,
          ombro_tras: 36,
          cotovelo_tras: -10,
          quadril_frente: -8,
          joelho_frente: 16,
          quadril_tras: 24,
          joelho_tras: 38,
        },
        { keepFeetFlat: true, hipX: -14 }
      ),
      // Desequilíbrio
      buildFrame(
        'ap_3',
        {
          torso: -18,
          cabeca: -12,
          ombro_frente: -22,
          cotovelo_frente: -16,
          arma: 22,
          ombro_tras: 24,
          cotovelo_tras: -20,
          quadril_frente: -16,
          joelho_frente: 26,
          quadril_tras: 26,
          joelho_tras: 40,
        },
        { keepFeetFlat: true, hipX: -18 }
      ),
      // Recuperação
      buildFrame(
        'ap_4',
        {
          torso: 6,
          cabeca: -2,
          ombro_frente: -14,
          cotovelo_frente: -30,
          arma: -4,
          ombro_tras: -8,
          cotovelo_tras: -26,
          quadril_frente: -16,
          joelho_frente: 22,
          quadril_tras: 16,
          joelho_tras: 20,
        },
        { keepFeetFlat: true, hipX: -6 }
      ),
    ],
  },

  // 10. QUEDA — 6 quadros, sem loop, 8 FPS
  {
    id: 'preset_queda',
    nome: 'queda',
    descricao: 'Desequilíbrio para trás, batida no chão e posição caída.',
    categoria: 'combate',
    customizado: false,
    fps: 8,
    loop: false,
    quadros: [
      buildFrame(
        'qu_1',
        {
          torso: -22,
          cabeca: -18,
          ombro_frente: -46,
          cotovelo_frente: 10,
          arma: 18,
          ombro_tras: 32,
          cotovelo_tras: -16,
          quadril_frente: -18,
          joelho_frente: 22,
          quadril_tras: 20,
          joelho_tras: 30,
        },
        { keepFeetFlat: true, hipX: -8 }
      ),
      // Tombando
      buildFrame(
        'qu_2',
        {
          torso: -46,
          cabeca: -12,
          ombro_frente: -10,
          cotovelo_frente: 14,
          arma: 38,
          ombro_tras: 46,
          cotovelo_tras: 8,
          quadril_frente: -46,
          joelho_frente: 34,
          pe_frente: 18,
          quadril_tras: -16,
          joelho_tras: 48,
          pe_tras: 12,
        },
        { hipX: -20, hipY: -92, groundFoot: false }
      ),
      // Quase no chão
      buildFrame(
        'qu_3',
        {
          torso: -72,
          cabeca: 12,
          ombro_frente: 42,
          cotovelo_frente: 16,
          arma: 60,
          ombro_tras: 62,
          cotovelo_tras: 18,
          quadril_frente: -44,
          joelho_frente: 42,
          pe_frente: 10,
          quadril_tras: -22,
          joelho_tras: 26,
          pe_tras: 14,
        },
        { hipX: -28, hipY: -46, groundFoot: false }
      ),
      // Batida no chão
      buildFrame(
        'qu_4',
        {
          torso: -90,
          cabeca: 26,
          ombro_frente: 66,
          cotovelo_frente: 8,
          arma: 68,
          ombro_tras: 76,
          cotovelo_tras: 12,
          quadril_frente: -28,
          joelho_frente: 30,
          pe_frente: 16,
          quadril_tras: -14,
          joelho_tras: 16,
          pe_tras: 18,
        },
        { hipX: -30, hipY: -18, groundFoot: false }
      ),
      // Leve quique das pernas
      buildFrame(
        'qu_5',
        {
          torso: -84,
          cabeca: 10,
          ombro_frente: 58,
          cotovelo_frente: -12,
          arma: 56,
          ombro_tras: 70,
          cotovelo_tras: 4,
          quadril_frente: -18,
          joelho_frente: 24,
          pe_frente: 18,
          quadril_tras: -8,
          joelho_tras: 12,
          pe_tras: 20,
        },
        { hipX: -32, hipY: -22, groundFoot: false }
      ),
      // Repouso no chão
      buildFrame(
        'qu_6',
        {
          torso: -92,
          cabeca: 4,
          ombro_frente: 74,
          cotovelo_frente: 14,
          arma: 64,
          ombro_tras: 84,
          cotovelo_tras: 18,
          quadril_frente: -6,
          joelho_frente: 8,
          pe_frente: 28,
          quadril_tras: 0,
          joelho_tras: 4,
          pe_tras: 26,
        },
        { hipX: -32, hipY: -16, groundFoot: false }
      ),
    ],
  },
];
