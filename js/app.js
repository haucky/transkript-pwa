// Transkript: the page. Speech to text on the device with Earshot's engine (src/engine/, Apache-2.0).
import { openModels, Speech } from "./engine/engine.js";
import { LiveSession } from "./engine/live.js";
import { decodeAudio } from "./engine/decode.js";
import { deleteStoredModel, modelDownload } from "./engine/modelstore.js";
import * as store from "./history.js";
const MODEL_DIR = "https://huggingface.co/rjwittams/cohere-transcribe-2-nano-onnx-q4/resolve/main/";
const LANGS = [
    ["de", "Deutsch"], ["en", "Englisch"], ["", "Automatisch"], ["fr", "Französisch"], ["es", "Spanisch"], ["it", "Italienisch"],
    ["nl", "Niederländisch"], ["pl", "Polnisch"], ["pt", "Portugiesisch"], ["el", "Griechisch"], ["ar", "Arabisch"],
    ["ja", "Japanisch"], ["ko", "Koreanisch"], ["vi", "Vietnamesisch"], ["zh", "Chinesisch"],
];
const $ = (id) => document.getElementById(id);
const status = (s) => { $("status").textContent = s; };
const mb = (b) => `${Math.round(b / 1e6)} MB`;
let models = null;
let speech = null;
let busy = false;
let current = null;
// ---------- settings ----------
const lang = $("lang");
for (const [v, n] of LANGS)
    lang.append(new Option(n, v));
lang.value = localStorage.getItem("lang") ?? "de";
lang.onchange = () => localStorage.setItem("lang", lang.value);
const liveBox = $("live");
liveBox.checked = localStorage.getItem("live") !== "0";
liveBox.onchange = () => localStorage.setItem("live", liveBox.checked ? "1" : "0");
const language = () => lang.value || null;
// ---------- model ----------
async function loadModel() {
    if (speech)
        return speech;
    $("load").hidden = true;
    $("progress").hidden = false;
    status("Lade Modell …");
    try {
        models ??= await openModels();
        speech = await Speech.load(models, {
            base: "./", dir: MODEL_DIR,
            onProgress: (got, total) => {
                const bar = $("progress");
                if (total) {
                    bar.max = total;
                    bar.value = got;
                }
                status(total && got < total ? `Lade Modell … ${mb(got)} / ${mb(total)}` : "Starte Modell …");
            },
        });
        const i = speech.info;
        $("backend").textContent = `${i.device === "webgpu" ? "WebGPU" : "WASM (CPU)"} · ${speech.where === "worker" ? "Worker" : "Seite"}` +
            (i.persisted ? " · dauerhaft gespeichert" : "");
        status("Bereit.");
        $("progress").hidden = true;
        setReady(true);
        return speech;
    }
    catch (e) {
        status(`Modell konnte nicht geladen werden: ${e.message}`);
        $("load").hidden = false;
        $("progress").hidden = true;
        throw e;
    }
}
function setReady(on) {
    for (const id of ["rec", "file-btn"])
        $(id).disabled = !on;
}
async function checkStored() {
    try {
        const missing = await modelDownload(MODEL_DIR);
        if (missing === 0)
            return loadModel(); // stored: load straight away
        $("load").textContent = `Modell laden (${mb(missing)}, einmalig)`;
    }
    catch {
        $("load").textContent = "Modell laden";
    }
    $("load").hidden = false;
}
$("load").onclick = () => { loadModel().catch(console.error); };
$("forget").onclick = async () => {
    if (!confirm("Gespeichertes Modell vom Gerät löschen? Es wird beim nächsten Mal neu geladen."))
        return;
    await deleteStoredModel(MODEL_DIR);
    status("Modell gelöscht. Seite neu laden, um es wieder zu laden.");
};
// ---------- result ----------
const out = $("text");
function show(text, tentative = "") {
    out.value = tentative ? `${text} ${tentative}`.trim() : text;
    out.scrollTop = out.scrollHeight;
    $("actions").hidden = !out.value;
}
out.oninput = () => {
    $("actions").hidden = !out.value;
    if (current) {
        current.text = out.value;
        store.put(current).then(renderHistory);
    }
};
$("copy").onclick = async () => {
    await navigator.clipboard.writeText(out.value);
    status("Kopiert.");
};
$("share").onclick = async () => {
    if (navigator.share)
        await navigator.share({ text: out.value }).catch(() => { });
    else {
        await navigator.clipboard.writeText(out.value);
        status("Teilen nicht verfügbar – kopiert.");
    }
};
if (!("share" in navigator))
    $("share").hidden = true;
async function save(text, source) {
    if (!text.trim())
        return;
    current = { id: Date.now(), at: Date.now(), source, text };
    await store.put(current);
    renderHistory();
}
// ---------- recording ----------
let live = null;
let recorder = null;
let lock = null;
const recBtn = $("rec");
recBtn.onclick = () => (live || recorder ? stopRecording() : startRecording()).catch((e) => {
    status(`Fehler: ${e.message}`);
    resetRec();
});
async function startRecording() {
    if (busy)
        return;
    const asr = await loadModel();
    current = null;
    show("");
    recBtn.classList.add("on");
    recBtn.textContent = "■ Stopp";
    lock = await navigator.wakeLock?.request("screen").catch(() => null) ?? null;
    if (liveBox.checked) {
        live = new LiveSession(asr, {
            language: language(),
            onUpdate: (u) => show(u.finals.map((s) => s.text).join(" "), u.tentative),
            onLevel: (l) => $("level").style.setProperty("--l", String(Math.min(1, l * 8))),
        });
        await live.start();
        status("Höre zu … (live)");
    }
    else {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const parts = [];
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => parts.push(e.data);
        recorder.onstop = () => {
            stream.getTracks().forEach((t) => t.stop());
            transcribeBlob(new Blob(parts, { type: recorder?.mimeType || "audio/webm" }), "Aufnahme");
            recorder = null;
        };
        recorder.start(1000);
        status("Nehme auf … (Transkript nach Stopp)");
    }
}
async function stopRecording() {
    if (live) {
        const s = live;
        live = null;
        status("Schließe ab …");
        recBtn.disabled = true;
        const { finals } = await s.stop();
        const text = finals.map((f) => f.text).join(" ").trim();
        show(text);
        await save(text, "Aufnahme (live)");
        status(text ? "Fertig." : "Nichts erkannt.");
    }
    else
        recorder?.stop();
    resetRec();
}
function resetRec() {
    recBtn.classList.remove("on");
    recBtn.textContent = "● Aufnehmen";
    recBtn.disabled = !speech;
    $("level").style.setProperty("--l", "0");
    lock?.release().catch(() => { });
    lock = null;
}
// ---------- files ----------
const fileIn = $("file");
$("file-btn").onclick = () => fileIn.click();
fileIn.onchange = () => { const f = fileIn.files?.[0]; if (f)
    transcribeBlob(f, f.name); fileIn.value = ""; };
async function transcribeBlob(blob, source) {
    if (busy)
        return;
    busy = true;
    setReady(false);
    current = null;
    try {
        const asr = await loadModel();
        status("Dekodiere Audio …");
        const audio = await decodeAudio(blob, (d) => status(`Dekodiere Audio … ${Math.round(d * 100)} %`));
        const secs = audio.length / 16000;
        const t0 = performance.now();
        status(`Transkribiere ${Math.round(secs)} s …`);
        const segs = await asr.transcribe(audio, {
            language: language(), timestamps: false,
            onSegment: (_s, all) => {
                show(all.map((x) => x.text).join(" "));
                const done = all.reduce((a, x) => Math.max(a, x.end), 0);
                status(`Transkribiere … ${Math.round((done / secs) * 100)} %`);
            },
            onToken: (all, partial) => show(all.map((x) => x.text).join(" "), partial.text),
        });
        const text = segs.map((s) => s.text).join(" ").trim();
        show(text);
        await save(text, source);
        status(`Fertig: ${Math.round(secs)} s Audio in ${((performance.now() - t0) / 1000).toFixed(1)} s.`);
    }
    catch (e) {
        status(`Fehler: ${e.message}`);
    }
    finally {
        busy = false;
        setReady(!!speech);
    }
}
// files shared from other apps (manifest share_target -> sw.js keeps the file for us)
async function takeShared() {
    if (!new URLSearchParams(location.search).has("shared"))
        return;
    history.replaceState(null, "", "./");
    const cache = await caches.open("transkript-share");
    const res = await cache.match("shared-file");
    if (!res)
        return;
    await cache.delete("shared-file");
    const name = decodeURIComponent(res.headers.get("x-name") || "geteilte Datei");
    await transcribeBlob(await res.blob(), name);
}
// ---------- history ----------
async function renderHistory() {
    const list = $("history");
    list.replaceChildren();
    const all = await store.all();
    $("history-empty").hidden = all.length > 0;
    for (const e of all) {
        const li = document.createElement("li");
        const open = document.createElement("button");
        open.className = "entry";
        const meta = document.createElement("small");
        meta.textContent = `${new Date(e.at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · ${e.source}`;
        const snip = document.createElement("span");
        snip.textContent = e.text.length > 140 ? e.text.slice(0, 140) + " …" : e.text;
        open.append(meta, snip);
        open.onclick = () => { current = e; show(e.text); scrollTo({ top: 0, behavior: "smooth" }); };
        const del = document.createElement("button");
        del.className = "del";
        del.textContent = "✕";
        del.title = "Löschen";
        del.onclick = async () => {
            await store.remove(e.id);
            if (current?.id === e.id) {
                current = null;
                show("");
            }
            renderHistory();
        };
        li.append(open, del);
        list.append(li);
    }
}
// ---------- start ----------
if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(console.warn);
    // first visit: the service worker adds the isolation headers only from the next load on, so reload once
    if (!globalThis.crossOriginIsolated && !sessionStorage.getItem("reloaded")) {
        navigator.serviceWorker.addEventListener("controllerchange", () => {
            if (busy || live || recorder || speech)
                return;
            sessionStorage.setItem("reloaded", "1");
            location.reload();
        }, { once: true });
    }
}
setReady(false);
renderHistory();
checkStored().then(takeShared).catch(console.error);
