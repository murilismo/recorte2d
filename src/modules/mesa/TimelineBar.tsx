import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Layers,
  Pause,
  Play,
  Plus,
  Repeat,
  Spline,
  Trash2,
} from 'lucide-react';
import { APP_CONFIG } from '../../core/constants';
import { renderPoseThumbnail } from '../../core/renderer';
import { AnimationClip, CharacterProject, PoseFrame } from '../../core/types';

interface FrameThumbProps {
  project: CharacterProject;
  pose: PoseFrame;
  imageCache: Map<string, HTMLImageElement>;
  cacheTick: number;
}

const FrameThumb: React.FC<FrameThumbProps> = ({
  project,
  pose,
  imageCache,
  cacheTick,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    renderPoseThumbnail(canvas, project, pose, imageCache);
  }, [project, pose, imageCache, cacheTick]);

  return (
    <canvas
      ref={ref}
      width={72}
      height={60}
      className="block h-[54px] w-[66px] rounded bg-[#0E1016]"
    />
  );
};

interface TimelineBarProps {
  project: CharacterProject;
  animation: AnimationClip;
  activeFrameIndex: number;
  isPlaying: boolean;
  onionSkin: boolean;
  smoothPlayback: boolean;
  imageCache: Map<string, HTMLImageElement>;
  cacheTick: number;
  onSelectFrame: (index: number) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onChangeFps: (fps: number) => void;
  onToggleOnionSkin: () => void;
  onToggleSmooth: () => void;
  onAddFrame: () => void;
  onDuplicateFrame: () => void;
  onDeleteFrame: () => void;
  onReorderFrames: (fromIndex: number, toIndex: number) => void;
}

export const TimelineBar: React.FC<TimelineBarProps> = ({
  project,
  animation,
  activeFrameIndex,
  isPlaying,
  onionSkin,
  smoothPlayback,
  imageCache,
  cacheTick,
  onSelectFrame,
  onTogglePlay,
  onToggleLoop,
  onChangeFps,
  onToggleOnionSkin,
  onToggleSmooth,
  onAddFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onReorderFrames,
}) => {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const dragStartXRef = useRef(0);
  const didDragRef = useRef(false);

  // Arraste horizontal de quadros (mouse + toque via Pointer Events)
  const handleFramePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    idx: number
  ) => {
    if (isPlaying) return;
    dragStartXRef.current = e.clientX;
    didDragRef.current = false;
    setDragIndex(idx);
    setDropIndex(idx);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleFramePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragIndex === null || !stripRef.current) return;
    if (Math.abs(e.clientX - dragStartXRef.current) > 8) {
      didDragRef.current = true;
    }
    if (!didDragRef.current) return;

    const cards = Array.from(
      stripRef.current.querySelectorAll<HTMLElement>('[data-frame-card]')
    );
    let target = dropIndex ?? dragIndex;
    for (let i = 0; i < cards.length; i++) {
      const rect = cards[i].getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right) {
        target = i;
        break;
      }
      if (i === 0 && e.clientX < rect.left) {
        target = 0;
        break;
      }
      if (i === cards.length - 1 && e.clientX > rect.right) {
        target = cards.length - 1;
        break;
      }
    }
    if (target !== dropIndex) setDropIndex(target);
  };

  const handleFramePointerUp = (e: React.PointerEvent<HTMLDivElement>, idx: number) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Já liberado
    }
    if (dragIndex !== null && dropIndex !== null && didDragRef.current) {
      if (dragIndex !== dropIndex) {
        onReorderFrames(dragIndex, dropIndex);
      }
    } else {
      onSelectFrame(idx);
    }
    setDragIndex(null);
    setDropIndex(null);
    didDragRef.current = false;
  };

  const total = animation.quadros.length;

  return (
    <div className="shrink-0 border-t border-[#2A3042] bg-[#161922]">
      {/* Barra superior de reprodução e edição de quadros */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A3042]/80 px-3 py-2">
        {/* Controles de reprodução */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)'}
            className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#FF2EC4] px-3.5 text-xs font-semibold text-[#0E1016] transition-opacity hover:opacity-90"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>{isPlaying ? 'Pausar' : 'Tocar'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLoop}
            title="Repetir em loop"
            className={`flex min-h-[38px] items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
              animation.loop
                ? 'border-[#7FD4FF]/70 bg-[#7FD4FF]/15 text-[#7FD4FF]'
                : 'border-[#2A3042] bg-[#1E2230] text-[#9AA3B8] hover:text-[#E6E9F2]'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Loop</span>
          </button>

          {/* FPS */}
          <div className="ml-1 flex items-center gap-0.5 rounded-lg bg-[#0E1016] p-0.5">
            {APP_CONFIG.FPS_OPTIONS.map((fpsVal) => (
              <button
                key={fpsVal}
                type="button"
                onClick={() => onChangeFps(fpsVal)}
                title={`${fpsVal} quadros por segundo`}
                className={`min-h-[32px] min-w-[32px] rounded-md px-2 font-[var(--font-mono)] text-[11px] font-medium tabular-nums transition-colors ${
                  animation.fps === fpsVal
                    ? 'bg-[#1E2230] text-[#7FD4FF]'
                    : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                }`}
              >
                {fpsVal}
              </button>
            ))}
            <span className="pr-2 pl-0.5 text-[10px] text-[#9AA3B8]">FPS</span>
          </div>

          {/* Interpolação suave */}
          <button
            type="button"
            onClick={onToggleSmooth}
            title="Alternar entre quadro a quadro seco e interpolação suave durante o Play"
            className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              smoothPlayback
                ? 'border-[#7FD4FF]/70 bg-[#7FD4FF]/15 text-[#7FD4FF]'
                : 'border-[#2A3042] bg-[#1E2230] text-[#9AA3B8] hover:text-[#E6E9F2]'
            }`}
          >
            <Spline className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              {smoothPlayback ? 'Suave' : 'Seco'}
            </span>
          </button>

          {/* Casca de cebola dupla */}
          <button
            type="button"
            onClick={onToggleOnionSkin}
            title="Casca de cebola (anterior em azul-claro, próximo em rosa)"
            className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              onionSkin
                ? 'border-[#FF2EC4]/70 bg-[#FF2EC4]/15 text-[#FF2EC4]'
                : 'border-[#2A3042] bg-[#1E2230] text-[#9AA3B8] hover:text-[#E6E9F2]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Casca</span>
          </button>
        </div>

        {/* Contador + ações do quadro */}
        <div className="flex items-center gap-1.5">
          <span className="mr-1 font-[var(--font-mono)] text-xs text-[#9AA3B8] tabular-nums">
            Quadro {activeFrameIndex + 1}/{total}
          </span>

          <button
            type="button"
            onClick={() => onReorderFrames(activeFrameIndex, activeFrameIndex - 1)}
            disabled={activeFrameIndex <= 0 || isPlaying}
            title="Mover quadro para a esquerda"
            className="flex h-9 w-8 items-center justify-center rounded-lg border border-[#2A3042] bg-[#1E2230] text-[#9AA3B8] hover:text-[#E6E9F2] disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onReorderFrames(activeFrameIndex, activeFrameIndex + 1)}
            disabled={activeFrameIndex >= total - 1 || isPlaying}
            title="Mover quadro para a direita"
            className="flex h-9 w-8 items-center justify-center rounded-lg border border-[#2A3042] bg-[#1E2230] text-[#9AA3B8] hover:text-[#E6E9F2] disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onAddFrame}
            disabled={isPlaying}
            title="Adicionar quadro (copia a pose atual)"
            className="flex min-h-[36px] items-center gap-1 rounded-lg border border-[#7FD4FF]/50 bg-[#7FD4FF]/10 px-2.5 text-xs font-medium text-[#7FD4FF] hover:bg-[#7FD4FF]/20 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Novo</span>
          </button>

          <button
            type="button"
            onClick={onDuplicateFrame}
            disabled={isPlaying}
            title="Duplicar quadro atual"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2A3042] bg-[#1E2230] text-[#E6E9F2] hover:border-[#7FD4FF]/60 disabled:opacity-40"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onDeleteFrame}
            disabled={total <= 1 || isPlaying}
            title={total <= 1 ? 'A animação precisa de pelo menos 1 quadro' : 'Apagar quadro atual'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2A3042] bg-[#1E2230] text-[#9AA3B8] hover:border-[#FF2EC4]/60 hover:text-[#FF2EC4] disabled:opacity-30"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Faixa horizontal de miniaturas reordenáveis */}
      <div
        ref={stripRef}
        className="studio-scroll flex items-center gap-2 overflow-x-auto px-3 py-2.5"
      >
        {animation.quadros.map((frame, idx) => {
          const isActive = idx === activeFrameIndex;
          const isDragging = dragIndex === idx && didDragRef.current;
          const isDropTarget =
            dragIndex !== null && didDragRef.current && dropIndex === idx && dragIndex !== idx;

          return (
            <div
              key={frame.id}
              data-frame-card={frame.id}
              onPointerDown={(e) => handleFramePointerDown(e, idx)}
              onPointerMove={handleFramePointerMove}
              onPointerUp={(e) => handleFramePointerUp(e, idx)}
              onPointerCancel={(e) => handleFramePointerUp(e, idx)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectFrame(idx);
                }
              }}
              className={`group relative shrink-0 cursor-pointer touch-none rounded-lg border p-1 transition-colors ${
                isDragging
                  ? 'border-[#FF2EC4] bg-[#FF2EC4]/20 opacity-85'
                  : isDropTarget
                  ? 'border-[#7FD4FF] bg-[#7FD4FF]/15'
                  : isActive
                  ? 'border-[#FF2EC4] bg-[#1E2230]'
                  : 'border-[#2A3042] bg-[#13161E] hover:border-[#7FD4FF]/50'
              }`}
            >
              <FrameThumb
                project={project}
                pose={frame}
                imageCache={imageCache}
                cacheTick={cacheTick}
              />
              <div className="mt-1 flex items-center justify-between px-1">
                <span
                  className={`font-[var(--font-mono)] text-[10px] font-medium tabular-nums ${
                    isActive ? 'text-[#FF2EC4]' : 'text-[#9AA3B8]'
                  }`}
                >
                  {idx + 1}
                </span>
                {isActive && (
                  <span className="text-[9px] text-[#7FD4FF]">atual</span>
                )}
              </div>
            </div>
          );
        })}

        {/* Atalho no final da tira para adicionar quadro */}
        <button
          type="button"
          onClick={onAddFrame}
          disabled={isPlaying}
          title="Adicionar quadro (copia a pose atual)"
          className="flex h-[78px] w-[54px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#2A3042] text-[#9AA3B8] transition-colors hover:border-[#7FD4FF]/70 hover:text-[#7FD4FF] disabled:opacity-30"
        >
          <Plus className="h-4 w-4" />
          <span className="text-[10px]">Quadro</span>
        </button>
      </div>
    </div>
  );
};
