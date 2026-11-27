export function configureCapture(settings) {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia || !HTMLMediaElement.prototype.captureStream) return null;

  const key = Symbol.for("loop-cam-mic.capture");
  const current = devices[key];
  if (settings === undefined) {
    return { active: Boolean(current), error: current?.error ?? "" };
  }
  if (settings && current && current.camera === settings.camera && current.microphone === settings.microphone
      && devices.getUserMedia === current.getUserMedia) {
    return { active: true, error: current.error };
  }

  current?.stop();
  if (!settings) return { active: false, error: "" };

  const original = devices.getUserMedia;
  const descriptor = Object.getOwnPropertyDescriptor(devices, "getUserMedia");
  const sources = new Map();
  const state = { ...settings, error: "", getUserMedia, stop };
  devices.getUserMedia = getUserMedia;
  devices[key] = state;
  window.addEventListener("pagehide", stop, { once: true });
  return { active: true, error: "" };

  function stop() {
    delete devices[key];
    if (devices.getUserMedia === getUserMedia) {
      if (descriptor) Object.defineProperty(devices, "getUserMedia", descriptor);
      else delete devices.getUserMedia;
    }
    window.removeEventListener("pagehide", stop);
    for (const source of sources.values()) release(source);
    sources.clear();
  }

  function release({ element, stream, issued }) {
    for (const track of issued) track.stop();
    stream?.getTracks().forEach(track => track.stop());
    element.pause();
    element.removeAttribute("src");
    element.load();
  }

  function requireActive() {
    if (devices[key] !== state) {
      throw new DOMException("Nguồn cam/mic ảo đã đổi hoặc bị tắt.", "AbortError");
    }
  }

  function captureError(message, name) {
    state.error = message;
    return new DOMException(message, name);
  }

  function getSource(url) {
    if (sources.has(url)) return sources.get(url);

    const element = document.createElement("video");
    element.crossOrigin = "anonymous";
    element.muted = true;
    element.playsInline = true;
    element.loop = true;
    element.src = url;

    const source = { element, issued: new Set() };
    sources.set(url, source);
    source.ready = (async () => {
      let timer;
      try {
        await Promise.race([
          element.play(),
          new Promise((_, reject) => { timer = setTimeout(reject, 12_000); }),
        ]);
        requireActive();
        source.stream = element.captureStream();
      } catch {
        if (sources.delete(url)) release(source);
        requireActive();
        throw captureError("Tab không phát được video. Thử URL MP4/WebM có CORS hoặc kiểm tra CSP (media-src) của trang.", "NotReadableError");
      } finally {
        clearTimeout(timer);
      }
    })();
    return source;
  }

  async function getUserMedia(constraints) {
    const camera = constraints?.video && state.camera;
    const microphone = constraints?.audio && state.microphone;
    if (this !== devices || devices[key] !== state || (!camera && !microphone)) {
      return original.apply(this, arguments);
    }

    state.error = "";
    const tracks = [];
    try {
      const selected = await Promise.all([
        [camera, "video", "camera"],
        [microphone, "audio", "microphone"],
      ].filter(([url]) => url).map(async ([url, kind, feature]) => {
        if (document.featurePolicy?.allowsFeature(feature) === false) {
          throw captureError(`Trang chặn quyền ${feature}.`, "NotAllowedError");
        }
        const source = getSource(url);
        await source.ready;
        requireActive();
        const track = source.stream.getTracks().find(item => item.kind === kind && item.readyState === "live");
        if (!track) {
          throw captureError(`Video không có track ${kind === "audio" ? "âm thanh" : "hình ảnh"}.`, "NotFoundError");
        }
        return { source, track };
      }));
      requireActive();

      const real = { audio: microphone ? false : constraints.audio, video: camera ? false : constraints.video };
      if (real.audio || real.video) tracks.push(...(await original.call(this, real)).getTracks());
      requireActive();

      for (const { source, track } of selected) {
        for (const issued of source.issued) {
          if (issued.readyState === "ended") source.issued.delete(issued);
        }
        const clone = track.clone();
        source.issued.add(clone);
        tracks.push(clone);
      }
      return new MediaStream(tracks);
    } catch (error) {
      for (const track of tracks) track.stop();
      throw error;
    }
  }
}
