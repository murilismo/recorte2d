import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Upload,
} from 'lucide-react';
import { PART_MAP } from '../../core/constants';
import { CharacterProject, PartConfig, PartId } from '../../core/types';

interface PartsLayerPanelProps {
  project: CharacterProject;
  selectedPartId: PartId;
  onSelectPart: (partId: PartId) => void;
  onReorderLayers: (newLayersBackToFront: PartId[]) => void;
  onUpdatePart: (partId: PartId, patch: Partial<PartConfig>) => void;
  onUploadImage: (partId: PartId, file: File) => void;
}

export const PartsLayerPanel: React.FC<PartsLayerPanelProps> = ({
  project,
  selectedPartId,
  onSelectPart,
  onReorderLayers,
  onUpdatePart,
  onUploadImage,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetRef = useRef<PartId | null>(null);

  const [dragPartId, setDragPartId] = useState<PartId | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Na tela exibimos de FRENTE (topo) para TRÁS (base) para ficar intuitivo:
  // "o que está acima desenha na frente".
  const displayLayers = [...project.camadas].reverse();

  const triggerUpload = (partId: PartId) => {
    uploadTargetRef.current = partId;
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
    partId: PartId,
    displayIdx: number
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragPartId(partId);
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

  return (
    <div className="flex h-full flex-col">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/svg+xml"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="flex items-center justify-between border-b border-[#2A3042] px-4 py-3">
        <div>
          <h2 className="font-[var(--font-display)] text-sm font-semibold text-[#E6E9F2]">
            Peças e Camadas
          </h2>
          <p className="text-[11px] text-[#9AA3B8]">
            Acima desenha na frente
          </p>
        </div>
        <span className="font-[var(--font-mono)] text-xs text-[#9AA3B8] tabular-nums">
          {project.camadas.filter((id) => project.pecas[id]?.imageDataUrl).length}/
          {project.camadas.length} PNG
        </span>
      </div>

      <div
        ref={listRef}
        className="studio-scroll flex-1 overflow-y-auto px-2 py-2"
      >
        {displayLayers.map((partId, idx) => {
          const def = PART_MAP[partId];
          const cfg = project.pecas[partId];
          const isSelected = partId === selectedPartId;
          const isDragging = dragPartId === partId;
          const isDropTarget = dragPartId !== null && dropIndex === idx && !isDragging;

          return (
            <div
              key={partId}
              data-layer-row={partId}
              onClick={() => onSelectPart(partId)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPart(partId);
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
                aria-label={`Arrastar camada ${def.label}`}
                title="Arraste para reordenar"
                onPointerDown={(e) => handleGripPointerDown(e, partId, idx)}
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
                  backgroundColor: cfg?.imageDataUrl ? '#0E1016' : def.fallbackColor,
                }}
              >
                {cfg?.imageDataUrl ? (
                  <img
                    src={cfg.imageDataUrl}
                    alt={def.label}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: def.fallbackStroke }}
                  />
                )}
              </div>

              {/* Nome da peça */}
              <div className="min-w-0 flex-1 pl-0.5">
                <div
                  className={`truncate text-xs font-medium ${
                    isSelected ? 'text-[#FFFFFF]' : cfg?.visible ? 'text-[#E6E9F2]' : 'text-[#9AA3B8]/60 line-through'
                  }`}
                >
                  {def.label}
                </div>
                <div className="truncate text-[10px] text-[#9AA3B8]">
                  {cfg?.imageDataUrl ? 'Sprite PNG' : 'Forma simples'}
                </div>
              </div>

              {/* Controles rápidos de ordem para toque */}
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  aria-label={`Trazer ${def.label} para frente`}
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
                  aria-label={`Enviar ${def.label} para trás`}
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
                aria-label={`Enviar PNG para ${def.label}`}
                title="Enviar PNG transparente"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPart(partId);
                  triggerUpload(partId);
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#7FD4FF] hover:bg-[#7FD4FF]/15"
              >
                <Upload className="h-3.5 w-3.5" />
              </button>

              {/* Visibilidade */}
              <button
                type="button"
                aria-label={cfg?.visible ? `Ocultar ${def.label}` : `Mostrar ${def.label}`}
                title={cfg?.visible ? 'Ocultar peça' : 'Mostrar peça'}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdatePart(partId, { visible: !cfg?.visible });
                }}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded ${
                  cfg?.visible
                    ? 'text-[#9AA3B8] hover:bg-[#2A3042]/70 hover:text-[#E6E9F2]'
                    : 'text-[#FF2EC4] hover:bg-[#FF2EC4]/15'
                }`}
              >
                {cfg?.visible ? (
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
