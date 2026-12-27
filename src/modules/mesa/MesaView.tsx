import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bone,
  FlipHorizontal2,
  Grid,
  Library,
  Maximize2,
  Redo2,
  RotateCcw,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { APP_CONFIG, IK_CHAINS } from '../../core/constants';
import {
  clamp,
  clonePose,
  createNeutralPose,
  interpolatePoses,
} from '../../core/kinematics';
import { createUniqueName, makeId } from '../../core/storage';
import {
  AnimationClip,
  AnimationPreset,
  CharacterProject,
  IKChainId,
  JointId,
  KinematicsMode,
  PoseFrame,
} from '../../core/types';
import { LibraryPanel } from './LibraryPanel';
import { MesaCanvas } from './MesaCanvas';
import { TimelineBar } from './TimelineBar';

interface HistoryEntry {
  quadros: PoseFrame[];
  activeFrameIndex: number;
}

interface MesaViewProps {
  project: CharacterProject;
  customPresets: AnimationPreset[];
  onUpdateAnimations: (animacoes: AnimationClip[]) => void;
  onSaveCustomPreset: (preset: AnimationPreset) => void;
  onDeleteCustomPreset: (presetId: string) => void;
  onNotify: (message: string) => void;
}

export const MesaView: React.FC<MesaViewProps> = ({
  project,
  customPresets,
  onUpdateAnimations,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onNotify,
}) => {
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [cacheTick, setCacheTick] = useState(0);

  const [activeAnimId, setActiveAnimId] = useState<string>(
    () => project.animacoes[0]?.id ?? ''
  );
  const [activeFrameIndex, setActiveFrameIndex] = useState(0);
  const [selectedJointId, setSelectedJointId] = useState<JointId | null>(null);
  const [kinematicsMode, setKinematicsMode] = useState<KinematicsMode>('fk');
  const [ikBendFlips, setIkBendFlips] = useState<Partial<Record<IKChainId, 1 | -1>>>({});
  const [ikPanelOpen, setIkPanelOpen] = useState(false);

  const [onionSkin, setOnionSkin] = useState(true);
  const [smoothPlayback, setSmoothPlayback] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackFloatIdx, setPlaybackFloatIdx] = useState(0);

  const [showGrid, setShowGrid] = useState(true);
  const [showBones, setShowBones] = useState(true);
  const [zoom, setZoom] = useState<number>(APP_CONFIG.DEFAULT_ZOOM);
  const [resetCameraTrigger, setResetCameraTrigger] = useState(0);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Pilhas Undo / Redo (armazenam apenas quadros, nunca sprites base64)
  const [undoStack, setUndoStack] = useState<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);

  // Garante animação válida ao trocar de personagem na barra superior
  const activeAnimation = useMemo<AnimationClip>(() => {
    const found = project.animacoes.find((a) => a.id === activeAnimId);
    return found ?? project.animacoes[0];
  }, [project.animacoes, activeAnimId]);

  useEffect(() => {
    if (!project.animacoes.some((a) => a.id === activeAnimId) && project.animacoes[0]) {
      setActiveAnimId(project.animacoes[0].id);
      setActiveFrameIndex(0);
      setIsPlaying(false);
      setUndoStack([]);
      setRedoStack([]);
    }
  }, [project.id, project.animacoes, activeAnimId]);

  const safeFrameIndex = Math.min(
    Math.max(0, activeFrameIndex),
    Math.max(0, activeAnimation.quadros.length - 1)
  );
  const currentPose = activeAnimation.quadros[safeFrameIndex] ?? createNeutralPose();

  const updateActiveAnimation = useCallback(
    (updater: (anim: AnimationClip) => AnimationClip) => {
      onUpdateAnimations(
        project.animacoes.map((a) => (a.id === activeAnimation.id ? updater(a) : a))
      );
    },
    [project.animacoes, activeAnimation.id, onUpdateAnimations]
  );

  // Grava snapshot atual na pilha Undo antes de uma edição
  const pushUndoSnapshot = useCallback(() => {
    const snapshot: HistoryEntry = {
      quadros: activeAnimation.quadros.map((q) => clonePose(q)),
      activeFrameIndex: safeFrameIndex,
    };
    setUndoStack((prev) => {
      const next = [...prev, snapshot];
      return next.length > APP_CONFIG.MAX_UNDO_HISTORY
        ? next.slice(next.length - APP_CONFIG.MAX_UNDO_HISTORY)
        : next;
    });
    setRedoStack([]);
  }, [activeAnimation.quadros, safeFrameIndex]);

  const handleUndo = useCallback(() => {
    if (isPlaying || undoStack.length === 0) return;
    const prevEntry = undoStack[undoStack.length - 1];
    const currentSnapshot: HistoryEntry = {
      quadros: activeAnimation.quadros.map((q) => clonePose(q)),
      activeFrameIndex: safeFrameIndex,
    };
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, currentSnapshot]);
    updateActiveAnimation((a) => ({
      ...a,
      quadros: prevEntry.quadros.map((q) => clonePose(q)),
    }));
    setActiveFrameIndex(
      Math.min(prevEntry.activeFrameIndex, prevEntry.quadros.length - 1)
    );
  }, [isPlaying, undoStack, activeAnimation.quadros, safeFrameIndex, updateActiveAnimation]);

  const handleRedo = useCallback(() => {
    if (isPlaying || redoStack.length === 0) return;
    const nextEntry = redoStack[redoStack.length - 1];
    const currentSnapshot: HistoryEntry = {
      quadros: activeAnimation.quadros.map((q) => clonePose(q)),
      activeFrameIndex: safeFrameIndex,
    };
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, currentSnapshot]);
    updateActiveAnimation((a) => ({
      ...a,
      quadros: nextEntry.quadros.map((q) => clonePose(q)),
    }));
    setActiveFrameIndex(
      Math.min(nextEntry.activeFrameIndex, nextEntry.quadros.length - 1)
    );
  }, [isPlaying, redoStack, activeAnimation.quadros, safeFrameIndex, updateActiveAnimation]);

  // Loop de reprodução (seco ou com interpolação suave via requestAnimationFrame)
  useEffect(() => {
    if (!isPlaying) return;
    const total = activeAnimation.quadros.length;
    if (total <= 1) {
      setIsPlaying(false);
      return;
    }

    const startTime = performance.now();
    const startIdx = safeFrameIndex;
    const fps = Math.max(1, activeAnimation.fps);
    let rafId = 0;

    const tick = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      const rawPos = startIdx + elapsedSec * fps;

      if (activeAnimation.loop) {
        const wrapped = ((rawPos % total) + total) % total;
        setPlaybackFloatIdx(wrapped);
        setActiveFrameIndex(Math.floor(wrapped));
      } else {
        if (rawPos >= total - 1) {
          setPlaybackFloatIdx(total - 1);
          setActiveFrameIndex(total - 1);
          setIsPlaying(false);
          return;
        }
        setPlaybackFloatIdx(rawPos);
        setActiveFrameIndex(Math.floor(rawPos));
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeAnimation.fps, activeAnimation.loop, activeAnimation.quadros.length]);

  const handleTogglePlay = useCallback(() => {
    if (activeAnimation.quadros.length <= 1) {
      onNotify('Adicione pelo menos 2 quadros para reproduzir.');
      return;
    }
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        // Se estava no último quadro sem loop, reinicia do 1
        if (!activeAnimation.loop && safeFrameIndex >= activeAnimation.quadros.length - 1) {
          setActiveFrameIndex(0);
          setPlaybackFloatIdx(0);
        } else {
          setPlaybackFloatIdx(safeFrameIndex);
        }
      }
      return next;
    });
  }, [activeAnimation.quadros.length, activeAnimation.loop, safeFrameIndex, onNotify]);

  // Atalhos de teclado: Espaço (play/pause), Ctrl+Z / Ctrl+Shift+Z (Undo/Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleUndo, handleRedo]);

  // Pose exibida no palco (interpolada apenas quando tocando com modo suave)
  const displayPose = useMemo(() => {
    if (!isPlaying || !smoothPlayback || activeAnimation.quadros.length <= 1) {
      return currentPose;
    }
    const total = activeAnimation.quadros.length;
    const i0 = Math.floor(playbackFloatIdx) % total;
    const i1 = activeAnimation.loop
      ? (i0 + 1) % total
      : Math.min(i0 + 1, total - 1);
    const t = playbackFloatIdx - Math.floor(playbackFloatIdx);
    return interpolatePoses(
      activeAnimation.quadros[i0],
      activeAnimation.quadros[i1],
      t
    );
  }, [isPlaying, smoothPlayback, playbackFloatIdx, activeAnimation.quadros, activeAnimation.loop, currentPose]);

  // Quadros fantasmas da casca de cebola (anterior em azul-claro, próximo em rosa)
  const { onionPrevPose, onionNextPose } = useMemo(() => {
    if (!onionSkin || isPlaying || activeAnimation.quadros.length <= 1) {
      return { onionPrevPose: null, onionNextPose: null };
    }
    const total = activeAnimation.quadros.length;
    const prevIdx =
      safeFrameIndex > 0
        ? safeFrameIndex - 1
        : activeAnimation.loop
        ? total - 1
        : -1;
    const nextIdx =
      safeFrameIndex < total - 1
        ? safeFrameIndex + 1
        : activeAnimation.loop
        ? 0
        : -1;

    return {
      onionPrevPose: prevIdx >= 0 && prevIdx !== safeFrameIndex ? activeAnimation.quadros[prevIdx] : null,
      onionNextPose: nextIdx >= 0 && nextIdx !== safeFrameIndex ? activeAnimation.quadros[nextIdx] : null,
    };
  }, [onionSkin, isPlaying, activeAnimation.quadros, activeAnimation.loop, safeFrameIndex]);

  const handleUpdateCurrentPose = useCallback(
    (nextPose: PoseFrame) => {
      updateActiveAnimation((a) => ({
        ...a,
        quadros: a.quadros.map((q, i) => (i === safeFrameIndex ? nextPose : q)),
      }));
    },
    [updateActiveAnimation, safeFrameIndex]
  );

  const handleResetPose = () => {
    pushUndoSnapshot();
    handleUpdateCurrentPose(createNeutralPose(currentPose.id));
  };

  // Ações da linha de quadros
  const handleAddFrame = () => {
    pushUndoSnapshot();
    const copy = clonePose(currentPose, makeId('frame'));
    const insertAt = safeFrameIndex + 1;
    updateActiveAnimation((a) => {
      const next = [...a.quadros];
      next.splice(insertAt, 0, copy);
      return { ...a, quadros: next };
    });
    setActiveFrameIndex(insertAt);
  };

  const handleDuplicateFrame = () => {
    handleAddFrame();
  };

  const handleDeleteFrame = () => {
    if (activeAnimation.quadros.length <= 1) return;
    pushUndoSnapshot();
    updateActiveAnimation((a) => ({
      ...a,
      quadros: a.quadros.filter((_, i) => i !== safeFrameIndex),
    }));
    setActiveFrameIndex(Math.max(0, safeFrameIndex - 1));
  };

  const handleReorderFrames = (fromIndex: number, toIndex: number) => {
    const total = activeAnimation.quadros.length;
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= total ||
      toIndex >= total
    ) {
      return;
    }
    pushUndoSnapshot();
    updateActiveAnimation((a) => {
      const next = [...a.quadros];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...a, quadros: next };
    });
    setActiveFrameIndex(toIndex);
  };

  // Ações da biblioteca de animações e presets
  const handleSelectAnimation = (id: string) => {
    if (id === activeAnimation.id) {
      setMobileDrawerOpen(false);
      return;
    }
    setIsPlaying(false);
    setActiveAnimId(id);
    setActiveFrameIndex(0);
    setUndoStack([]);
    setRedoStack([]);
    setMobileDrawerOpen(false);
  };

  const handleCreateAnimation = (nome: string) => {
    const unique = createUniqueName(
      nome,
      project.animacoes.map((a) => a.nome)
    );
    const created: AnimationClip = {
      id: makeId('anim'),
      nome: unique,
      fps: APP_CONFIG.DEFAULT_FPS,
      loop: APP_CONFIG.DEFAULT_LOOP,
      quadros: [clonePose(currentPose, makeId('frame'))],
    };
    setIsPlaying(false);
    onUpdateAnimations([...project.animacoes, created]);
    setActiveAnimId(created.id);
    setActiveFrameIndex(0);
    setUndoStack([]);
    setRedoStack([]);
    onNotify(`Animação "${unique}" criada.`);
  };

  const handleRenameAnimation = (id: string, nome: string) => {
    onUpdateAnimations(
      project.animacoes.map((a) => (a.id === id ? { ...a, nome } : a))
    );
  };

  const handleDuplicateAnimation = (id: string) => {
    const source = project.animacoes.find((a) => a.id === id);
    if (!source) return;
    const unique = createUniqueName(
      `${source.nome} cópia`,
      project.animacoes.map((a) => a.nome)
    );
    const copy: AnimationClip = {
      ...source,
      id: makeId('anim'),
      nome: unique,
      quadros: source.quadros.map((q) => clonePose(q, makeId('frame'))),
    };
    setIsPlaying(false);
    onUpdateAnimations([...project.animacoes, copy]);
    setActiveAnimId(copy.id);
    setActiveFrameIndex(0);
    setUndoStack([]);
    setRedoStack([]);
    onNotify(`Duplicada como "${unique}".`);
  };

  const handleDeleteAnimation = (id: string) => {
    if (project.animacoes.length <= 1) return;
    const next = project.animacoes.filter((a) => a.id !== id);
    setIsPlaying(false);
    onUpdateAnimations(next);
    if (activeAnimation.id === id) {
      setActiveAnimId(next[0].id);
      setActiveFrameIndex(0);
      setUndoStack([]);
      setRedoStack([]);
    }
    onNotify('Animação apagada.');
  };

  const handleApplyPreset = (preset: AnimationPreset) => {
    const baseName = preset.nome.replace(/\s*\(.*?\)\s*/g, '').trim() || preset.nome;
    const unique = createUniqueName(
      baseName,
      project.animacoes.map((a) => a.nome)
    );
    const created: AnimationClip = {
      id: makeId('anim'),
      nome: unique,
      fps: preset.fps,
      loop: preset.loop,
      quadros: preset.quadros.map((q) => clonePose(q, makeId('frame'))),
    };
    setIsPlaying(false);
    onUpdateAnimations([...project.animacoes, created]);
    setActiveAnimId(created.id);
    setActiveFrameIndex(0);
    setUndoStack([]);
    setRedoStack([]);
    setMobileDrawerOpen(false);
    onNotify(`Preset aplicado em "${unique}".`);
  };

  const handleSaveAsPreset = (nome: string) => {
    const preset: AnimationPreset = {
      id: makeId('upreset'),
      nome: nome.trim(),
      descricao: `Salvo de "${project.nome}"`,
      categoria: 'base',
      customizado: true,
      fps: activeAnimation.fps,
      loop: activeAnimation.loop,
      quadros: activeAnimation.quadros.map((q) => clonePose(q, makeId('pframe'))),
    };
    onSaveCustomPreset(preset);
    onNotify(`Preset "${preset.nome}" salvo.`);
  };

  const handleFlipIKBend = (chainId: IKChainId) => {
    setIkBendFlips((prev) => {
      const def = IK_CHAINS[chainId].defaultBendSign;
      const cur = prev[chainId] ?? def;
      return {
        ...prev,
        [chainId]: cur === 1 ? -1 : 1,
      };
    });
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#0E1016]">
      {/* Coluna esquerda (desktop / tablet paisagem): Animações e Presets */}
      <aside className="hidden h-full w-72 shrink-0 border-r border-[#2A3042] bg-[#161922] lg:flex lg:flex-col xl:w-80">
        <LibraryPanel
          animations={project.animacoes}
          activeAnimationId={activeAnimation.id}
          customPresets={customPresets}
          onSelectAnimation={handleSelectAnimation}
          onCreateAnimation={handleCreateAnimation}
          onRenameAnimation={handleRenameAnimation}
          onDuplicateAnimation={handleDuplicateAnimation}
          onDeleteAnimation={handleDeleteAnimation}
          onApplyPreset={handleApplyPreset}
          onSaveAsPreset={handleSaveAsPreset}
          onDeleteCustomPreset={onDeleteCustomPreset}
        />
      </aside>

      {/* Área principal: barra superior + palco + linha de quadros */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Barra de ferramentas da Mesa */}
        <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-[#2A3042] bg-[#161922]/85 px-3 py-2">
          <div className="flex shrink-0 items-center gap-1.5">
            {/* Botão para abrir biblioteca no celular */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#2A3042] bg-[#1E2230] px-2.5 text-xs font-medium text-[#E6E9F2] lg:hidden"
            >
              <Library className="h-3.5 w-3.5 text-[#FF2EC4]" />
              <span className="max-w-[90px] truncate">{activeAnimation.nome}</span>
            </button>

            {/* Nome da animação ativa (desktop) */}
            <div className="mr-1 hidden items-center gap-1.5 text-xs lg:flex">
              <span className="font-[var(--font-display)] font-semibold text-[#E6E9F2]">
                {activeAnimation.nome}
              </span>
              <span className="text-[#9AA3B8]">·</span>
              <span className="font-[var(--font-mono)] text-[11px] text-[#9AA3B8] tabular-nums">
                {activeAnimation.quadros.length} quadros
              </span>
            </div>

            {/* Alternância FK / IK */}
            <div className="flex items-center gap-1 rounded-lg bg-[#0E1016] p-1">
              <button
                type="button"
                onClick={() => {
                  setKinematicsMode('fk');
                  setIkPanelOpen(false);
                }}
                className={`min-h-[32px] rounded-md px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  kinematicsMode === 'fk'
                    ? 'bg-[#FF2EC4] text-[#0E1016]'
                    : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                }`}
              >
                FK
              </button>
              <button
                type="button"
                onClick={() => setKinematicsMode('ik')}
                className={`min-h-[32px] rounded-md px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  kinematicsMode === 'ik'
                    ? 'bg-[#7FD4FF] text-[#0E1016]'
                    : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                }`}
              >
                IK
              </button>
            </div>

            {/* Botão rápido de direção da dobra IK */}
            {kinematicsMode === 'ik' && (
              <button
                type="button"
                onClick={() => setIkPanelOpen((v) => !v)}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  ikPanelOpen
                    ? 'border-[#7FD4FF] bg-[#7FD4FF]/15 text-[#7FD4FF]'
                    : 'border-[#2A3042] bg-[#1E2230] text-[#E6E9F2] hover:border-[#7FD4FF]/60'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dobra</span>
              </button>
            )}

            <div className="mx-0.5 h-4 w-px bg-[#2A3042]" />

            {/* Undo / Redo */}
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0 || isPlaying}
              title="Desfazer (Ctrl+Z)"
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#E6E9F2] hover:bg-[#1E2230] disabled:opacity-30"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0 || isPlaying}
              title="Refazer (Ctrl+Shift+Z)"
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#E6E9F2] hover:bg-[#1E2230] disabled:opacity-30"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          {/* Direita: pose neutra, ossos, grade, zoom */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleResetPose}
              disabled={isPlaying}
              title="Voltar este quadro à pose neutra"
              className="flex h-9 items-center gap-1 rounded-md px-2 text-xs text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2] disabled:opacity-30"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Pose neutra</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBones((v) => !v)}
              title={showBones ? 'Ocultar juntas' : 'Mostrar juntas'}
              className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                showBones
                  ? 'bg-[#1E2230] text-[#7FD4FF]'
                  : 'text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2]'
              }`}
            >
              <Bone className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              title={showGrid ? 'Ocultar grade' : 'Mostrar grade'}
              className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                showGrid
                  ? 'bg-[#1E2230] text-[#E6E9F2]'
                  : 'text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2]'
              }`}
            >
              <Grid className="h-4 w-4" />
            </button>
            <div className="mx-1 hidden h-4 w-px bg-[#2A3042] sm:block" />
            <button
              type="button"
              title="Diminuir zoom"
              onClick={() =>
                setZoom((z) => clamp(Math.round((z - 0.15) * 100) / 100, APP_CONFIG.MIN_ZOOM, APP_CONFIG.MAX_ZOOM))
              }
              className="hidden h-9 w-9 items-center justify-center rounded-md text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2] sm:flex"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="hidden min-w-[40px] text-center font-[var(--font-mono)] text-[11px] text-[#9AA3B8] tabular-nums sm:inline">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              title="Aumentar zoom"
              onClick={() =>
                setZoom((z) => clamp(Math.round((z + 0.15) * 100) / 100, APP_CONFIG.MIN_ZOOM, APP_CONFIG.MAX_ZOOM))
              }
              className="hidden h-9 w-9 items-center justify-center rounded-md text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2] sm:flex"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              title="Centralizar câmera"
              onClick={() => {
                setZoom(APP_CONFIG.DEFAULT_ZOOM);
                setResetCameraTrigger((t) => t + 1);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Faixa opcional de inversão de dobra IK */}
        {kinematicsMode === 'ik' && ikPanelOpen && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#2A3042] bg-[#13161E] px-3 py-2">
            <span className="text-[11px] text-[#9AA3B8]">
              Inverter lado da dobra:
            </span>
            {Object.values(IK_CHAINS).map((chain) => {
              const cur = ikBendFlips[chain.id] ?? chain.defaultBendSign;
              const flipped = cur !== chain.defaultBendSign;
              return (
                <button
                  key={chain.id}
                  type="button"
                  onClick={() => handleFlipIKBend(chain.id)}
                  className={`flex min-h-[32px] items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                    flipped
                      ? 'border-[#7FD4FF]/70 bg-[#7FD4FF]/15 text-[#7FD4FF]'
                      : 'border-[#2A3042] bg-[#1E2230] text-[#E6E9F2] hover:border-[#7FD4FF]/50'
                  }`}
                >
                  {chain.label}
                  <FlipHorizontal2 className="h-3 w-3" />
                </button>
              );
            })}
          </div>
        )}

        {/* Palco */}
        <div className="min-h-0 flex-1">
          <MesaCanvas
            project={project}
            displayPose={displayPose}
            editPose={currentPose}
            onionPrevPose={onionPrevPose}
            onionNextPose={onionNextPose}
            isPlaying={isPlaying}
            kinematicsMode={kinematicsMode}
            ikBendFlips={ikBendFlips}
            selectedJointId={selectedJointId}
            showGrid={showGrid}
            showBones={showBones}
            zoom={zoom}
            resetCameraTrigger={resetCameraTrigger}
            imageCache={imageCacheRef.current}
            onZoomChange={setZoom}
            onSelectJoint={setSelectedJointId}
            onDragStartUndo={pushUndoSnapshot}
            onUpdatePose={handleUpdateCurrentPose}
            onImageLoaded={() => setCacheTick((t) => t + 1)}
          />
        </div>

        {/* Linha de quadros + controles de reprodução */}
        <TimelineBar
          project={project}
          animation={activeAnimation}
          activeFrameIndex={safeFrameIndex}
          isPlaying={isPlaying}
          onionSkin={onionSkin}
          smoothPlayback={smoothPlayback}
          imageCache={imageCacheRef.current}
          cacheTick={cacheTick}
          onSelectFrame={(idx) => {
            setIsPlaying(false);
            setActiveFrameIndex(idx);
            setPlaybackFloatIdx(idx);
          }}
          onTogglePlay={handleTogglePlay}
          onToggleLoop={() =>
            updateActiveAnimation((a) => ({ ...a, loop: !a.loop }))
          }
          onChangeFps={(fps) =>
            updateActiveAnimation((a) => ({ ...a, fps }))
          }
          onToggleOnionSkin={() => setOnionSkin((v) => !v)}
          onToggleSmooth={() => setSmoothPlayback((v) => !v)}
          onAddFrame={handleAddFrame}
          onDuplicateFrame={handleDuplicateFrame}
          onDeleteFrame={handleDeleteFrame}
          onReorderFrames={handleReorderFrames}
        />
      </div>

      {/* Gaveta mobile para Animações e Presets */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="flex h-[75vh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[#2A3042] bg-[#161922]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#2A3042] px-4 py-2.5">
              <span className="font-[var(--font-display)] text-sm font-semibold text-[#E6E9F2]">
                Animações e Presets
              </span>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9AA3B8] hover:bg-[#1E2230]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <LibraryPanel
                animations={project.animacoes}
                activeAnimationId={activeAnimation.id}
                customPresets={customPresets}
                onSelectAnimation={handleSelectAnimation}
                onCreateAnimation={handleCreateAnimation}
                onRenameAnimation={handleRenameAnimation}
                onDuplicateAnimation={handleDuplicateAnimation}
                onDeleteAnimation={handleDeleteAnimation}
                onApplyPreset={handleApplyPreset}
                onSaveAsPreset={handleSaveAsPreset}
                onDeleteCustomPreset={onDeleteCustomPreset}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
