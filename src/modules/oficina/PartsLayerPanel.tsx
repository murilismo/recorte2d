import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Upload,
} from 'lucide-react';
import {
  BONE_MAP,
  EXTRA_ELEMENT_DEFAULTS,
  PART_MAP,
  isFixedPartId,
} from '../../core/constants';
import { CharacterProject } from '../../core/types';
import { LayerPatch } from './OficinaCanvas';

interface PartsLayerPanelProps {
  project: CharacterProject;
  selectedPartId: string;
  onSelectPart: (layerId: string) => void;
  onReorderLayers: (newLayersBackToFront: string[]) => void;
  onUpdatePart: (layerId: string, patch: LayerPatch) => void;
  onUploadImage: (layerId: string, file: File) => void;
  onAddExtraElement: () => void;
}

export const PartsLayerPanel: React.FC<PartsLayerPanelProps> = ({
  project,
  selectedPartId,
  onSelectPart,
  onReorderLayers,
  onUpdatePart,
  onUploadImage,
  onAddExtraElement,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetRef = useRef<string | null>(null);

  const [dragPartId, setDragPartId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Na tela exibimos de FRENTE (topo) para TRÁS (base) para ficar intuitivo:
  // "o que está acima desenha na frente".
  const displayLayers = [...project.camadas].reverse();

  const getLayerMeta = (layerId: string) => {
    if (isFixedPartId(layerId)) {
      const def = PART_MAP[layerId];
      const cfg = project.pecas[layerId];
      return {
        isExtra: false,
        label: def.label,
        subtitle: cfg?.imageDataUrl ? 'Sprite PNG' : 'Forma simples',
        color: def.fallbackColor,
        stroke: def.fallbackStroke,
        config: cfg,
      };
    }
    const extra = project.elementosExtras?.[layerId];
    const boneLabel = extra ? BONE_MAP[extra.osso]?.label ?? extra.osso : 'Quadril';
    return {
      isExtra: true,
      label: extra?.nome ?? EXTRA_ELEMENT_DEFAULTS.DEFAULT_NAME,
      subtitle: `Extra · ${boneLabel}`,
      color: EXTRA_ELEMENT_DEFAULTS.FALLBACK_COLOR,
      stroke: EXTRA_ELEMENT_DEFAULTS.FALLBACK_STROKE,
      config: extra,
    };
  };

  const triggerUpload = (layerId: string) => {
    uploadTargetRef.current = layerId;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = uploadTargetRef.current;
    if (file && targetId) {
      onUploadImage(targetId, file);
    }
  };

  const moveDisplayIndex = (fromDisplayIdx: number, toDisplayIdx: number) => {
    if (
      toDisplayIdx < 0 ||
      toDisplayIdx >= displayLayers.length ||
      fromDisplayIdx === toDisplayIdx
    ) {
      return;
    }
    const nextDisplay = [...displayLayers];
    const [moved] = nextDisplay.splice(fromDisplayIdx, 1);
    nextDisplay.splice(toDisplayIdx, 0, moved);
    onReorderLayers(nextDisplay.reverse());
  };

  // Arraste de camadas funcionando igual no mouse e no toque via Pointer Events
  const handleGripPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    layerId: string,
    displayIdx: number
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragPartId(layerId);
    setDropIndex(displayIdx);
  };

  const handleGripPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragPartId || !listRef.current) return;
    const rows = Array.from(
      listRef.current.querySelectorAll<HTMLElement>('[data-layer-row]')
    );
    let foundIdx = dropIndex ?? 0;
    for (let i = 0; i < rows.length; i++) {
      const rect = rows[i].getBoundingClientRect();
      if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
        foundIdx = i;
        break;
      }
      if (i === 0 && e.clientY < rect.top) {
        foundIdx = 0;
        break;
      }
      if (i === rows.length - 1 && e.clientY > rect.bottom) {
        foundIdx = rows.length - 1;
        break;
      }
    }
    if (foundIdx !== dropIndex) {
      setDropIndex(foundIdx);
    }
  };

  const handleGripPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (dragPartId !== null && dropIndex !== null) {
      const fromIdx = displayLayers.indexOf(dragPartId);
      if (fromIdx !== -1 && fromIdx !== dropIndex) {
        moveDisplayIndex(fromIdx, dropIndex);
      }
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignora caso já tenha sido liberado
    }
    setDragPartId(null);
    setDropIndex(null);
  };

  const pngCount = project.camadas.filter((id) => {
    const meta = getLayerMeta(id);
    return Boolean(meta.config?.imageDataUrl);
  }).length;

  return (
    <div className="flex h-full flex-col">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/svg+xml"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="space-y-2.5 border-b border-[#2A3042] px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-[var(--font-display)] text-sm font-semibold text-[#E6E9F2]">
              Peças e Camadas
            </h2>
            <p className="text-[11px] text-[#9AA3B8]">
              Acima desenha na frente
            </p>
          </div>
          <span className="font-[var(--font-mono)] text-xs text-[#9AA3B8] tabular-nums">
            {pngCount}/{project.camadas.length} PNG
          </span>
        </div>

        <button
          type="button"
          onClick={onAddExtraElement}
          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#FF2EC4]/55 bg-[#FF2EC4]/10 px-3 text-xs font-medium text-[#FF2EC4] transition-colors hover:bg-[#FF2EC4]/20"
        >
          <Plus className="h-3.5 w-3.5" />
          Adicionar elemento
        </button>
      </div>

      <div
        ref={listRef}
        className="studio-scroll flex-1 overflow-y-auto px-2 py-2"
      >
        {displayLayers.map((layerId, idx) => {
          const meta = getLayerMeta(layerId);
          const cfg = meta.config;
          if (!cfg) return null;

          const isSelected = layerId === selectedPartId;
          const isDragging = dragPartId === layerId;
          const isDropTarget = dragPartId !== null && dropIndex === idx && !isDragging;

          return (
            <div
              key={layerId}
              data-layer-row={layerId}
              onClick={() => onSelectPart(layerId)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPart(layerId);
                }
              }}
              className={`group flex min-h-[46px] items-center gap-1.5 rounded-lg border px-1.5 py-1 transition-colors ${
                isDragging
                  ? 'border-[#FF2EC4] bg-[#FF2EC4]/15 opacity-90'
                  : isDropTarget
                  ? 'border-[#7FD4FF] bg-[#7FD4FF]/10'
                  : isSelected
                  ? 'border-[#FF2EC4]/60 bg-[#1E2230]'
                  : 'border-transparent hover:bg-[#1E2230]/60'
              }`}
            >
              {/* Alça de arraste (toque e mouse) */}
              <button
                type="button"
                aria-label={`Arrastar camada ${meta.label}`}
                title="Arraste para reordenar"
                onPointerDown={(e) => handleGripPointerDown(e, layerId, idx)}
                onPointerMove={handleGripPointerMove}
                onPointerUp={handleGripPointerUp}
                onPointerCancel={handleGripPointerUp}
                className="flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded text-[#9AA3B8] hover:text-[#E6E9F2] active:cursor-grabbing"
              >
                <GripVertical className="h-4 w-4" />
              </button>

              {/* Miniatura PNG ou cor da forma simples */}
              <div
                className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded border border-[#2A3042]"
                style={{
                  backgroundColor: cfg.imageDataUrl ? '#0E1016' : meta.color,
                }}
              >
                {cfg.imageDataUrl ? (
                  <img
                    src={cfg.imageDataUrl}
                    alt={meta.label}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: meta.stroke }}
                  />
                )}
              </div>

              {/* Nome da peça / elemento extra */}
              <div className="min-w-0 flex-1 pl-0.5">
                <div
                  className={`truncate text-xs font-medium ${
                    isSelected
                      ? 'text-[#FFFFFF]'
                      : cfg.visible
                      ? 'text-[#E6E9F2]'
                      : 'text-[#9AA3B8]/60 line-through'
                  }`}
                >
                  {meta.label}
                </div>
                <div
                  className={`truncate text-[10px] ${
                    meta.isExtra ? 'text-[#FF2EC4]/85' : 'text-[#9AA3B8]'
                  }`}
                >
                  {meta.subtitle}
                </div>
              </div>

              {/* Controles rápidos de ordem para toque */}
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  aria-label={`Trazer ${meta.label} para frente`}
                  title="Subir camada (para frente)"
                  disabled={idx === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    moveDisplayIndex(idx, idx - 1);
                  }}
                  className="flex h-8 w-6 items-center justify-center rounded text-[#9AA3B8] hover:bg-[#2A3042]/70 hover:text-[#E6E9F2] disabled:opacity-25"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Enviar ${meta.label} para trás`}
                  title="Descer camada (para trás)"
                  disabled={idx === displayLayers.length - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    moveDisplayIndex(idx, idx + 1);
                  }}
                  className="flex h-8 w-6 items-center justify-center rounded text-[#9AA3B8] hover:bg-[#2A3042]/70 hover:text-[#E6E9F2] disabled:opacity-25"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Upload rápido PNG */}
              <button
                type="button"
                aria-label={`Enviar PNG para ${meta.label}`}
                title="Enviar PNG transparente"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPart(layerId);
                  triggerUpload(layerId);
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#7FD4FF] hover:bg-[#7FD4FF]/15"
              >
                <Upload className="h-3.5 w-3.5" />
              </button>

              {/* Visibilidade */}
              <button
                type="button"
                aria-label={cfg.visible ? `Ocultar ${meta.label}` : `Mostrar ${meta.label}`}
                title={cfg.visible ? 'Ocultar peça' : 'Mostrar peça'}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdatePart(layerId, { visible: !cfg.visible });
                }}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded ${
                  cfg.visible
                    ? 'text-[#9AA3B8] hover:bg-[#2A3042]/70 hover:text-[#E6E9F2]'
                    : 'text-[#FF2EC4] hover:bg-[#FF2EC4]/15'
                }`}
              >
                {cfg.visible ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
