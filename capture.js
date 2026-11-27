export function configureCapture(settings) {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia || !devices.enumerateDevices || !HTMLMediaElement.prototype.captureStream) return null;

  const key = Symbol.for("loop-cam-mic.capture");
  const current = devices[key];
  if (settings === undefined) {
    return { active: Boolean(current), error: current?.error ?? "" };
  }
  if (settings && current && current.camera === settings.camera && current.microphone === settings.microphone
      && devices.getUserMedia === current.getUserMedia && devices.enumerateDevices === current.enumerateDevices) {
    return { active: true, error: current.error };
  }

  current?.stop();
  if (!settings) {
    if (current) devices.dispatchEvent(new Event("devicechange"));
    return { active: false, error: "" };
  }

  const original = devices.getUserMedia;
  const originalEnumerate = devices.enumerateDevices;
  const methods = { getUserMedia, enumerateDevices };
  const descriptors = Object.getOwnPropertyDescriptors(devices);
  const camera = settings.camera && inputDevice("videoinput", "Loop Camera", "camera");
  const microphone = settings.microphone && inputDevice("audioinput", "Loop Microphone", "microphone");
  const sources = new Map();
  const state = { ...settings, error: "", ...methods, stop };
  Object.assign(devices, methods);
  devices[key] = state;
  window.addEventListener("pagehide", stop, { once: true });
  devices.dispatchEvent(new Event("devicechange"));
  return { active: true, error: "" };

  function inputDevice(kind, label, feature) {
    const info = { kind, label, deviceId: `loop-cam-mic-${kind}`, groupId: "loop-cam-mic" };
    const device = Object.freeze({
      ...info,
      toJSON: () => ({ ...info }),
      getCapabilities: () => ({ deviceId: info.deviceId, groupId: info.groupId }),
    });
    return { feature, info: device };
  }

  async function enumerateDevices() {
    const real = await originalEnumerate.apply(this, arguments);
    if (this !== devices || devices[key] !== state) return real;
    const virtual = [camera, microphone]
      .filter(input => input && document.featurePolicy?.allowsFeature(input.feature) !== false)
      .map(input => input.info);
    return [...virtual, ...real];
  }

  function wantsVirtual(constraints, input) {
    if (!constraints || !input) return false;
    const id = constraints.deviceId;
    const selection = typeof id === "string" || Array.isArray(id) ? id : id?.exact ?? id?.ideal;
    if (!selection) return true;
    const ids = Array.isArray(selection) ? selection : [selection];
    return !ids.length || ids.includes(input.info.deviceId) || (!id?.exact && ids.includes("default"));
  }

  function stop() {
    delete devices[key];
    for (const [name, method] of Object.entries(methods)) {
      if (devices[name] !== method) continue;
      if (descriptors[name]) Object.defineProperty(devices, name, descriptors[name]);
      else delete devices[name];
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
    const virtualVideo = wantsVirtual(constraints?.video, camera);
    const virtualAudio = wantsVirtual(constraints?.audio, microphone);
    if (this !== devices || devices[key] !== state || (!virtualVideo && !virtualAudio)) {
      return original.apply(this, arguments);
    }

    state.error = "";
    const tracks = [];
    try {
      const selected = await Promise.all([
        [virtualVideo && state.camera, "video", camera],
        [virtualAudio && state.microphone, "audio", microphone],
      ].filter(([url]) => url).map(async ([url, kind, { feature, info }]) => {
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
        return { source, track, info };
      }));
      requireActive();

      const real = { audio: virtualAudio ? false : constraints.audio, video: virtualVideo ? false : constraints.video };
      if (real.audio || real.video) tracks.push(...(await original.call(this, real)).getTracks());
      requireActive();

      for (const { source, track, info } of selected) {
        for (const issued of source.issued) {
          if (issued.readyState === "ended") source.issued.delete(issued);
        }
        const clone = track.clone();
        const getSettings = clone.getSettings.bind(clone);
        Object.defineProperty(clone, "label", { value: info.label, configurable: true });
        clone.getSettings = () => ({ ...getSettings(), deviceId: info.deviceId, groupId: info.groupId });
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
