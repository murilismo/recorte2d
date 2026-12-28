import React, { useEffect, useState } from 'react';
import {
  Bone,
  Crosshair,
  Grid,
  Maximize2,
  Move,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { APP_CONFIG, IK_CHAINS, isFixedPartId } from '../../core/constants';
import { clamp, createNeutralPose } from '../../core/kinematics';
import {
  CharacterProject,
  IKChainId,
  JointId,
  KinematicsMode,
  OficinaTool,
  PoseFrame,
} from '../../core/types';
import { LayerPatch, OficinaCanvas } from './OficinaCanvas';
import { PartInspector } from './PartInspector';
import { PartsLayerPanel } from './PartsLayerPanel';

interface OficinaViewProps {
  project: CharacterProject;
  onUpdatePart: (layerId: string, patch: LayerPatch) => void;
  onReorderLayers: (newLayersBackToFront: string[]) => void;
  onUploadImage: (layerId: string, file: File) => void;
  onAddExtraElement: () => string;
  onDuplicateExtraElement: (extraId: string) => string | null;
  onDeleteExtraElement: (extraId: string) => void;
}

type MobileTab = 'pecas' | 'ajustes';

export const OficinaView: React.FC<OficinaViewProps> = ({
  project,
  onUpdatePart,
  onReorderLayers,
  onUploadImage,
  onAddExtraElement,
  onDuplicateExtraElement,
  onDeleteExtraElement,
}) => {
  const [tool, setTool] = useState<OficinaTool>('ajustar');
  const [selectedPartId, setSelectedPartId] = useState<string>('torso');
  const [selectedJointId, setSelectedJointId] = useState<JointId | null>(null);
  const [kinematicsMode, setKinematicsMode] = useState<KinematicsMode>('fk');
  const [ikBendFlips, setIkBendFlips] = useState<Partial<Record<IKChainId, 1 | -1>>>({});
  const [pose, setPose] = useState<PoseFrame>(() => createNeutralPose('oficina-teste'));
  const [showGrid, setShowGrid] = useState(true);
  const [showBones, setShowBones] = useState(true);
  const [zoom, setZoom] = useState<number>(APP_CONFIG.DEFAULT_ZOOM);
  const [resetCameraTrigger, setResetCameraTrigger] = useState(0);
  const [mobileTab, setMobileTab] = useState<MobileTab>('pecas');

  const handleSelectTool = (nextTool: OficinaTool) => {
    setTool(nextTool);
    if (nextTool === 'testar') {
      setShowBones(true);
    }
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

  const handleUpdateJointAngle = (jointId: JointId, deg: number) => {
    setPose((prev) => ({
      ...prev,
      angulos: {
        ...prev.angulos,
        [jointId]: deg,
      },
    }));
  };

  const handleResetPose = () => {
    setPose(createNeutralPose('oficina-teste'));
    setSelectedJointId(null);
  };

  // Garante seleção válida ao trocar de personagem ou excluir elemento extra
  useEffect(() => {
    const exists = isFixedPartId(selectedPartId)
      ? Boolean(project.pecas[selectedPartId])
      : Boolean(project.elementosExtras?.[selectedPartId]);
    if (!exists) {
      setSelectedPartId('torso');
    }
  }, [project.id, project.pecas, project.elementosExtras, selectedPartId]);

  const handleAddExtra = () => {
    const newId = onAddExtraElement();
    setSelectedPartId(newId);
    if (tool === 'testar') setTool('ajustar');
    setMobileTab('ajustes');
  };

  const handleDuplicateExtra = (extraId: string) => {
    const newId = onDuplicateExtraElement(extraId);
    if (newId) {
      setSelectedPartId(newId);
      if (tool === 'testar') setTool('ajustar');
      setMobileTab('ajustes');
    }
  };

  const handleDeleteExtra = (extraId: string) => {
    onDeleteExtraElement(extraId);
    setSelectedPartId('torso');
  };

  const selectedConfig = isFixedPartId(selectedPartId)
    ? project.pecas[selectedPartId]
    : project.elementosExtras?.[selectedPartId] ?? project.pecas.torso;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden lg:flex-row">
      {/* Coluna esquerda (desktop / tablet paisagem): Peças e Camadas */}
      <aside className="hidden h-full w-72 shrink-0 border-r border-[#2A3042] bg-[#161922] lg:flex lg:flex-col xl:w-80">
        <PartsLayerPanel
          project={project}
          selectedPartId={selectedPartId}
          onSelectPart={(id) => {
            setSelectedPartId(id);
            if (tool === 'testar') setTool('ajustar');
          }}
          onReorderLayers={onReorderLayers}
          onUpdatePart={onUpdatePart}
          onUploadImage={onUploadImage}
          onAddExtraElement={handleAddExtra}
        />
      </aside>

      {/* Palco central */}
      <section className="relative flex min-h-0 flex-1 flex-col bg-[#0E1016]">
        {/* Barra de ferramentas do palco */}
        <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-[#2A3042] bg-[#161922]/85 px-3 py-2">
          {/* Modos principais da Oficina */}
          <div className="flex shrink-0 items-center gap-1 rounded-lg bg-[#0E1016] p-1">
            <button
              type="button"
              onClick={() => handleSelectTool('ajustar')}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                tool === 'ajustar'
                  ? 'bg-[#1E2230] text-[#7FD4FF]'
                  : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
              }`}
            >
              <Move className="h-3.5 w-3.5" />
              Ajustar peça
            </button>
            <button
              type="button"
              onClick={() => handleSelectTool('pivo')}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                tool === 'pivo'
                  ? 'bg-[#FF2EC4] text-[#0E1016]'
                  : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              Marcar pivô
            </button>
            <button
              type="button"
              onClick={() => handleSelectTool('testar')}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                tool === 'testar'
                  ? 'bg-[#7FD4FF] text-[#0E1016]'
                  : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
              }`}
            >
              <Bone className="h-3.5 w-3.5" />
              Testar articulação
            </button>
          </div>

          {/* Atalhos FK/IK quando em modo Testar */}
          {tool === 'testar' && (
            <div className="flex shrink-0 items-center gap-1 rounded-lg bg-[#0E1016] p-1">
              <button
                type="button"
                onClick={() => setKinematicsMode('fk')}
                className={`min-h-[34px] rounded-md px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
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
                className={`min-h-[34px] rounded-md px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  kinematicsMode === 'ik'
                    ? 'bg-[#7FD4FF] text-[#0E1016]'
                    : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                }`}
              >
                IK
              </button>
            </div>
          )}

          {/* Controles de visualização e zoom */}
          <div className="flex shrink-0 items-center gap-1">
            {tool === 'testar' && (
              <button
                type="button"
                title="Voltar à pose neutra"
                onClick={handleResetPose}
                className="flex h-9 items-center gap-1 rounded-md px-2 text-xs text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Pose neutra</span>
              </button>
            )}
            <button
              type="button"
              title={showBones ? 'Ocultar esqueleto' : 'Mostrar esqueleto'}
              onClick={() => setShowBones((v) => !v)}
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
              title={showGrid ? 'Ocultar grade' : 'Mostrar grade'}
              onClick={() => setShowGrid((v) => !v)}
              className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                showGrid
                  ? 'bg-[#1E2230] text-[#E6E9F2]'
                  : 'text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2]'
              }`}
            >
              <Grid className="h-4 w-4" />
            </button>
            <div className="mx-1 h-4 w-px bg-[#2A3042]" />
            <button
              type="button"
              title="Diminuir zoom"
              onClick={() =>
                setZoom((z) => clamp(Math.round((z - 0.15) * 100) / 100, APP_CONFIG.MIN_ZOOM, APP_CONFIG.MAX_ZOOM))
              }
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2]"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="min-w-[42px] text-center font-[var(--font-mono)] text-[11px] text-[#9AA3B8] tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              title="Aumentar zoom"
              onClick={() =>
                setZoom((z) => clamp(Math.round((z + 0.15) * 100) / 100, APP_CONFIG.MIN_ZOOM, APP_CONFIG.MAX_ZOOM))
              }
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B8] hover:bg-[#1E2230] hover:text-[#E6E9F2]"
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

        {/* Canvas principal */}
        <div className="min-h-0 flex-1">
          <OficinaCanvas
            project={project}
            pose={pose}
            tool={tool}
            selectedPartId={selectedPartId}
            selectedJointId={selectedJointId}
            kinematicsMode={kinematicsMode}
            ikBendFlips={ikBendFlips}
            showGrid={showGrid}
            showBones={showBones}
            zoom={zoom}
            resetCameraTrigger={resetCameraTrigger}
            onZoomChange={setZoom}
            onSelectPart={(id) => setSelectedPartId(id)}
            onSelectJoint={setSelectedJointId}
            onUpdatePart={onUpdatePart}
            onUpdatePose={setPose}
          />
        </div>
      </section>

      {/* Coluna direita (desktop / tablet paisagem): Inspetor */}
      <aside className="hidden h-full w-64 shrink-0 border-l border-[#2A3042] bg-[#161922] lg:flex lg:flex-col xl:w-72">
        {selectedConfig && (
          <PartInspector
            tool={tool}
            partConfig={selectedConfig}
            selectedPartId={selectedPartId}
            pose={pose}
            selectedJointId={selectedJointId}
            kinematicsMode={kinematicsMode}
            ikBendFlips={ikBendFlips}
            onUpdatePart={onUpdatePart}
            onUploadImage={onUploadImage}
            onSelectTool={handleSelectTool}
            onChangeKinematics={setKinematicsMode}
            onFlipIKBend={handleFlipIKBend}
            onResetPose={handleResetPose}
            onUpdateJointAngle={handleUpdateJointAngle}
            onDuplicateExtra={handleDuplicateExtra}
            onDeleteExtra={handleDeleteExtra}
          />
        )}
      </aside>

      {/* Painel inferior retrátil para celular (< lg) */}
      <div className="flex h-[38%] min-h-[210px] shrink-0 flex-col border-t border-[#2A3042] bg-[#161922] lg:hidden">
        <div className="grid shrink-0 grid-cols-2 border-b border-[#2A3042]">
          <button
            type="button"
            onClick={() => setMobileTab('pecas')}
            className={`min-h-[42px] text-xs font-medium transition-colors ${
              mobileTab === 'pecas'
                ? 'border-b-2 border-[#FF2EC4] text-[#FFFFFF]'
                : 'text-[#9AA3B8]'
            }`}
          >
            Peças e Camadas
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('ajustes')}
            className={`min-h-[42px] text-xs font-medium transition-colors ${
              mobileTab === 'ajustes'
                ? 'border-b-2 border-[#FF2EC4] text-[#FFFFFF]'
                : 'text-[#9AA3B8]'
            }`}
          >
            {tool === 'testar' ? 'Articulação' : 'Ajustar Peça'}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          {mobileTab === 'pecas' ? (
            <PartsLayerPanel
              project={project}
              selectedPartId={selectedPartId}
              onSelectPart={(id) => {
                setSelectedPartId(id);
                if (tool === 'testar') setTool('ajustar');
              }}
              onReorderLayers={onReorderLayers}
              onUpdatePart={onUpdatePart}
              onUploadImage={onUploadImage}
              onAddExtraElement={handleAddExtra}
            />
          ) : (
            selectedConfig && (
              <PartInspector
                tool={tool}
                partConfig={selectedConfig}
                selectedPartId={selectedPartId}
                pose={pose}
                selectedJointId={selectedJointId}
                kinematicsMode={kinematicsMode}
                ikBendFlips={ikBendFlips}
                onUpdatePart={onUpdatePart}
                onUploadImage={onUploadImage}
                onSelectTool={handleSelectTool}
                onChangeKinematics={setKinematicsMode}
                onFlipIKBend={handleFlipIKBend}
                onResetPose={handleResetPose}
                onUpdateJointAngle={handleUpdateJointAngle}
                onDuplicateExtra={handleDuplicateExtra}
                onDeleteExtra={handleDeleteExtra}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
};
