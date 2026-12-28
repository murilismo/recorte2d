import React, { useRef } from 'react';
import {
  Copy,
  Crosshair,
  FlipHorizontal2,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  APP_CONFIG,
  BONE_MAP,
  EXTRA_ELEMENT_DEFAULTS,
  IK_CHAINS,
  PART_MAP,
  SKELETON_BONES,
  isFixedPartId,
} from '../../core/constants';
import { createDefaultPartConfig } from '../../core/storage';
import {
  ExtraElementConfig,
  IKChainId,
  JointId,
  KinematicsMode,
  OficinaTool,
  PartConfig,
  PoseFrame,
} from '../../core/types';
import { LayerPatch } from './OficinaCanvas';

interface PartInspectorProps {
  tool: OficinaTool;
  partConfig: PartConfig | ExtraElementConfig;
  selectedPartId: string;
  pose: PoseFrame;
  selectedJointId: JointId | null;
  kinematicsMode: KinematicsMode;
  ikBendFlips: Partial<Record<IKChainId, 1 | -1>>;
  onUpdatePart: (layerId: string, patch: LayerPatch) => void;
  onUploadImage: (layerId: string, file: File) => void;
  onDuplicateExtra?: (extraId: string) => void;
  onDeleteExtra?: (extraId: string) => void;
  onSelectTool: (tool: OficinaTool) => void;
  onChangeKinematics: (mode: KinematicsMode) => void;
  onFlipIKBend: (chainId: IKChainId) => void;
  onResetPose: () => void;
  onUpdateJointAngle: (jointId: JointId, deg: number) => void;
}

interface NumberSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  cyan?: boolean;
  onChange: (val: number) => void;
}

const NumberSlider: React.FC<NumberSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  cyan = false,
  onChange,
}) => {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#9AA3B8]">{label}</span>
        <span className="font-[var(--font-mono)] text-[#E6E9F2] tabular-nums">
          {Number.isFinite(value) ? value.toFixed(step < 1 ? 2 : 0) : '0'}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className={`studio-slider w-full ${cyan ? 'slider-cyan' : ''}`}
      />
    </div>
  );
};

export const PartInspector: React.FC<PartInspectorProps> = ({
  tool,
  partConfig,
  selectedPartId,
  pose,
  selectedJointId,
  kinematicsMode,
  ikBendFlips,
  onUpdatePart,
  onUploadImage,
  onDuplicateExtra,
  onDeleteExtra,
  onSelectTool,
  onChangeKinematics,
  onFlipIKBend,
  onResetPose,
  onUpdateJointAngle,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isFixed = isFixedPartId(selectedPartId);
  const extraConfig = isFixed ? null : (partConfig as ExtraElementConfig);
  const fixedDef = isFixed ? PART_MAP[selectedPartId] : null;
  const boneId: JointId = fixedDef
    ? fixedDef.boneId
    : extraConfig?.osso ?? EXTRA_ELEMENT_DEFAULTS.DEFAULT_BONE;
  const boneDef = BONE_MAP[boneId];
  const displayLabel = fixedDef
    ? fixedDef.label
    : extraConfig?.nome ?? EXTRA_ELEMENT_DEFAULTS.DEFAULT_NAME;
  const fallbackColor = fixedDef
    ? fixedDef.fallbackColor
    : EXTRA_ELEMENT_DEFAULTS.FALLBACK_COLOR;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadImage(selectedPartId, file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  if (tool === 'testar') {
    const ikChains = Object.values(IK_CHAINS);

    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-[#2A3042] px-4 py-3">
          <h2 className="font-[var(--font-display)] text-sm font-semibold text-[#E6E9F2]">
            Teste de Articulação
          </h2>
          <p className="text-[11px] text-[#9AA3B8]">
            Ângulos em graus relativos ao osso pai
          </p>
        </div>

        <div className="studio-scroll flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {/* Alternância FK / IK */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-[#E6E9F2]">
              Modo de arraste
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0E1016] p-1">
              <button
                type="button"
                onClick={() => onChangeKinematics('fk')}
                className={`min-h-[38px] rounded-md text-xs font-medium transition-colors ${
                  kinematicsMode === 'fk'
                    ? 'bg-[#FF2EC4] text-[#0E1016]'
                    : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                }`}
              >
                Direta (FK)
              </button>
              <button
                type="button"
                onClick={() => onChangeKinematics('ik')}
                className={`min-h-[38px] rounded-md text-xs font-medium transition-colors ${
                  kinematicsMode === 'ik'
                    ? 'bg-[#7FD4FF] text-[#0E1016]'
                    : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                }`}
              >
                Inversa (IK)
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-[#9AA3B8]">
              {kinematicsMode === 'fk'
                ? 'Arrastar uma junta gira o osso e leva os filhos juntos.'
                : 'Arraste os pulsos ou tornozelos (bolinhas azul-claras) para dobrar braços e pernas automaticamente.'}
            </p>
          </div>

          {/* Inverter dobra das cadeias IK */}
          {kinematicsMode === 'ik' && (
            <div className="space-y-2 border-t border-[#2A3042] pt-4">
              <div className="text-xs font-medium text-[#E6E9F2]">
                Direção da dobra (IK)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ikChains.map((chain) => {
                  const currentSign = ikBendFlips[chain.id] ?? chain.defaultBendSign;
                  const inverted = currentSign !== chain.defaultBendSign;
                  return (
                    <button
                      key={chain.id}
                      type="button"
                      onClick={() => onFlipIKBend(chain.id)}
                      className={`flex min-h-[38px] items-center justify-between gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                        inverted
                          ? 'border-[#7FD4FF]/70 bg-[#7FD4FF]/10 text-[#7FD4FF]'
                          : 'border-[#2A3042] bg-[#1E2230] text-[#E6E9F2] hover:border-[#7FD4FF]/40'
                      }`}
                    >
                      <span className="truncate">{chain.label}</span>
                      <FlipHorizontal2 className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quadril (posição global) */}
          <div className="space-y-2 border-t border-[#2A3042] pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#E6E9F2]">Posição do quadril</span>
              <span className="font-[var(--font-mono)] text-[#7FD4FF] tabular-nums">
                {pose.hipX.toFixed(0)}, {pose.hipY.toFixed(0)}
              </span>
            </div>
            <button
              type="button"
              onClick={onResetPose}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#2A3042] bg-[#1E2230] px-3 text-xs font-medium text-[#E6E9F2] transition-colors hover:border-[#FF2EC4]/60 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Voltar à pose neutra
            </button>
          </div>

          {/* Lista compacta de ângulos atuais (leitura em graus relativos ao pai) */}
          <div className="space-y-2 border-t border-[#2A3042] pt-4">
            <div className="text-xs font-medium text-[#E6E9F2]">
              Ângulos atuais
            </div>
            <div className="space-y-1">
              {SKELETON_BONES.filter((b) => b.id !== 'quadril').map((bone) => {
                const angle = pose.angulos[bone.id] ?? 0;
                const isSelected = selectedJointId === bone.id;
                return (
                  <div
                    key={bone.id}
                    className={`rounded-md px-2 py-1.5 ${
                      isSelected ? 'bg-[#1E2230]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span
                        className={
                          isSelected ? 'font-medium text-[#FF2EC4]' : 'text-[#9AA3B8]'
                        }
                      >
                        {bone.label}
                      </span>
                      <span className="font-[var(--font-mono)] text-[#E6E9F2] tabular-nums">
                        {angle.toFixed(1)}°
                      </span>
                    </div>
                    {isSelected && (
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={angle}
                        onChange={(e) =>
                          onUpdateJointAngle(bone.id, parseFloat(e.target.value))
                        }
                        className="studio-slider mt-1.5 w-full"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/svg+xml"
        className="hidden"
        onChange={handleFile}
      />

      <div className="border-b border-[#2A3042] px-4 py-3">
        <h2 className="truncate font-[var(--font-display)] text-sm font-semibold text-[#E6E9F2]">
          {displayLabel}
        </h2>
        <p className="text-[11px] text-[#9AA3B8]">
          {isFixed ? `Osso: ${boneDef.label}` : `Elemento extra · ${boneDef.label}`}
        </p>
      </div>

      <div className="studio-scroll flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* Controles exclusivos de elemento extra livre */}
        {extraConfig && (
          <div className="space-y-3 border-b border-[#2A3042] pb-4">
            <div className="space-y-1.5">
              <label
                htmlFor="extra-element-name"
                className="block text-xs font-medium text-[#E6E9F2]"
              >
                Nome do elemento
              </label>
              <input
                id="extra-element-name"
                type="text"
                value={extraConfig.nome}
                onChange={(e) =>
                  onUpdatePart(selectedPartId, { nome: e.target.value })
                }
                placeholder="Ex.: saia, chapéu, capa…"
                className="min-h-[38px] w-full rounded-lg border border-[#2A3042] bg-[#0E1016] px-3 text-xs text-[#E6E9F2] outline-none focus:border-[#7FD4FF]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="extra-element-bone"
                className="block text-xs font-medium text-[#E6E9F2]"
              >
                Preso à junta
              </label>
              <select
                id="extra-element-bone"
                value={extraConfig.osso}
                onChange={(e) =>
                  onUpdatePart(selectedPartId, { osso: e.target.value as JointId })
                }
                className="min-h-[38px] w-full rounded-lg border border-[#2A3042] bg-[#0E1016] px-2.5 text-xs text-[#E6E9F2] outline-none focus:border-[#7FD4FF]"
              >
                {SKELETON_BONES.map((bone) => (
                  <option key={bone.id} value={bone.id}>
                    {bone.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onDuplicateExtra?.(selectedPartId)}
                className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#2A3042] bg-[#1E2230] px-2 text-xs font-medium text-[#E6E9F2] transition-colors hover:border-[#7FD4FF]/60"
              >
                <Copy className="h-3.5 w-3.5 text-[#7FD4FF]" />
                Duplicar
              </button>
              <button
                type="button"
                onClick={() => onDeleteExtra?.(selectedPartId)}
                className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#2A3042] bg-[#1E2230] px-2 text-xs font-medium text-[#9AA3B8] transition-colors hover:border-[#FF2EC4]/60 hover:text-[#FF2EC4]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Excluir
              </button>
            </div>
          </div>
        )}

        {/* Upload / prévia do PNG */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#2A3042]"
              style={{
                backgroundColor: partConfig.imageDataUrl ? '#0E1016' : fallbackColor,
              }}
            >
              {partConfig.imageDataUrl ? (
                <img
                  src={partConfig.imageDataUrl}
                  alt={displayLabel}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-[10px] font-medium text-[#E6E9F2]">
                  Forma
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="truncate text-xs font-medium text-[#E6E9F2]">
                {partConfig.fileName ?? 'Sem imagem enviada'}
              </div>
              {partConfig.imageDataUrl ? (
                <div className="font-[var(--font-mono)] text-[11px] text-[#9AA3B8] tabular-nums">
                  {partConfig.imageWidth}×{partConfig.imageHeight}px
                </div>
              ) : (
                <div className="text-[11px] text-[#9AA3B8]">
                  PNG com fundo transparente
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#FF2EC4] px-3 text-xs font-semibold text-[#0E1016] transition-opacity hover:opacity-90"
            >
              <Upload className="h-3.5 w-3.5" />
              {partConfig.imageDataUrl ? 'Trocar PNG' : 'Enviar PNG'}
            </button>
            {partConfig.imageDataUrl && (
              <button
                type="button"
                aria-label="Remover imagem"
                title="Remover imagem e voltar para a forma simples"
                onClick={() =>
                  onUpdatePart(selectedPartId, {
                    imageDataUrl: null,
                    imageWidth: 0,
                    imageHeight: 0,
                    fileName: null,
                  })
                }
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#2A3042] bg-[#1E2230] text-[#9AA3B8] transition-colors hover:border-[#FF2EC4]/60 hover:text-[#FF2EC4]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Ferramenta rápida de pivô */}
        <div className="space-y-2 border-t border-[#2A3042] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#E6E9F2]">Pivô de rotação</span>
            <button
              type="button"
              onClick={() => onSelectTool(tool === 'pivo' ? 'ajustar' : 'pivo')}
              className={`flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                tool === 'pivo'
                  ? 'bg-[#FF2EC4] text-[#0E1016]'
                  : 'bg-[#1E2230] text-[#FF2EC4] hover:bg-[#FF2EC4]/15'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              {tool === 'pivo' ? 'Marcando…' : 'Marcar no palco'}
            </button>
          </div>
          {tool === 'pivo' && (
            <p className="text-[11px] leading-relaxed text-[#FF2EC4]/90">
              Clique ou toque exatamente no ponto onde a peça deve girar. A imagem não sai do lugar.
            </p>
          )}
          <div className="space-y-3 pt-1">
            <NumberSlider
              label="Pivô X"
              value={partConfig.pivotX * 100}
              min={-20}
              max={120}
              step={1}
              unit="%"
              onChange={(val) => onUpdatePart(selectedPartId, { pivotX: val / 100 })}
            />
            <NumberSlider
              label="Pivô Y"
              value={partConfig.pivotY * 100}
              min={-20}
              max={120}
              step={1}
              unit="%"
              onChange={(val) => onUpdatePart(selectedPartId, { pivotY: val / 100 })}
            />
          </div>
          <button
            type="button"
            onClick={() => onUpdatePart(selectedPartId, { offsetX: 0, offsetY: 0 })}
            className="flex min-h-[36px] w-full items-center justify-center rounded-lg border border-[#2A3042] bg-[#1E2230] text-[11px] font-medium text-[#7FD4FF] transition-colors hover:border-[#7FD4FF]/60"
          >
            Encaixar pivô na junta do osso
          </button>
        </div>

        {/* Transformações da peça */}
        <div className="space-y-3 border-t border-[#2A3042] pt-4">
          <div className="text-xs font-medium text-[#E6E9F2]">Ajustes da peça</div>
          <NumberSlider
            label="Posição X"
            value={partConfig.offsetX}
            min={-160}
            max={160}
            step={1}
            unit="px"
            cyan
            onChange={(val) => onUpdatePart(selectedPartId, { offsetX: val })}
          />
          <NumberSlider
            label="Posição Y"
            value={partConfig.offsetY}
            min={-160}
            max={160}
            step={1}
            unit="px"
            cyan
            onChange={(val) => onUpdatePart(selectedPartId, { offsetY: val })}
          />
          <NumberSlider
            label="Escala"
            value={partConfig.scale}
            min={APP_CONFIG.MIN_PART_SCALE}
            max={APP_CONFIG.MAX_PART_SCALE}
            step={0.02}
            unit="×"
            cyan
            onChange={(val) => onUpdatePart(selectedPartId, { scale: val })}
          />
          <NumberSlider
            label="Rotação base"
            value={partConfig.rotation}
            min={-180}
            max={180}
            step={1}
            unit="°"
            cyan
            onChange={(val) => onUpdatePart(selectedPartId, { rotation: val })}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            if (isFixed) {
              const defaults = createDefaultPartConfig(selectedPartId);
              onUpdatePart(selectedPartId, {
                offsetX: defaults.offsetX,
                offsetY: defaults.offsetY,
                scale: defaults.scale,
                rotation: defaults.rotation,
                pivotX: defaults.pivotX,
                pivotY: defaults.pivotY,
              });
            } else {
              onUpdatePart(selectedPartId, {
                offsetX: 0,
                offsetY: 0,
                scale: 1,
                rotation: 0,
                pivotX: EXTRA_ELEMENT_DEFAULTS.DEFAULT_PIVOT_X,
                pivotY: EXTRA_ELEMENT_DEFAULTS.DEFAULT_PIVOT_Y,
              });
            }
          }}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#2A3042] bg-[#1E2230] px-3 text-xs font-medium text-[#9AA3B8] transition-colors hover:text-[#E6E9F2]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Resetar ajustes da peça
        </button>
      </div>
    </div>
  );
};
