import React, { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { DEFAULT_PRESETS } from '../../core/presets';
import { AnimationClip, AnimationPreset } from '../../core/types';

interface LibraryPanelProps {
  animations: AnimationClip[];
  activeAnimationId: string;
  customPresets: AnimationPreset[];
  onSelectAnimation: (id: string) => void;
  onCreateAnimation: (nome: string) => void;
  onRenameAnimation: (id: string, nome: string) => void;
  onDuplicateAnimation: (id: string) => void;
  onDeleteAnimation: (id: string) => void;
  onApplyPreset: (preset: AnimationPreset) => void;
  onSaveAsPreset: (nome: string) => void;
  onDeleteCustomPreset: (presetId: string) => void;
}

type LibraryTab = 'animacoes' | 'presets';

export const LibraryPanel: React.FC<LibraryPanelProps> = ({
  animations,
  activeAnimationId,
  customPresets,
  onSelectAnimation,
  onCreateAnimation,
  onRenameAnimation,
  onDuplicateAnimation,
  onDeleteAnimation,
  onApplyPreset,
  onSaveAsPreset,
  onDeleteCustomPreset,
}) => {
  const [tab, setTab] = useState<LibraryTab>('animacoes');
  const [newAnimName, setNewAnimName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [presetDraftOpen, setPresetDraftOpen] = useState(false);
  const [presetDraftName, setPresetDraftName] = useState('');

  const activeAnim = animations.find((a) => a.id === activeAnimationId);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newAnimName.trim();
    if (!clean) return;
    onCreateAnimation(clean);
    setNewAnimName('');
  };

  const commitRename = (id: string) => {
    const clean = editingName.trim();
    if (clean) onRenameAnimation(id, clean);
    setEditingId(null);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = presetDraftName.trim();
    if (!clean) return;
    onSaveAsPreset(clean);
    setPresetDraftName('');
    setPresetDraftOpen(false);
    setTab('presets');
  };

  return (
    <div className="flex h-full flex-col">
      {/* Seletor Animações | Presets */}
      <div className="grid shrink-0 grid-cols-2 border-b border-[#2A3042]">
        <button
          type="button"
          onClick={() => setTab('animacoes')}
          className={`min-h-[44px] text-xs font-medium transition-colors ${
            tab === 'animacoes'
              ? 'border-b-2 border-[#FF2EC4] text-[#FFFFFF]'
              : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
          }`}
        >
          Animações ({animations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('presets')}
          className={`min-h-[44px] text-xs font-medium transition-colors ${
            tab === 'presets'
              ? 'border-b-2 border-[#7FD4FF] text-[#FFFFFF]'
              : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
          }`}
        >
          Presets ({DEFAULT_PRESETS.length + customPresets.length})
        </button>
      </div>

      {tab === 'animacoes' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Criar nova animação */}
          <form
            onSubmit={handleCreate}
            className="flex shrink-0 items-center gap-1.5 border-b border-[#2A3042] px-3 py-2.5"
          >
            <input
              type="text"
              value={newAnimName}
              onChange={(e) => setNewAnimName(e.target.value)}
              placeholder="Nova animação (ex.: golpe)…"
              className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-[#2A3042] bg-[#0E1016] px-2.5 text-xs text-[#E6E9F2] placeholder-[#9AA3B8]/60 outline-none focus:border-[#7FD4FF]"
            />
            <button
              type="submit"
              disabled={!newAnimName.trim()}
              title="Criar animação vazia"
              className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg bg-[#FF2EC4] text-[#0E1016] transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          {/* Lista de animações do personagem */}
          <div className="studio-scroll flex-1 space-y-1 overflow-y-auto px-2 py-2">
            {animations.map((anim) => {
              const isActive = anim.id === activeAnimationId;
              const isEditing = editingId === anim.id;

              return (
                <div
                  key={anim.id}
                  className={`flex min-h-[48px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-colors ${
                    isActive
                      ? 'border-[#FF2EC4]/60 bg-[#1E2230]'
                      : 'border-transparent hover:bg-[#1E2230]/60'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex flex-1 items-center gap-1">
                      <input
                        type="text"
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(anim.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="min-h-[32px] min-w-0 flex-1 rounded border border-[#7FD4FF] bg-[#0E1016] px-2 text-xs text-[#E6E9F2] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(anim.id)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#7FD4FF] text-[#0E1016]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectAnimation(anim.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div
                        className={`truncate text-xs font-medium ${
                          isActive ? 'text-white' : 'text-[#E6E9F2]'
                        }`}
                      >
                        {anim.nome}
                      </div>
                      <div className="font-[var(--font-mono)] text-[10px] text-[#9AA3B8] tabular-nums">
                        {anim.quadros.length}q · {anim.fps} FPS
                        {anim.loop ? ' · loop' : ''}
                      </div>
                    </button>
                  )}

                  {!isEditing && (
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        title="Renomear"
                        onClick={() => {
                          setEditingId(anim.id);
                          setEditingName(anim.nome);
                        }}
                        className="flex h-8 w-7 items-center justify-center rounded text-[#9AA3B8] hover:bg-[#2A3042]/70 hover:text-[#E6E9F2]"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Duplicar animação"
                        onClick={() => onDuplicateAnimation(anim.id)}
                        className="flex h-8 w-7 items-center justify-center rounded text-[#9AA3B8] hover:bg-[#2A3042]/70 hover:text-[#7FD4FF]"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      {animations.length > 1 && (
                        <button
                          type="button"
                          title="Apagar animação"
                          onClick={() => onDeleteAnimation(anim.id)}
                          className="flex h-8 w-7 items-center justify-center rounded text-[#9AA3B8] hover:bg-[#FF2EC4]/15 hover:text-[#FF2EC4]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Salvar animação atual como preset reutilizável */}
          <div className="shrink-0 border-t border-[#2A3042] p-3">
            {presetDraftOpen ? (
              <form onSubmit={handleSavePreset} className="space-y-2">
                <input
                  type="text"
                  autoFocus
                  value={presetDraftName}
                  onChange={(e) => setPresetDraftName(e.target.value)}
                  placeholder="Nome do preset…"
                  className="min-h-[36px] w-full rounded-lg border border-[#7FD4FF] bg-[#0E1016] px-2.5 text-xs text-[#E6E9F2] outline-none"
                />
                <div className="flex gap-1.5">
                  <button
                    type="submit"
                    disabled={!presetDraftName.trim()}
                    className="min-h-[34px] flex-1 rounded-lg bg-[#7FD4FF] text-xs font-semibold text-[#0E1016] disabled:opacity-40"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetDraftOpen(false)}
                    className="min-h-[34px] rounded-lg border border-[#2A3042] px-3 text-xs text-[#9AA3B8]"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPresetDraftName(activeAnim?.nome ?? 'meu preset');
                  setPresetDraftOpen(true);
                }}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#7FD4FF]/50 bg-[#7FD4FF]/10 px-3 text-xs font-medium text-[#7FD4FF] transition-colors hover:bg-[#7FD4FF]/20"
              >
                <BookmarkPlus className="h-4 w-4" />
                Salvar como preset
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="studio-scroll flex-1 space-y-4 overflow-y-auto px-3 py-3">
          {/* Seus presets salvos */}
          {customPresets.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-1 text-[11px] font-medium text-[#FF2EC4]">
                Seus presets ({customPresets.length})
              </div>
              {customPresets.map((preset) => (
                <div
                  key={preset.id}
                  className="flex items-center gap-1.5 rounded-lg border border-[#2A3042] bg-[#1E2230]/70 px-2.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onApplyPreset(preset);
                      setTab('animacoes');
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-xs font-medium text-[#E6E9F2]">
                      {preset.nome}
                    </div>
                    <div className="font-[var(--font-mono)] text-[10px] text-[#9AA3B8] tabular-nums">
                      {preset.quadros.length}q · {preset.fps} FPS
                      {preset.loop ? ' · loop' : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    title="Apagar preset"
                    onClick={() => onDeleteCustomPreset(preset.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#9AA3B8] hover:bg-[#FF2EC4]/15 hover:text-[#FF2EC4]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Os 10 presets padrão */}
          <div className="space-y-1.5">
            <div className="px-1 text-[11px] font-medium text-[#7FD4FF]">
              Presets prontos (10)
            </div>
            <p className="px-1 pb-1 text-[11px] leading-snug text-[#9AA3B8]">
              Toque para criar uma nova animação editável neste personagem.
            </p>
            {DEFAULT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onApplyPreset(preset);
                  setTab('animacoes');
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#2A3042] bg-[#13161E] px-3 py-2.5 text-left transition-colors hover:border-[#7FD4FF]/70 hover:bg-[#1E2230]"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-[#E6E9F2]">
                    {preset.nome}
                  </div>
                  <div className="mt-0.5 truncate text-[10px] text-[#9AA3B8]">
                    {preset.descricao}
                  </div>
                </div>
                <div className="shrink-0 text-right font-[var(--font-mono)] text-[10px] text-[#7FD4FF] tabular-nums">
                  <div>{preset.quadros.length}q</div>
                  <div className="text-[#9AA3B8]">{preset.fps}fps</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
