import { configureCapture } from "./capture.js";

const element = id => document.getElementById(id);
const controls = element("controls");
const input = element("url");
const library = element("library");
const camera = element("camera");
const microphone = element("microphone");
const preview = element("preview");
const apply = element("apply");
const stop = element("stop");
const status = element("status");
const badge = element("badge");
const tabName = element("tab-name");
const tabStatus = element("tab-status");
const sitePermissions = element("site-permissions");
const previewButton = element("preview-button");
const remove = element("remove");

const sample = "lan_leii.mp4";
const defaults = { urls: [sample], camera: sample, microphone: sample };
const sourceUrl = value => value === sample ? chrome.runtime.getURL(sample) : value;
let settings = defaults;
let windowId;
let tabRevision = 0;
let checking = true;
let target;
let siteOrigin;
let capture = null;

function message(text, error = false) {
  status.textContent = text;
  status.toggleAttribute("data-error", error);
}

function render(selected = library.value) {
  for (const [select, placeholder, value] of [
    [library, "Chưa có video", settings.urls.includes(selected) ? selected : settings.urls[0]],
    [camera, "Thiết bị thật", settings.camera],
    [microphone, "Thiết bị thật", settings.microphone],
  ]) {
    select.replaceChildren(new Option(placeholder, ""));
    for (const url of settings.urls) {
      if (url === sample) {
        select.add(new Option("Video có sẵn · lan_leii.mp4", url));
        continue;
      }
      const parsed = new URL(url);
      const name = parsed.pathname.split("/").filter(Boolean).at(-1);
      select.add(new Option(name ? `${name} · ${parsed.hostname}` : parsed.hostname, url));
    }
    select.value = settings.urls.includes(value) ? value : "";
    select.title = select.selectedOptions[0].text;
  }
  remove.disabled = previewButton.disabled = !library.value;
  renderTab();
}

function renderTab(text = "") {
  badge.textContent = checking ? "Đang kiểm tra" : "Chưa kết nối";
  if (capture) badge.textContent = capture.error ? "Có lỗi" : capture.active ? "Đang bật" : "Chưa bật";
  badge.toggleAttribute("data-active", Boolean(capture?.active && !capture.error));
  tabStatus.textContent = capture?.error || text || (!checking && !capture
    ? "Trên tab HTTPS hoặc localhost, bấm biểu tượng Loop Cam & Mic để cấp quyền."
    : "");
  tabStatus.toggleAttribute("data-error", Boolean(capture?.error));
  apply.disabled = !target || !(settings.camera || settings.microphone);
  stop.disabled = !capture?.active;
  sitePermissions.hidden = !(capture?.active && siteOrigin);
}

async function save(update, selected) {
  await navigator.locks.request("loop-cam-mic-settings", async () => {
    const next = update(await chrome.storage.local.get(defaults));
    await chrome.storage.local.set(next);
    settings = next;
  });
  render(selected);
  message(capture?.active ? "Đã lưu. Áp dụng lại để đổi nguồn trên tab." : "Đã lưu.");
}

function action(handler) {
  return async event => {
    event.preventDefault();
    if (controls.disabled) return;
    controls.disabled = true;
    try {
      await handler(event);
    } catch (error) {
      render();
      message(error.message, true);
    } finally {
      controls.disabled = false;
    }
  };
}

function publicVideoUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { return null; }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if ((parsed.protocol !== "https:" && !(parsed.protocol === "http:" && loopback))
      || parsed.username || parsed.password) return null;
  return parsed.href;
}

function closePreview() {
  if (preview.hidden) return;
  preview.pause();
  preview.removeAttribute("src");
  preview.load();
  preview.hidden = true;
  previewButton.textContent = "Xem trước";
  previewButton.setAttribute("aria-expanded", "false");
}

async function refreshTab() {
  const revision = ++tabRevision;
  target = undefined;
  siteOrigin = undefined;
  capture = null;
  checking = true;
  tabName.textContent = "Tab hiện tại";
  renderTab();

  try {
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (revision !== tabRevision || tab?.id === undefined) return;
    if (tab.url) {
      const url = new URL(tab.url);
      tabName.textContent = url.hostname || "Tab hiện tại";
      if (["https:", "http:"].includes(url.protocol)) siteOrigin = url.origin;
    }
    const [response] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: configureCapture,
      world: "MAIN",
    });
    if (revision === tabRevision && response?.documentId && response.result) {
      target = { tabId: tab.id, documentIds: [response.documentId] };
      capture = response.result;
    }
  } catch {
    // Chrome restricts access until the toolbar action grants activeTab.
  } finally {
    if (revision === tabRevision) {
      checking = false;
      renderTab();
    }
  }
}

async function setCapture(next) {
  const requestedTarget = target;
  if (!requestedTarget) return;
  try {
    const [response] = await chrome.scripting.executeScript({
      target: requestedTarget,
      world: "MAIN",
      func: configureCapture,
      args: [next],
    });
    if (target !== requestedTarget) return;
    if (!response?.result) throw new Error();
    capture = response.result;
  } catch {
    if (target !== requestedTarget) return;
    throw new Error("Không đổi được nguồn. Bấm biểu tượng Loop Cam & Mic trên tab rồi thử lại.");
  }
  message("");
  const names = [next?.camera && "Loop Camera", next?.microphone && "Loop Microphone"].filter(Boolean);
  renderTab(capture.active
    ? `Đã bật. Mở cam/mic trên website. Nếu có danh sách thiết bị, chọn ${names.join(" và ")}.`
    : "Đã tắt. Mở lại cam/mic để dùng thiết bị thật.");
}

element("add").addEventListener("submit", action(async () => {
  const url = publicVideoUrl(input.value.trim());
  if (!url) throw new Error("Dùng URL HTTPS công khai hoặc HTTP localhost, không kèm thông tin đăng nhập.");
  closePreview();
  await save(current => {
    if (current.urls.includes(url)) throw new Error("Video đã có trong thư viện.");
    const first = !current.urls.length;
    return {
      urls: [...current.urls, url],
      camera: first ? url : current.camera,
      microphone: first ? url : current.microphone,
    };
  }, url);
  input.value = "";
}));

library.addEventListener("change", () => {
  closePreview();
  render();
});

remove.addEventListener("click", action(async () => {
  const url = library.value;
  closePreview();
  await save(current => ({
    urls: current.urls.filter(item => item !== url),
    camera: current.camera === url ? "" : current.camera,
    microphone: current.microphone === url ? "" : current.microphone,
  }));
}));

for (const select of [camera, microphone]) {
  select.addEventListener("change", action(() => {
    const url = select.value;
    return save(current => ({ ...current, [select.id]: current.urls.includes(url) ? url : "" }));
  }));
}

previewButton.addEventListener("click", () => {
  if (!preview.hidden) {
    closePreview();
    return;
  }
  const url = library.value;
  message("");
  preview.hidden = false;
  previewButton.textContent = "Đóng xem trước";
  previewButton.setAttribute("aria-expanded", "true");
  preview.muted = true;
  preview.src = sourceUrl(url);
  preview.play().catch(() => {
    if (!preview.hidden && preview.src === sourceUrl(url)) message("Không xem được video. Kiểm tra nguồn video.", true);
  });
});

apply.addEventListener("click", action(() => setCapture({
  camera: sourceUrl(settings.camera),
  microphone: sourceUrl(settings.microphone),
})));
stop.addEventListener("click", action(() => setCapture(null)));
sitePermissions.addEventListener("click", action(async () => {
  if (!siteOrigin || !target) return;
  await chrome.tabs.create({ windowId, url: "chrome://settings/content/siteDetails?site=" + encodeURIComponent(siteOrigin) });
}));

try {
  settings = await chrome.storage.local.get(defaults);
  ({ id: windowId } = await chrome.windows.getCurrent());
  chrome.tabs.onActivated.addListener(info => {
    if (info.windowId === windowId) refreshTab();
  });
  chrome.tabs.onUpdated.addListener((_, info, tab) => {
    if (tab.windowId === windowId && tab.active && info.status) refreshTab();
  });
  chrome.runtime.onMessage.addListener(info => {
    if (info.windowId === windowId) refreshTab();
  });
  chrome.storage.local.onChanged.addListener(changes => {
    for (const key of Object.keys(defaults)) {
      if (changes[key]) settings = { ...settings, [key]: changes[key].newValue ?? defaults[key] };
    }
    if (!settings.urls.includes(library.value)) closePreview();
    render();
  });
  render();
  controls.disabled = false;
  refreshTab();
} catch {
  message("Không đọc được thư viện video.", true);
}
