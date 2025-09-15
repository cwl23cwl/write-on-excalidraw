import React, { useEffect, useRef } from "react";

import { isShallowEqual } from "@excalidraw/common";

import type {
  NonDeletedExcalidrawElement,
  NonDeletedSceneElementsMap,
} from "@excalidraw/element/types";

import { isRenderThrottlingEnabled } from "../../reactUtils";
import { renderStaticScene } from "../../renderer/staticScene";

import type {
  RenderableElementsMap,
  StaticCanvasRenderConfig,
} from "../../scene/types";
import type { AppState, StaticCanvasAppState } from "../../types";
import type { RoughCanvas } from "roughjs/bin/canvas";

type StaticCanvasProps = {
  canvas: HTMLCanvasElement;
  rc: RoughCanvas;
  elementsMap: RenderableElementsMap;
  allElementsMap: NonDeletedSceneElementsMap;
  visibleElements: readonly NonDeletedExcalidrawElement[];
  sceneNonce: number | undefined;
  selectionNonce: number | undefined;
  scale: number;
  appState: StaticCanvasAppState;
  renderConfig: StaticCanvasRenderConfig;
};

// One-time warning flags to avoid log spam
let __warnedStaticCanvasCap = false;
let __warnedStaticCanvasNonCanonical = false;

const PAGE_WIDTH = 1200;
const PAGE_HEIGHT = 2200;
const MAX_ATTR_WIDTH = 16384; // safe per-axis cap
const MAX_ATTR_HEIGHT = 32768; // allow taller height

const StaticCanvas = (props: StaticCanvasProps) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const isComponentMounted = useRef(false);

  // Size backing store from fixed page size and DPR; never touch CSS size here
  useEffect(() => {
    const canvas = props.canvas;
    if (!canvas) return;

    // Prefer fixed page constants; warn if appState diverges (integration issue)
    const logicalW = PAGE_WIDTH;
    const logicalH = PAGE_HEIGHT;
    if (
      (props.appState.width !== undefined && props.appState.width !== PAGE_WIDTH) ||
      (props.appState.height !== undefined && props.appState.height !== PAGE_HEIGHT)
    ) {
      if (!__warnedStaticCanvasNonCanonical && (typeof window !== "undefined")) {
        __warnedStaticCanvasNonCanonical = true;
        // eslint-disable-next-line no-console
        console.warn(
          "StaticCanvas: appState.width/height differ from page constants (1200x2200); using fixed constants to avoid layout inflation.",
        );
      }
    }

    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));

    let physicalW = Math.round(logicalW * dpr);
    let physicalH = Math.round(logicalH * dpr);

    if (physicalW > MAX_ATTR_WIDTH || physicalH > MAX_ATTR_HEIGHT) {
      if (!__warnedStaticCanvasCap && (typeof window !== "undefined")) {
        __warnedStaticCanvasCap = true;
        // eslint-disable-next-line no-console
        console.warn(
          `StaticCanvas: backing-store size capped (requested ${physicalW}x${physicalH}, caps ${MAX_ATTR_WIDTH}x${MAX_ATTR_HEIGHT}).`,
        );
      }
      physicalW = Math.min(physicalW, MAX_ATTR_WIDTH);
      physicalH = Math.min(physicalH, MAX_ATTR_HEIGHT);
    }

    if (canvas.width !== physicalW) canvas.width = physicalW;
    if (canvas.height !== physicalH) canvas.height = physicalH;

    // Optional: respond to DPR changes at runtime (some systems change DPR on zoom)
    const handleResize = () => {
      const d = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));
      let w = Math.round(logicalW * d);
      let h = Math.round(logicalH * d);
      if (w > MAX_ATTR_WIDTH || h > MAX_ATTR_HEIGHT) {
        if (!__warnedStaticCanvasCap && (typeof window !== "undefined")) {
          __warnedStaticCanvasCap = true;
          // eslint-disable-next-line no-console
          console.warn(
            `StaticCanvas: backing-store size capped (requested ${w}x${h}, caps ${MAX_ATTR_WIDTH}x${MAX_ATTR_HEIGHT}).`,
          );
        }
        w = Math.min(w, MAX_ATTR_WIDTH);
        h = Math.min(h, MAX_ATTR_HEIGHT);
      }
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    };
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, [props.canvas, props.scale]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) {
      return;
    }

    const canvas = props.canvas;

    if (!isComponentMounted.current) {
      isComponentMounted.current = true;

      wrapper.replaceChildren(canvas);
      canvas.classList.add("excalidraw__canvas", "static");
    }

    renderStaticScene(
      {
        canvas,
        rc: props.rc,
        scale: props.scale,
        elementsMap: props.elementsMap,
        allElementsMap: props.allElementsMap,
        visibleElements: props.visibleElements,
        appState: props.appState,
        renderConfig: props.renderConfig,
      },
      isRenderThrottlingEnabled(),
    );
  });

  return <div className="excalidraw__canvas-wrapper" ref={wrapperRef} />;
};

const getRelevantAppStateProps = (appState: AppState): StaticCanvasAppState => {
  const relevantAppStateProps = {
    zoom: appState.zoom,
    scrollX: appState.scrollX,
    scrollY: appState.scrollY,
    width: appState.width,
    height: appState.height,
    viewModeEnabled: appState.viewModeEnabled,
    openDialog: appState.openDialog,
    hoveredElementIds: appState.hoveredElementIds,
    offsetLeft: appState.offsetLeft,
    offsetTop: appState.offsetTop,
    theme: appState.theme,
    shouldCacheIgnoreZoom: appState.shouldCacheIgnoreZoom,
    viewBackgroundColor: appState.viewBackgroundColor,
    exportScale: appState.exportScale,
    selectedElementsAreBeingDragged: appState.selectedElementsAreBeingDragged,
    gridSize: appState.gridSize,
    gridStep: appState.gridStep,
    frameRendering: appState.frameRendering,
    selectedElementIds: appState.selectedElementIds,
    frameToHighlight: appState.frameToHighlight,
    editingGroupId: appState.editingGroupId,
    currentHoveredFontFamily: appState.currentHoveredFontFamily,
    croppingElementId: appState.croppingElementId,
  };

  return relevantAppStateProps;
};

const areEqual = (
  prevProps: StaticCanvasProps,
  nextProps: StaticCanvasProps,
) => {
  if (
    prevProps.sceneNonce !== nextProps.sceneNonce ||
    prevProps.scale !== nextProps.scale ||
    // we need to memoize on elementsMap because they may have renewed
    // even if sceneNonce didn't change (e.g. we filter elements out based
    // on appState)
    prevProps.elementsMap !== nextProps.elementsMap ||
    prevProps.visibleElements !== nextProps.visibleElements
  ) {
    return false;
  }

  return (
    isShallowEqual(
      // asserting AppState because we're being passed the whole AppState
      // but resolve to only the StaticCanvas-relevant props
      getRelevantAppStateProps(prevProps.appState as AppState),
      getRelevantAppStateProps(nextProps.appState as AppState),
    ) && isShallowEqual(prevProps.renderConfig, nextProps.renderConfig)
  );
};

export default React.memo(StaticCanvas, areEqual);
