import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CharacterModal } from './components/CharacterModal';
import { TopBar } from './components/TopBar';
import { isFixedPartId } from './core/constants';
import {
  createBlankCharacter,
  createExtraElement,
  duplicateCharacter,
  duplicateExtraElement,
  loadCustomPresetsFromStorage,
  loadProjectsFromStorage,
  saveCustomPresetsToStorage,
  saveProjectsToStorage,
} from './core/storage';
import {
  AnimationClip,
  AnimationPreset,
  AppTab,
  CharacterProject,
  ExtraElementConfig,
  PartConfig,
} from './core/types';
import { ExportacaoView } from './modules/exportacao/ExportacaoView';
import { MesaView } from './modules/mesa/MesaView';
import { LayerPatch } from './modules/oficina/OficinaCanvas';
import { OficinaView } from './modules/oficina/OficinaView';

export default function App() {
  const initialData = useMemo(() => loadProjectsFromStorage(), []);
  const initialPresets = useMemo(() => loadCustomPresetsFromStorage(), []);

  const [projects, setProjects] = useState<CharacterProject[]>(initialData.projects);
  const [activeId, setActiveId] = useState<string>(initialData.activeId);
  const [customPresets, setCustomPresets] = useState<AnimationPreset[]>(initialPresets);
  const [activeTab, setActiveTab] = useState<AppTab>('oficina');
  const [modalOpen, setModalOpen] = useState(false);

  const [storageInfo, setStorageInfo] = useState({
    usedBytes: 0,
    nearLimit: false,
    error: null as string | null,
  });

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2600);
  }, []);

  // Salvamento automático de personagens em localStorage com pequeno debounce
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const res = saveProjectsToStorage(projects, activeId);
      setStorageInfo({
        usedBytes: res.usedBytes,
        nearLimit: res.nearLimit,
        error: res.ok ? null : res.error ?? 'Erro ao salvar localmente.',
      });
      if (!res.ok && res.error) {
        showToast(res.error);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [projects, activeId, showToast]);

  // Salvamento automático de presets customizados em localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const res = saveCustomPresetsToStorage(customPresets);
      if (res.ok) {
        setStorageInfo((prev) => ({
          ...prev,
          usedBytes: res.usedBytes,
          nearLimit: res.nearLimit,
        }));
      } else if (res.error) {
        showToast(res.error);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [customPresets, showToast]);

  const activeProject =
    projects.find((p) => p.id === activeId) ?? projects[0];

  const mutateActiveProject = useCallback(
    (updater: (project: CharacterProject) => CharacterProject) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeId
            ? { ...updater(p), atualizadoEm: Date.now() }
            : p
        )
      );
    },
    [activeId]
  );

  const handleUpdatePart = useCallback(
    (layerId: string, patch: LayerPatch) => {
      mutateActiveProject((p) => {
        if (isFixedPartId(layerId)) {
          const { nome: _nome, osso: _osso, ...partPatch } = patch;
          return {
            ...p,
            pecas: {
              ...p.pecas,
              [layerId]: {
                ...p.pecas[layerId],
                ...(partPatch as Partial<PartConfig>),
              },
            },
          };
        }
        const extras = p.elementosExtras ?? {};
        const target = extras[layerId];
        if (!target) return p;
        return {
          ...p,
          elementosExtras: {
            ...extras,
            [layerId]: {
              ...target,
              ...(patch as Partial<ExtraElementConfig>),
            },
          },
        };
      });
    },
    [mutateActiveProject]
  );

  const handleReorderLayers = useCallback(
    (newLayersBackToFront: string[]) => {
      mutateActiveProject((p) => ({
        ...p,
        camadas: newLayersBackToFront,
      }));
    },
    [mutateActiveProject]
  );

  const handleAddExtraElement = useCallback(() => {
    const existingNames = Object.values(activeProject.elementosExtras ?? {}).map(
      (e) => e.nome
    );
    const created = createExtraElement('elemento', existingNames, 'quadril');
    mutateActiveProject((p) => ({
      ...p,
      elementosExtras: {
        ...(p.elementosExtras ?? {}),
        [created.id]: created,
      },
      camadas: [...p.camadas, created.id],
    }));
    showToast(`Elemento "${created.nome}" adicionado.`);
    return created.id;
  }, [activeProject.elementosExtras, mutateActiveProject, showToast]);

  const handleDuplicateExtraElement = useCallback(
    (extraId: string) => {
      const extras = activeProject.elementosExtras ?? {};
      const source = extras[extraId];
      if (!source) return null;
      const existingNames = Object.values(extras).map((e) => e.nome);
      const copy = duplicateExtraElement(source, existingNames);
      mutateActiveProject((p) => {
        const idx = p.camadas.indexOf(extraId);
        const nextLayers = [...p.camadas];
        if (idx >= 0) {
          nextLayers.splice(idx + 1, 0, copy.id);
        } else {
          nextLayers.push(copy.id);
        }
        return {
          ...p,
          elementosExtras: {
            ...(p.elementosExtras ?? {}),
            [copy.id]: copy,
          },
          camadas: nextLayers,
        };
      });
      showToast(`Elemento duplicado como "${copy.nome}".`);
      return copy.id;
    },
    [activeProject.elementosExtras, mutateActiveProject, showToast]
  );

  const handleDeleteExtraElement = useCallback(
    (extraId: string) => {
      const targetName = activeProject.elementosExtras?.[extraId]?.nome;
      mutateActiveProject((p) => {
        const nextExtras = { ...(p.elementosExtras ?? {}) };
        delete nextExtras[extraId];
        return {
          ...p,
          elementosExtras: nextExtras,
          camadas: p.camadas.filter((id) => id !== extraId),
        };
      });
      if (targetName) {
        showToast(`Elemento "${targetName}" excluído.`);
      }
    },
    [activeProject.elementosExtras, mutateActiveProject, showToast]
  );

  const handleUpdateAnimations = useCallback(
    (animacoes: AnimationClip[]) => {
      mutateActiveProject((p) => ({
        ...p,
        animacoes,
      }));
    },
    [mutateActiveProject]
  );

  const handleSaveCustomPreset = useCallback((preset: AnimationPreset) => {
    setCustomPresets((prev) => [preset, ...prev]);
  }, []);

  const handleDeleteCustomPreset = useCallback(
    (presetId: string) => {
      setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
      showToast('Preset apagado.');
    },
    [showToast]
  );

  const handleUploadImage = useCallback(
    (layerId: string, file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast('Escolha um arquivo de imagem PNG transparente.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : null;
        if (!dataUrl) {
          showToast('Não foi possível ler a imagem.');
          return;
        }
        const img = new Image();
        img.onload = () => {
          handleUpdatePart(layerId, {
            imageDataUrl: dataUrl,
            imageWidth: img.naturalWidth,
            imageHeight: img.naturalHeight,
            fileName: file.name,
            visible: true,
          });
          showToast(`Imagem carregada: ${file.name}`);
        };
        img.onerror = () => {
          showToast('A imagem selecionada não pôde ser carregada.');
        };
        img.src = dataUrl;
      };
      reader.onerror = () => {
        showToast('Erro ao ler o arquivo.');
      };
      reader.readAsDataURL(file);
    },
    [handleUpdatePart, showToast]
  );

  const handleCreateCharacter = useCallback(
    (nome: string) => {
      const created = createBlankCharacter(nome);
      setProjects((prev) => [...prev, created]);
      setActiveId(created.id);
      setModalOpen(false);
      showToast(`Personagem "${created.nome}" criado.`);
    },
    [showToast]
  );

  const handleRenameCharacter = useCallback((id: string, nome: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, nome, atualizadoEm: Date.now() } : p))
    );
  }, []);

  const handleDuplicateCharacter = useCallback(
    (id: string) => {
      const target = projects.find((p) => p.id === id);
      if (!target) return;
      const copy = duplicateCharacter(target);
      setProjects((prev) => [...prev, copy]);
      setActiveId(copy.id);
      showToast(`Duplicado como "${copy.nome}".`);
    },
    [projects, showToast]
  );

  const handleDeleteCharacter = useCallback(
    (id: string) => {
      setProjects((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((p) => p.id !== id);
        if (activeId === id) {
          setActiveId(next[0].id);
        }
        return next;
      });
      showToast('Personagem excluído.');
    },
    [activeId, showToast]
  );

  const handleImportCharacter = useCallback((character: CharacterProject) => {
    setProjects((prev) => [...prev, character]);
    setActiveId(character.id);
  }, []);

  const handleImportAnimations = useCallback(
    (animations: AnimationClip[]) => {
      mutateActiveProject((p) => ({
        ...p,
        animacoes: [...p.animacoes, ...animations],
      }));
    },
    [mutateActiveProject]
  );

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0E1016] text-[#E6E9F2]">
      <TopBar
        activeTab={activeTab}
        characterName={activeProject.nome}
        onSelectTab={setActiveTab}
        onOpenCharacters={() => setModalOpen(true)}
      />

      <main className="min-h-0 flex-1 overflow-hidden">
        {activeTab === 'oficina' && (
          <OficinaView
            project={activeProject}
            onUpdatePart={handleUpdatePart}
            onReorderLayers={handleReorderLayers}
            onUploadImage={handleUploadImage}
            onAddExtraElement={handleAddExtraElement}
            onDuplicateExtraElement={handleDuplicateExtraElement}
            onDeleteExtraElement={handleDeleteExtraElement}
          />
        )}
        {activeTab === 'mesa' && (
          <MesaView
            project={activeProject}
            customPresets={customPresets}
            onUpdateAnimations={handleUpdateAnimations}
            onSaveCustomPreset={handleSaveCustomPreset}
            onDeleteCustomPreset={handleDeleteCustomPreset}
            onNotify={showToast}
          />
        )}
        {activeTab === 'exportacao' && (
          <ExportacaoView
            project={activeProject}
            allProjectNames={projects.map((p) => p.nome)}
            onImportCharacter={handleImportCharacter}
            onImportAnimations={handleImportAnimations}
            onNotify={showToast}
          />
        )}
      </main>

      <CharacterModal
        open={modalOpen}
        projects={projects}
        activeId={activeId}
        usedBytes={storageInfo.usedBytes}
        nearLimit={storageInfo.nearLimit}
        onClose={() => setModalOpen(false)}
        onSelect={(id) => {
          setActiveId(id);
          const target = projects.find((p) => p.id === id);
          if (target) showToast(`Aberto: ${target.nome}`);
        }}
        onCreate={handleCreateCharacter}
        onRename={handleRenameCharacter}
        onDuplicate={handleDuplicateCharacter}
        onDelete={handleDeleteCharacter}
      />

      {/* Aviso discreto de ação/salvamento */}
      {toast && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-[#2A3042] bg-[#1E2230] px-4 py-2 text-xs font-medium text-[#E6E9F2] shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
