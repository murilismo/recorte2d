import React, { useState } from 'react';
import { Copy, Plus, Trash2, X, Check } from 'lucide-react';
import { formatBytes } from '../core/storage';
import { CharacterProject } from '../core/types';

interface CharacterModalProps {
  open: boolean;
  projects: CharacterProject[];
  activeId: string;
  usedBytes: number;
  nearLimit: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
  onCreate: (nome: string) => void;
  onRename: (id: string, nome: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

export const CharacterModal: React.FC<CharacterModalProps> = ({
  open,
  projects,
  activeId,
  usedBytes,
  nearLimit,
  onClose,
  onSelect,
  onCreate,
  onRename,
  onDuplicate,
  onDelete,
}) => {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  if (!open) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    onCreate(clean);
    setNewName('');
  };

  const commitRename = (id: string) => {
    const clean = editingName.trim();
    if (clean) {
      onRename(id, clean);
    }
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-[#2A3042] bg-[#161922] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2A3042] px-5 py-4">
          <div>
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#E6E9F2]">
              Personagens salvos
            </h2>
            <p className="font-[var(--font-mono)] text-[11px] text-[#9AA3B8] tabular-nums">
              {projects.length} {projects.length === 1 ? 'personagem' : 'personagens'} · {formatBytes(usedBytes)} no navegador
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {nearLimit && (
          <div className="border-b border-[#FF2EC4]/30 bg-[#FF2EC4]/10 px-5 py-2.5 text-xs text-[#E6E9F2]">
            Armazenamento local perto do limite. Use PNGs menores ou exclua personagens que não precisa.
          </div>
        )}

        <form
          onSubmit={handleCreate}
          className="flex items-center gap-2 border-b border-[#2A3042] px-5 py-3"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nome do novo personagem…"
            className="min-h-[40px] flex-1 rounded-lg border border-[#2A3042] bg-[#0E1016] px-3 text-sm text-[#E6E9F2] placeholder-[#9AA3B8]/60 outline-none focus:border-[#7FD4FF]"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#FF2EC4] px-3.5 text-xs font-semibold text-[#0E1016] transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            Criar
          </button>
        </form>

        <div className="studio-scroll flex-1 space-y-1.5 overflow-y-auto px-3 py-3">
          {projects.map((p) => {
            const isActive = p.id === activeId;
            const pngCount = Object.values(p.pecas).filter((part) => part.imageDataUrl).length;
            const isEditing = editingId === p.id;

            return (
              <div
                key={p.id}
                className={`flex min-h-[54px] items-center gap-2 rounded-lg border px-3 py-2 transition-colors ${
                  isActive
                    ? 'border-[#FF2EC4]/70 bg-[#1E2230]'
                    : 'border-transparent hover:bg-[#1E2230]/60'
                }`}
              >
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(p.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="min-h-[34px] flex-1 rounded border border-[#7FD4FF] bg-[#0E1016] px-2 text-xs text-[#E6E9F2] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => commitRename(p.id)}
                      className="flex h-8 w-8 items-center justify-center rounded bg-[#7FD4FF] text-[#0E1016]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(p.id);
                      onClose();
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-sm font-medium text-[#E6E9F2]">
                      {p.nome}
                    </div>
                    <div className="text-[11px] text-[#9AA3B8]">
                      {pngCount} PNG · {p.animacoes.length}{' '}
                      {p.animacoes.length === 1 ? 'animação' : 'animações'}
                      {isActive ? ' · aberto agora' : ''}
                    </div>
                  </button>
                )}

                {!isEditing && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      title="Renomear"
                      onClick={() => {
                        setEditingId(p.id);
                        setEditingName(p.nome);
                      }}
                      className="rounded px-2 py-1.5 text-[11px] text-[#9AA3B8] hover:bg-[#2A3042]/70 hover:text-[#E6E9F2]"
                    >
                      Renomear
                    </button>
                    <button
                      type="button"
                      title="Duplicar personagem"
                      onClick={() => onDuplicate(p.id)}
                      className="flex h-8 w-8 items-center justify-center rounded text-[#9AA3B8] hover:bg-[#2A3042]/70 hover:text-[#7FD4FF]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        title="Excluir personagem"
                        onClick={() => onDelete(p.id)}
                        className="flex h-8 w-8 items-center justify-center rounded text-[#9AA3B8] hover:bg-[#FF2EC4]/15 hover:text-[#FF2EC4]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
