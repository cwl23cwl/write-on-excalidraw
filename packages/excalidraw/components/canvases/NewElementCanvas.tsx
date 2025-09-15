import { useEffect, useRef } from "react";

import type { NonDeletedSceneElementsMap } from "@excalidraw/element/types";

import { isRenderThrottlingEnabled } from "../../reactUtils";
import { renderNewElementScene } from "../../renderer/renderNewElementScene";

import type {
  RenderableElementsMap,
  StaticCanvasRenderConfig,
} from "../../scene/types";
import type { AppState } from "../../types";
import type { RoughCanvas } from "roughjs/bin/canvas";

interface NewElementCanvasProps {
  appState: AppState;
  elementsMap: RenderableElementsMap;
  allElementsMap: NonDeletedSceneElementsMap;
  scale: number;
  rc: RoughCanvas;
  renderConfig: StaticCanvasRenderConfig;
}

let __warnedNewElementCanvasCap = false;
let __warnedNewElementCanvasNonCanonical = false;
const PAGE_WIDTH = 1200;
const PAGE_HEIGHT = 2200;
const MAX_ATTR_WIDTH = 16384;
const MAX_ATTR_HEIGHT = 32768;

const NewElementCanvas = (props: NewElementCanvasProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Backing-store sizing only; CSS sizing comes from container
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const logicalW = PAGE_WIDTH;
    const logicalH = PAGE_HEIGHT;
    if (
      (props.appState.width !== undefined && props.appState.width !== PAGE_WIDTH) ||
      (props.appState.height !== undefined && props.appState.height !== PAGE_HEIGHT)
    ) {
      if (!__warnedNewElementCanvasNonCanonical && (typeof window !== "undefined")) {
        __warnedNewElementCanvasNonCanonical = true;
        // eslint-disable-next-line no-console
        console.warn(
          "NewElementCanvas: appState.width/height differ from page constants (1200x2200); using fixed constants to avoid layout inflation.",
        );
      }
    }

    const applySize = () => {
      const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));
      let physicalW = Math.round(logicalW * dpr);
      let physicalH = Math.round(logicalH * dpr);
      if (physicalW > MAX_ATTR_WIDTH || physicalH > MAX_ATTR_HEIGHT) {
        if (!__warnedNewElementCanvasCap && (typeof window !== "undefined")) {
          __warnedNewElementCanvasCap = true;
          // eslint-disable-next-line no-console
          console.warn(
            `NewElementCanvas: backing-store size capped (requested ${physicalW}x${physicalH}, caps ${MAX_ATTR_WIDTH}x${MAX_ATTR_HEIGHT}).`,
          );
        }
        physicalW = Math.min(physicalW, MAX_ATTR_WIDTH);
        physicalH = Math.min(physicalH, MAX_ATTR_HEIGHT);
      }
      if (canvas.width !== physicalW) canvas.width = physicalW;
      if (canvas.height !== physicalH) canvas.height = physicalH;
    };

    applySize();
    const onResize = () => applySize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [canvasRef, props.scale]);
  useEffect(() => {
    if (!canvasRef.current) {
      return;
    }
    renderNewElementScene(
      {
        canvas: canvasRef.current,
        scale: props.scale,
        newElement: props.appState.newElement,
        elementsMap: props.elementsMap,
        allElementsMap: props.allElementsMap,
        rc: props.rc,
        renderConfig: props.renderConfig,
        appState: props.appState,
      },
      isRenderThrottlingEnabled(),
    );
  });

  return (
    <canvas
      className="excalidraw__canvas"
      // CSS size controlled via container/styles; no inline width/height here
      ref={canvasRef}
    />
  );
};

export default NewElementCanvas;
