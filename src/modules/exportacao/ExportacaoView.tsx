import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileArchive,
  FileJson,
  Film,
  Pause,
  Play,
  Spline,
  Upload,
} from 'lucide-react';
import { APP_CONFIG, STUDIO_COLORS } from '../../core/constants';
import { computeForwardKinematics, interpolatePoses } from '../../core/kinematics';
import { renderCharacterParts } from '../../core/renderer';
import { formatBytes } from '../../core/storage';
import { AnimationClip, CharacterProject } from '../../core/types';
import {
  analyzeCharacterJsonSize,
  buildAnimationsOnlyExportPayload,
  buildCharacterExportPayload,
  downloadJson,
  parseImportedJson,
  slugifyFileName,
} from './jsonFormat';
import {
  exportAnimationAsGif,
  exportAnimationAsPngZip,
} from './mediaExport';

interface ExportacaoViewProps {
  project: CharacterProject;
  allProjectNames: string[];
  onImportCharacter: (character: CharacterProject) => void;
  onImportAnimations: (animations: AnimationClip[]) => void;
  onNotify: (message: string) => void;
}

export const ExportacaoView: React.FC<ExportacaoViewProps> = ({
  project,
  allProjectNames,
  onImportCharacter,
  onImportAnimations,
  onNotify,
}) => {
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedAnimId, setSelectedAnimId] = useState<string>(
    () => project.animacoes[0]?.id ?? ''
  );
  const [isPlaying, setIsPlaying] = useState(true);
  const [smoothPreview, setSmoothPreview] = useState(false);
  const [previewTransparentBg, setPreviewTransparentBg] = useState(false);
  const [floatIdx, setFloatIdx] = useState(0);
  const [canvasSize, setCanvasSize] = useState({ width: 480, height: 420 });
  const [renderTick, setRenderTick] = useState(0);

  // Opções de exportação
  const [animExportScope, setAnimExportScope] = useState<'todas' | 'atual'>('todas');
  const [mediaSize, setMediaSize] = useState<number>(APP_CONFIG.DEFAULT_EXPORT_RESOLUTION);
  const [gifTransparent, setGifTransparent] = useState(true);
  const [busyTask, setBusyTask] = useState<'gif' | 'zip' | null>(null);
  const [progress, setProgress] = useState(0);

  const [importFeedback, setImportFeedback] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);

  // Mantém a animação selecionada válida ao trocar de personagem
  useEffect(() => {
    if (!project.animacoes.some((a) => a.id === selectedAnimId) && project.animacoes[0]) {
      setSelectedAnimId(project.animacoes[0].id);
      setFloatIdx(0);
    }
  }, [project.id, project.animacoes, selectedAnimId]);

  const activeAnimation = useMemo<AnimationClip>(() => {
    return project.animacoes.find((a) => a.id === selectedAnimId) ?? project.animacoes[0];
  }, [project.animacoes, selectedAnimId]);

  const sizeReport = useMemo(() => analyzeCharacterJsonSize(project), [project]);

  // Observa tamanho do contêiner da prévia
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setCanvasSize({
        width: Math.max(200, Math.round(rect.width)),
        height: Math.max(200, Math.round(rect.height)),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Loop contínuo da prévia final (independente do estado loop da animação para facilitar conferência)
  useEffect(() => {
    if (!isPlaying || activeAnimation.quadros.length <= 1) return;
    const total = activeAnimation.quadros.length;
    const fps = Math.max(1, activeAnimation.fps);
    const startTime = performance.now();
    const startPos = floatIdx;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      const next = (startPos + elapsedSec * fps) % total;
      setFloatIdx(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeAnimation.id, activeAnimation.fps, activeAnimation.quadros.length]);

  // Renderiza a prévia final 100% limpa (sem juntas, ossos, grade ou guias)
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasSize.width * dpr);
    canvas.height = Math.round(canvasSize.height * dpr);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvasSize.width, canvasSize.height);

    if (!previewTransparentBg) {
      ctx.fillStyle = STUDIO_COLORS.BG_CANVAS;
      ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);
    }

    const total = activeAnimation.quadros.length;
    const i0 = Math.floor(floatIdx) % total;
    const pose =
      smoothPreview && total > 1
        ? interpolatePoses(
            activeAnimation.quadros[i0],
            activeAnimation.quadros[(i0 + 1) % total],
            floatIdx - Math.floor(floatIdx)
          )
        : activeAnimation.quadros[i0];

    const scale = Math.min(canvasSize.width, canvasSize.height) / 360;
    ctx.translate(canvasSize.width * 0.5, canvasSize.height * 0.82);
    ctx.scale(scale, scale);

    const fk = computeForwardKinematics(pose, project.escalaBase);
    renderCharacterParts(ctx, project, fk, imageCacheRef.current, 1, () =>
      setRenderTick((t) => t + 1)
    );
    ctx.restore();
  }, [
    canvasSize,
    previewTransparentBg,
    project,
    activeAnimation,
    floatIdx,
    smoothPreview,
    renderTick,
  ]);

  const handleExportFullJson = () => {
    const payload = buildCharacterExportPayload(project);
    const fileName = `${slugifyFileName(project.nome)}_personagem.json`;
    downloadJson(payload, fileName);
    onNotify(`JSON completo baixado (${formatBytes(sizeReport.totalBytes)}).`);
  };

  const handleExportAnimationsJson = () => {
    const anims =
      animExportScope === 'todas' ? project.animacoes : [activeAnimation];
    const payload = buildAnimationsOnlyExportPayload(project, anims);
    const suffix =
      animExportScope === 'todas'
        ? 'animacoes'
        : `animacao_${slugifyFileName(activeAnimation.nome)}`;
    downloadJson(payload, `${slugifyFileName(project.nome)}_${suffix}.json`);
    onNotify(
      anims.length === 1
        ? `Animação "${anims[0].nome}" exportada em JSON.`
        : `${anims.length} animações exportadas em JSON.`
    );
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (importInputRef.current) importInputRef.current.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseImportedJson(
        text,
        allProjectNames,
        project.animacoes.map((a) => a.nome)
      );
      if (!result.ok) {
        setImportFeedback({ kind: 'error', text: result.error });
        onNotify(result.error);
        return;
      }

      if (result.kind === 'personagem') {
        onImportCharacter(result.character);
        const fixedPngs = Object.values(result.character.pecas).filter((p) => p.imageDataUrl).length;
        const extraPngs = Object.values(result.character.elementosExtras ?? {}).filter((e) => e.imageDataUrl).length;
        const extrasCount = Object.keys(result.character.elementosExtras ?? {}).length;
        const pngs = fixedPngs + extraPngs;
        const extrasLabel = extrasCount > 0 ? ` · ${extrasCount} ${extrasCount === 1 ? 'extra' : 'extras'}` : '';
        setImportFeedback({
          kind: 'ok',
          text: `Personagem "${result.character.nome}" restaurado (${pngs} PNG${extrasLabel} · ${result.character.animacoes.length} animações).`,
        });
        onNotify(`Importado: ${result.character.nome}`);
      } else {
        onImportAnimations(result.animations);
        setImportFeedback({
          kind: 'ok',
          text: `${result.animations.length} ${result.animations.length === 1 ? 'animação adicionada' : 'animações adicionadas'} a "${project.nome}".`,
        });
        onNotify(`${result.animations.length} animações importadas.`);
      }
    };
    reader.onerror = () => {
      setImportFeedback({ kind: 'error', text: 'Não foi possível ler o arquivo selecionado.' });
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleExportGif = async () => {
    if (busyTask) return;
    setBusyTask('gif');
    setProgress(0);
    try {
      await exportAnimationAsGif(project, activeAnimation, {
        size: mediaSize,
        transparent: gifTransparent,
        onProgress: setProgress,
      });
      onNotify(`GIF de "${activeAnimation.nome}" (${mediaSize}px) baixado.`);
    } catch {
      onNotify('Não foi possível gerar o GIF.');
    } finally {
      setBusyTask(null);
      setProgress(0);
    }
  };

  const handleExportZip = async () => {
    if (busyTask) return;
    setBusyTask('zip');
    setProgress(0);
    try {
      await exportAnimationAsPngZip(project, activeAnimation, {
        size: mediaSize,
        onProgress: setProgress,
      });
      onNotify(`ZIP com ${activeAnimation.quadros.length} PNGs baixado.`);
    } catch {
      onNotify('Não foi possível gerar o ZIP de PNGs.');
    } finally {
      setBusyTask(null);
      setProgress(0);
    }
  };

  const currentFrameDisplay =
    (Math.floor(floatIdx) % Math.max(1, activeAnimation.quadros.length)) + 1;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0E1016] lg:flex-row">
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* Lado esquerdo: Prévia final limpa em loop */}
      <section className="flex h-[46%] min-h-[260px] shrink-0 flex-col border-b border-[#2A3042] bg-[#0E1016] lg:h-full lg:flex-1 lg:border-r lg:border-b-0">
        {/* Barra superior da prévia */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#2A3042] bg-[#161922]/85 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <select
              aria-label="Escolher animação"
              value={activeAnimation.id}
              onChange={(e) => {
                setSelectedAnimId(e.target.value);
                setFloatIdx(0);
              }}
              className="min-h-[38px] rounded-lg border border-[#2A3042] bg-[#0E1016] px-3 text-xs font-medium text-[#E6E9F2] outline-none focus:border-[#7FD4FF]"
            >
              {project.animacoes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome} ({a.quadros.length}q · {a.fps} FPS)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#FF2EC4] px-3 text-xs font-semibold text-[#0E1016] hover:opacity-90"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pausar' : 'Tocar'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSmoothPreview((v) => !v)}
              title="Alternar prévia seca ou com interpolação suave"
              className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                smoothPreview
                  ? 'border-[#7FD4FF]/70 bg-[#7FD4FF]/15 text-[#7FD4FF]'
                  : 'border-[#2A3042] bg-[#1E2230] text-[#9AA3B8] hover:text-[#E6E9F2]'
              }`}
            >
              <Spline className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {smoothPreview ? 'Suave' : 'Seco'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-[#0E1016] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setPreviewTransparentBg(false)}
                className={`min-h-[30px] rounded-md px-2.5 font-medium transition-colors ${
                  !previewTransparentBg
                    ? 'bg-[#1E2230] text-[#E6E9F2]'
                    : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                }`}
              >
                Escuro
              </button>
              <button
                type="button"
                onClick={() => setPreviewTransparentBg(true)}
                className={`min-h-[30px] rounded-md px-2.5 font-medium transition-colors ${
                  previewTransparentBg
                    ? 'bg-[#1E2230] text-[#7FD4FF]'
                    : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                }`}
              >
                Transparente
              </button>
            </div>
            <span className="hidden font-[var(--font-mono)] text-xs text-[#9AA3B8] tabular-nums sm:inline">
              {currentFrameDisplay}/{activeAnimation.quadros.length}
            </span>
          </div>
        </div>

        {/* Canvas limpo (quadriculado opcional para ver transparência) */}
        <div
          ref={previewContainerRef}
          className={`relative min-h-0 flex-1 overflow-hidden ${
            previewTransparentBg
              ? 'bg-[repeating-conic-gradient(#1D212D_0%_25%,#13161E_0%_50%)] bg-[length:24px_24px]'
              : 'bg-[#0E1016]'
          }`}
        >
          <canvas
            ref={previewCanvasRef}
            className="block h-full w-full"
          />
          <div className="pointer-events-none absolute top-3 left-3 text-xs text-[#9AA3B8]">
            Prévia final sem juntas nem guias · {activeAnimation.fps} FPS
            {activeAnimation.loop ? ' · loop' : ' · uma vez'}
          </div>
        </div>
      </section>

      {/* Lado direito: Controles de JSON, Importação, GIF e ZIP */}
      <aside className="studio-scroll flex-1 overflow-y-auto bg-[#161922] px-5 py-5 lg:h-full lg:w-[420px] lg:flex-none xl:w-[460px]">
        <div className="space-y-6">
          {/* Seção 1: JSON do jogo */}
          <section className="space-y-3.5">
            <div>
              <h2 className="font-[var(--font-display)] text-base font-semibold text-[#E6E9F2]">
                JSON para o jogo
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#9AA3B8]">
                Receita limpa e estável com pivôs, camadas e ângulos em graus relativos ao osso pai.
              </p>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9AA3B8]">Tamanho estimado (completo)</span>
              <span
                className={`font-[var(--font-mono)] font-medium tabular-nums ${
                  sizeReport.isLarge ? 'text-[#FF2EC4]' : 'text-[#7FD4FF]'
                }`}
              >
                {formatBytes(sizeReport.totalBytes)}
              </span>
            </div>

            {sizeReport.isLarge && (
              <div className="rounded-lg border border-[#FF2EC4]/45 bg-[#FF2EC4]/10 p-3 text-xs text-[#E6E9F2]">
                <div className="flex items-center gap-2 font-medium text-[#FF2EC4]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>JSON grande por causa das imagens</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-[#E6E9F2]/85">
                  Reduza a resolução dos PNGs mais pesados na Oficina para deixar o arquivo e o navegador mais leves:
                </p>
                {sizeReport.heaviestParts.length > 0 && (
                  <div className="mt-2 space-y-0.5 font-[var(--font-mono)] text-[11px] text-[#9AA3B8] tabular-nums">
                    {sizeReport.heaviestParts.map((part) => (
                      <div key={part.partId} className="flex justify-between">
                        <span>{part.label}</span>
                        <span className="text-[#E6E9F2]">{formatBytes(part.bytes)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleExportFullJson}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#FF2EC4] px-4 text-xs font-semibold text-[#0E1016] transition-opacity hover:opacity-90"
            >
              <FileJson className="h-4 w-4" />
              Exportar personagem completo (JSON)
            </button>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9AA3B8]">Só animações (sem imagens)</span>
                <div className="flex items-center gap-1 rounded-md bg-[#0E1016] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAnimExportScope('todas')}
                    className={`rounded px-2 py-1 font-medium transition-colors ${
                      animExportScope === 'todas'
                        ? 'bg-[#1E2230] text-[#7FD4FF]'
                        : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                    }`}
                  >
                    Todas ({project.animacoes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnimExportScope('atual')}
                    className={`rounded px-2 py-1 font-medium transition-colors ${
                      animExportScope === 'atual'
                        ? 'bg-[#1E2230] text-[#7FD4FF]'
                        : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                    }`}
                  >
                    Só atual
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportAnimationsJson}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#7FD4FF]/55 bg-[#7FD4FF]/10 px-4 text-xs font-medium text-[#7FD4FF] transition-colors hover:bg-[#7FD4FF]/20"
              >
                <Download className="h-4 w-4" />
                Exportar só animações (JSON leve)
              </button>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#2A3042] bg-[#1E2230] px-4 text-xs font-medium text-[#E6E9F2] transition-colors hover:border-[#FF2EC4]/60"
              >
                <Upload className="h-4 w-4" />
                Importar JSON (personagem ou animações)
              </button>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#9AA3B8]">
                Personagem completo cria um item novo sem sobrescrever. JSON de só animações adiciona em “{project.nome}”.
              </p>

              {importFeedback && (
                <div
                  className={`mt-2.5 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                    importFeedback.kind === 'ok'
                      ? 'border-[#7FD4FF]/40 bg-[#7FD4FF]/10 text-[#E6E9F2]'
                      : 'border-[#FF2EC4]/50 bg-[#FF2EC4]/10 text-[#FF2EC4]'
                  }`}
                >
                  {importFeedback.kind === 'ok' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7FD4FF]" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{importFeedback.text}</span>
                </div>
              )}
            </div>
          </section>

          {/* Seção 2: GIF e Sequência de PNGs */}
          <section className="space-y-3.5 border-t border-[#2A3042] pt-5">
            <div>
              <h2 className="font-[var(--font-display)] text-base font-semibold text-[#E6E9F2]">
                GIF e sequência de PNGs
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#9AA3B8]">
                Exporta a animação <span className="text-[#E6E9F2]">{activeAnimation.nome}</span> ({activeAnimation.quadros.length} quadros · {activeAnimation.fps} FPS) sem juntas nem guias.
              </p>
            </div>

            {/* Escolha de resolução */}
            <div className="space-y-1.5">
              <div className="text-xs text-[#9AA3B8]">Resolução quadrada</div>
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0E1016] p-1">
                {APP_CONFIG.EXPORT_RESOLUTIONS.map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => setMediaSize(res)}
                    className={`min-h-[36px] rounded-md font-[var(--font-mono)] text-xs font-medium tabular-nums transition-colors ${
                      mediaSize === res
                        ? 'bg-[#1E2230] text-[#7FD4FF]'
                        : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                    }`}
                  >
                    {res}px
                  </button>
                ))}
              </div>
            </div>

            {/* Fundo do GIF */}
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9AA3B8]">Fundo do GIF</span>
              <div className="flex items-center gap-1 rounded-md bg-[#0E1016] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setGifTransparent(true)}
                  className={`min-h-[30px] rounded px-2.5 font-medium transition-colors ${
                    gifTransparent
                      ? 'bg-[#1E2230] text-[#7FD4FF]'
                      : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                  }`}
                >
                  Transparente
                </button>
                <button
                  type="button"
                  onClick={() => setGifTransparent(false)}
                  className={`min-h-[30px] rounded px-2.5 font-medium transition-colors ${
                    !gifTransparent
                      ? 'bg-[#1E2230] text-[#E6E9F2]'
                      : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
                  }`}
                >
                  Escuro
                </button>
              </div>
            </div>

            {busyTask && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] text-[#9AA3B8]">
                  <span>
                    {busyTask === 'gif'
                      ? 'Montando GIF animado…'
                      : 'Empacotando sequência de PNGs…'}
                  </span>
                  <span className="font-[var(--font-mono)] tabular-nums text-[#7FD4FF]">
                    {progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0E1016]">
                  <div
                    className="h-full bg-[#7FD4FF] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={busyTask !== null}
                onClick={handleExportGif}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#7FD4FF]/55 bg-[#7FD4FF]/10 px-3 text-xs font-medium text-[#7FD4FF] transition-colors hover:bg-[#7FD4FF]/20 disabled:opacity-40"
              >
                <Film className="h-4 w-4" />
                Baixar GIF
              </button>
              <button
                type="button"
                disabled={busyTask !== null}
                onClick={handleExportZip}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#2A3042] bg-[#1E2230] px-3 text-xs font-medium text-[#E6E9F2] transition-colors hover:border-[#7FD4FF]/60 disabled:opacity-40"
              >
                <FileArchive className="h-4 w-4" />
                Baixar PNGs (.zip)
              </button>
            </div>
          </section>

          {/* Seção 3: Referência rápida dos campos */}
          <section className="space-y-2 border-t border-[#2A3042] pt-5">
            <h3 className="font-[var(--font-display)] text-sm font-semibold text-[#E6E9F2]">
              Estrutura do JSON
            </h3>
            <div className="space-y-1.5 rounded-lg bg-[#0E1016] p-3 font-[var(--font-mono)] text-[11px] leading-relaxed text-[#9AA3B8]">
              <div><span className="text-[#7FD4FF]">formato</span>: "recorte2d" · <span className="text-[#7FD4FF]">versao</span>: 1</div>
              <div><span className="text-[#7FD4FF]">unidadeAngulo</span>: "graus_relativos_ao_pai"</div>
              <div><span className="text-[#7FD4FF]">personagem.camadas</span>: ordem trás → frente</div>
              <div><span className="text-[#7FD4FF]">personagem.esqueleto</span>: pai, anguloRepouso, ancoraX/Y, comprimento</div>
              <div><span className="text-[#7FD4FF]">personagem.pecas[id]</span>: imagem (base64), largura/alturaOriginal, offsetX/Y, escala, rotacaoBase, pivoX/Y, visivel</div>
              <div><span className="text-[#7FD4FF]">personagem.elementosExtras[id]</span>: nome, osso, imagem, largura/alturaOriginal, offsetX/Y, escala, rotacaoBase, pivoX/Y, visivel</div>
              <div><span className="text-[#7FD4FF]">animacoes[].quadros[]</span>: quadrilX/Y e angulos[junta]</div>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
