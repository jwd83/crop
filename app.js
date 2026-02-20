const fileInput = document.getElementById("fileInput");
const modeRect = document.getElementById("modeRect");
const modeSquare = document.getElementById("modeSquare");
const downloadBtn = document.getElementById("downloadBtn");
const copyBtn = document.getElementById("copyBtn");
const dropZone = document.getElementById("dropZone");
const imageCanvas = document.getElementById("imageCanvas");
const previewCanvas = document.getElementById("previewCanvas");
const originalDimsEl = document.getElementById("originalDims");
const cropDimsEl = document.getElementById("cropDims");
const previewDimsEl = document.getElementById("previewDims");
const statusEl = document.getElementById("status");
const hintEl = document.querySelector(".hint");

const ctx = imageCanvas.getContext("2d");
const previewCtx = previewCanvas.getContext("2d");

const state = {
  image: null,
  mode: "rectangle",
  dragging: false,
  dragStart: null,
  selection: null,
  drawX: 0,
  drawY: 0,
  drawW: 0,
  drawH: 0,
};

function setStatus(message) {
  statusEl.textContent = message;
}

function formatDims(width, height) {
  return `${width} x ${height} px`;
}

function setMode(mode) {
  state.mode = mode;
  modeRect.classList.toggle("active", mode === "rectangle");
  modeSquare.classList.toggle("active", mode === "square");
  drawScene();
}

function getPointerPosition(evt) {
  const rect = imageCanvas.getBoundingClientRect();
  const scaleX = imageCanvas.width / rect.width;
  const scaleY = imageCanvas.height / rect.height;
  return {
    x: (evt.clientX - rect.left) * scaleX,
    y: (evt.clientY - rect.top) * scaleY,
  };
}

function clampToImage(point) {
  return {
    x: Math.min(Math.max(point.x, state.drawX), state.drawX + state.drawW),
    y: Math.min(Math.max(point.y, state.drawY), state.drawY + state.drawH),
  };
}

function normalizeRect(a, b) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}

function updateSelection(currentPoint) {
  const start = state.dragStart;
  const end = clampToImage(currentPoint);

  if (state.mode === "square") {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const side = Math.min(Math.abs(dx), Math.abs(dy));
    const sx = dx < 0 ? -1 : 1;
    const sy = dy < 0 ? -1 : 1;
    const squareEnd = { x: start.x + side * sx, y: start.y + side * sy };
    state.selection = normalizeRect(start, squareEnd);
    return;
  }

  state.selection = normalizeRect(start, end);
}

function hasValidSelection() {
  return !!state.selection && state.selection.w > 1 && state.selection.h > 1;
}

function getSelectionPixelSize() {
  if (!state.image || !state.selection) {
    return null;
  }
  return {
    w: Math.max(0, Math.round((state.selection.w / state.drawW) * state.image.width)),
    h: Math.max(0, Math.round((state.selection.h / state.drawH) * state.image.height)),
  };
}

function updateDimensionLabels() {
  if (!state.image) {
    originalDimsEl.textContent = "Original: -";
    cropDimsEl.textContent = "Crop: -";
    previewDimsEl.textContent = "Preview: -";
    return;
  }

  originalDimsEl.textContent = `Original: ${formatDims(
    state.image.width,
    state.image.height
  )}`;

  const cropSize = getSelectionPixelSize();
  if (!cropSize || cropSize.w < 1 || cropSize.h < 1) {
    cropDimsEl.textContent = "Crop: -";
    previewDimsEl.textContent = "Preview: -";
    return;
  }

  const dimsText = formatDims(cropSize.w, cropSize.h);
  cropDimsEl.textContent = `Crop: ${dimsText}`;
  previewDimsEl.textContent = `Preview: ${dimsText}`;
}

function toggleActionButtons() {
  const active = !!state.image && hasValidSelection();
  downloadBtn.disabled = !active;
  copyBtn.disabled = !active;
}

function drawCheckerboard(targetCtx, x, y, w, h, size = 10) {
  targetCtx.save();
  targetCtx.fillStyle = "#f4f4f4";
  targetCtx.fillRect(x, y, w, h);
  targetCtx.fillStyle = "#e4e4e4";
  for (let row = 0; row < h / size; row += 1) {
    for (let col = row % 2; col < w / size; col += 2) {
      targetCtx.fillRect(x + col * size, y + row * size, size, size);
    }
  }
  targetCtx.restore();
}

function drawPreview() {
  previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
  drawCheckerboard(previewCtx, 0, 0, previewCanvas.width, previewCanvas.height);

  if (!state.image || !hasValidSelection()) {
    return;
  }

  const source = getSourceCropRect();
  const scale = Math.min(
    previewCanvas.width / source.sw,
    previewCanvas.height / source.sh
  );
  const w = source.sw * scale;
  const h = source.sh * scale;
  const x = (previewCanvas.width - w) / 2;
  const y = (previewCanvas.height - h) / 2;

  previewCtx.drawImage(
    state.image,
    source.sx,
    source.sy,
    source.sw,
    source.sh,
    x,
    y,
    w,
    h
  );
}

function drawScene() {
  ctx.clearRect(0, 0, imageCanvas.width, imageCanvas.height);

  if (!state.image) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, imageCanvas.width, imageCanvas.height);
    drawPreview();
    toggleActionButtons();
    updateDimensionLabels();
    return;
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, imageCanvas.width, imageCanvas.height);
  ctx.drawImage(state.image, state.drawX, state.drawY, state.drawW, state.drawH);

  if (hasValidSelection()) {
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillRect(state.drawX, state.drawY, state.drawW, state.drawH);
    ctx.clearRect(
      state.selection.x,
      state.selection.y,
      state.selection.w,
      state.selection.h
    );

    ctx.drawImage(
      state.image,
      ...Object.values(getSourceCropRect()),
      state.selection.x,
      state.selection.y,
      state.selection.w,
      state.selection.h
    );
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "#00b2ff";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(
      state.selection.x,
      state.selection.y,
      state.selection.w,
      state.selection.h
    );
    ctx.restore();
  }

  drawPreview();
  toggleActionButtons();
  updateDimensionLabels();
}

function fitImageToCanvas(img) {
  const maxW = imageCanvas.width;
  const maxH = imageCanvas.height;
  const scale = Math.min(maxW / img.width, maxH / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  state.drawW = drawW;
  state.drawH = drawH;
  state.drawX = (maxW - drawW) / 2;
  state.drawY = (maxH - drawH) / 2;
}

function loadImageFromFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    setStatus("Please provide an image file.");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      state.image = img;
      state.selection = null;
      fitImageToCanvas(img);
      hintEl.style.display = "none";
      setStatus("Image loaded. Drag on the canvas to crop.");
      drawScene();
    };
    img.onerror = () => setStatus("Could not decode image.");
    img.src = reader.result;
  };
  reader.onerror = () => setStatus("Could not read file.");
  reader.readAsDataURL(file);
}

function getSourceCropRect() {
  const sx = ((state.selection.x - state.drawX) / state.drawW) * state.image.width;
  const sy = ((state.selection.y - state.drawY) / state.drawH) * state.image.height;
  const sw = (state.selection.w / state.drawW) * state.image.width;
  const sh = (state.selection.h / state.drawH) * state.image.height;
  return {
    sx: Math.max(0, Math.round(sx)),
    sy: Math.max(0, Math.round(sy)),
    sw: Math.max(1, Math.round(sw)),
    sh: Math.max(1, Math.round(sh)),
  };
}

function buildCropCanvas() {
  if (!state.image || !hasValidSelection()) {
    return null;
  }

  const { sx, sy, sw, sh } = getSourceCropRect();
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const cropCtx = canvas.getContext("2d");
  cropCtx.drawImage(state.image, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas;
}

imageCanvas.addEventListener("pointerdown", (evt) => {
  if (!state.image) return;
  const point = clampToImage(getPointerPosition(evt));
  state.dragStart = point;
  state.dragging = true;
  state.selection = null;
  imageCanvas.setPointerCapture(evt.pointerId);
  drawScene();
});

imageCanvas.addEventListener("pointermove", (evt) => {
  if (!state.dragging || !state.image) return;
  updateSelection(getPointerPosition(evt));
  drawScene();
});

imageCanvas.addEventListener("pointerup", (evt) => {
  if (!state.dragging) return;
  state.dragging = false;
  imageCanvas.releasePointerCapture(evt.pointerId);
  if (!hasValidSelection()) {
    state.selection = null;
  }
  drawScene();
});

imageCanvas.addEventListener("pointerleave", () => {
  if (!state.dragging) return;
  drawScene();
});

fileInput.addEventListener("change", () => loadImageFromFile(fileInput.files[0]));
modeRect.addEventListener("click", () => setMode("rectangle"));
modeSquare.addEventListener("click", () => setMode("square"));

dropZone.addEventListener("dragenter", (evt) => {
  evt.preventDefault();
  dropZone.classList.add("dragging");
});

dropZone.addEventListener("dragover", (evt) => {
  evt.preventDefault();
  dropZone.classList.add("dragging");
});

dropZone.addEventListener("dragleave", (evt) => {
  evt.preventDefault();
  if (!dropZone.contains(evt.relatedTarget)) {
    dropZone.classList.remove("dragging");
  }
});

dropZone.addEventListener("drop", (evt) => {
  evt.preventDefault();
  dropZone.classList.remove("dragging");
  const file = evt.dataTransfer.files[0];
  loadImageFromFile(file);
});

document.addEventListener("paste", (evt) => {
  const items = evt.clipboardData?.items || [];
  for (const item of items) {
    if (item.type.startsWith("image/")) {
      const file = item.getAsFile();
      loadImageFromFile(file);
      setStatus("Pasted image loaded.");
      break;
    }
  }
});

downloadBtn.addEventListener("click", () => {
  const cropCanvas = buildCropCanvas();
  if (!cropCanvas) return;

  cropCanvas.toBlob((blob) => {
    if (!blob) {
      setStatus("Could not create crop.");
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cropped.png";
    a.click();
    URL.revokeObjectURL(url);
    setStatus("Cropped image downloaded.");
  }, "image/png");
});

copyBtn.addEventListener("click", async () => {
  const cropCanvas = buildCropCanvas();
  if (!cropCanvas) return;

  if (!("clipboard" in navigator) || !window.ClipboardItem) {
    setStatus("Clipboard image copy is not supported in this browser.");
    return;
  }

  cropCanvas.toBlob(async (blob) => {
    if (!blob) {
      setStatus("Could not create crop.");
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setStatus("Cropped image copied to clipboard.");
    } catch {
      setStatus("Clipboard copy failed. Use Save Crop instead.");
    }
  }, "image/png");
});

drawScene();
