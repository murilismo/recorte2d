import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import JSZip from 'jszip';
import { isFixedPartId, STUDIO_COLORS } from '../../core/constants';
import { computeForwardKinematics } from '../../core/kinematics';
import { renderCharacterParts } from '../../core/renderer';
import { AnimationClip, CharacterProject, PoseFrame } from '../../core/types';
import { downloadBlob, slugifyFileName } from './jsonFormat';

/** Garante que todas as imagens PNG do personagem estejam carregadas antes de renderizar */
export async function preloadProjectImages(
  project: CharacterProject
): Promise<Map<string, HTMLImageElement>> {
  const cache = new Map<string, HTMLImageElement>();
  const dataUrls = new Set<string>();

  for (const layerId of project.camadas) {
    const url = isFixedPartId(layerId)
      ? project.pecas[layerId]?.imageDataUrl
      : project.elementosExtras?.[layerId]?.imageDataUrl;
    if (url) dataUrls.add(url);
  }

  await Promise.all(
    Array.from(dataUrls).map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            cache.set(url, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        })
    )
  );

  return cache;
}

/**
 * Renderiza um único quadro limpo (sem juntas, ossos ou guias) em um canvas quadrado.
 * A linha de chão fica em 82% da altura para caber salto, queda e arma com folga.
 */
function renderCleanFrameToCanvas(
  canvas: HTMLCanvasElement,
  project: CharacterProject,
  pose: PoseFrame,
  size: number,
  transparentBg: boolean,
  imageCache: Map<string, HTMLImageElement>
): CanvasRenderingContext2D {
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (transparentBg) {
    ctx.clearRect(0, 0, size, size);
  } else {
    ctx.fillStyle = STUDIO_COLORS.BG_CANVAS;
    ctx.fillRect(0, 0, size, size);
  }

  // Escala proporcional à resolução escolhida (base confortável: 440 unidades verticais)
  const scale = size / 420;
  const centerX = size * 0.5;
  const groundY = size * 0.84;

  ctx.translate(centerX, groundY);
  ctx.scale(scale, scale);

  const fk = computeForwardKinematics(pose, project.escalaBase);
  renderCharacterParts(ctx, project, fk, imageCache, 1);
  ctx.restore();
  return ctx;
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

export async function exportAnimationAsGif(
  project: CharacterProject,
  animation: AnimationClip,
  options: {
    size: number;
    transparent: boolean;
    onProgress?: (percent: number) => void;
  }
): Promise<void> {
  const { size, transparent, onProgress } = options;
  const imageCache = await preloadProjectImages(project);
  const canvas = document.createElement('canvas');
  const encoder = GIFEncoder();
  const delayMs = Math.max(20, Math.round(1000 / Math.max(1, animation.fps)));
  const total = animation.quadros.length;

  for (let i = 0; i < total; i++) {
    const pose = animation.quadros[i];
    const ctx = renderCleanFrameToCanvas(
      canvas,
      project,
      pose,
      size,
      transparent,
      imageCache
    );
    const imgData = ctx.getImageData(0, 0, size, size).data;

    if (transparent) {
      // Quantiza reservando índice 0 para transparência pura (evita rastro entre quadros)
      const palette = quantize(imgData, 255, {
        format: 'rgba4444',
        oneBitAlpha: 128,
        clearAlpha: true,
        clearAlphaThreshold: 128,
      });

      let tIdx = palette.findIndex((c) => (c.length >= 4 ? c[3] === 0 : false));
      let indexed: Uint8Array;
      let finalPalette = palette;

      if (tIdx === -1) {
        finalPalette = [[0, 0, 0, 0], ...palette];
        const rawIdx = applyPalette(imgData, palette, 'rgba4444');
        indexed = new Uint8Array(rawIdx.length);
        for (let p = 0; p < rawIdx.length; p++) {
          const alpha = imgData[p * 4 + 3];
          indexed[p] = alpha < 128 ? 0 : rawIdx[p] + 1;
        }
        tIdx = 0;
      } else {
        indexed = applyPalette(imgData, finalPalette, 'rgba4444');
        for (let p = 0; p < indexed.length; p++) {
          if (imgData[p * 4 + 3] < 128) {
            indexed[p] = tIdx;
          }
        }
      }

      encoder.writeFrame(indexed, size, size, {
        palette: finalPalette,
        delay: delayMs,
        repeat: animation.loop ? 0 : -1,
        transparent: true,
        transparentIndex: tIdx,
        dispose: 2, // Limpa quadro anterior para não manchar
        first: i === 0,
      });
    } else {
      const palette = quantize(imgData, 256, { format: 'rgb565' });
      const indexed = applyPalette(imgData, palette, 'rgb565');
      encoder.writeFrame(indexed, size, size, {
        palette,
        delay: delayMs,
        repeat: animation.loop ? 0 : -1,
        dispose: 1,
        first: i === 0,
      });
    }

    if (onProgress) onProgress(Math.round(((i + 1) / total) * 100));
    await yieldFrame();
  }

  encoder.finish();
  const bytes = encoder.bytes();
  // Copia para um ArrayBuffer padrão para compatibilidade estrita com BlobPart no TS 5.9+ / TS 7
  const standardCopy = new Uint8Array(bytes.byteLength);
  standardCopy.set(bytes);
  const blob = new Blob([standardCopy], { type: 'image/gif' });
  const fileName = `${slugifyFileName(project.nome)}_${slugifyFileName(animation.nome)}_${size}px.gif`;
  downloadBlob(blob, fileName);
}

export async function exportAnimationAsPngZip(
  project: CharacterProject,
  animation: AnimationClip,
  options: {
    size: number;
    onProgress?: (percent: number) => void;
  }
): Promise<void> {
  const { size, onProgress } = options;
  const imageCache = await preloadProjectImages(project);
  const canvas = document.createElement('canvas');
  const zip = new JSZip();
  const animSlug = slugifyFileName(animation.nome);
  const charSlug = slugifyFileName(project.nome);
  const total = animation.quadros.length;
  const padWidth = Math.max(3, String(total).length);

  for (let i = 0; i < total; i++) {
    renderCleanFrameToCanvas(
      canvas,
      project,
      animation.quadros[i],
      size,
      true,
      imageCache
    );
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (pngBlob) {
      const frameNum = String(i + 1).padStart(padWidth, '0');
      zip.file(`${animSlug}_${frameNum}.png`, pngBlob);
    }
    if (onProgress) onProgress(Math.round(((i + 1) / total) * 90));
    await yieldFrame();
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  if (onProgress) onProgress(100);
  downloadBlob(zipBlob, `${charSlug}_${animSlug}_${size}px_pngs.zip`);
}
