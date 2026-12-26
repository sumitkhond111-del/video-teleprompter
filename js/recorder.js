// Camera preview behind the script, and video or voice-only recording. Uses teleprompter.js.
const preview = $("preview"), cameraButton = $("camera-button"), micButton = $("mic-button"),
    recordButton = $("record-button"), formatSelect = $("format"), saveLink = $("save-video");
let stream = null;          // the live camera or microphone MediaStream
let recorder = null;
let waiting = false;        // Record was pressed, the countdown is still running
let recordTimer, screenLock;

// Formats worth offering, best first. The list shows only those this browser can record.
const FORMATS = {
    video: [
        { type: "video/mp4;codecs=avc1,mp4a.40.2", label: "MP4" },
        { type: "video/mp4", label: "MP4" },
        { type: "video/webm;codecs=vp9,opus", label: "WebM" },
        { type: "video/webm", label: "WebM" },
    ],
    audio: [
        { type: "audio/mp4;codecs=mp4a.40.2", label: "M4A" },
        { type: "audio/mp4", label: "M4A" },
        { type: "audio/webm;codecs=opus", label: "WebM" },
        { type: "audio/ogg;codecs=opus", label: "OGG" },
    ],
};

function extensionFor(type) {
    return { "video/mp4": "mp4", "audio/mp4": "m4a", "audio/ogg": "ogg" }[type.split(";")[0]] || "webm";
}

function listFormats(kind) {
    const offered = new Set();
    formatSelect.replaceChildren(...FORMATS[kind]
        .filter(f => MediaRecorder.isTypeSupported(f.type) && !offered.has(f.label) && offered.add(f.label))
        .map(f => new Option(f.label, f.type)));
    formatSelect.hidden = formatSelect.options.length < 2;
}

async function turnOn(constraints) {
    cameraButton.disabled = micButton.disabled = true; // no second request while the browser is asking
    try {
        turnOff();
        stream = await navigator.mediaDevices.getUserMedia(constraints);
    } finally {
        cameraButton.disabled = micButton.disabled = false;
    }
    // unplugged, permission withdrawn or taken by a phone call: save and switch off
    stream.getTracks().forEach(track => track.onended = turnOff);
    listFormats(constraints.video ? "video" : "audio");
    recordButton.hidden = false;
}

async function cameraOn() {
    const video = { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1080 } };
    let silent = false;
    try {
        try {
            await turnOn({ video, audio: true });
        } catch (error) {
            if (error.name !== "NotFoundError") throw error;
            await turnOn({ video, audio: false });
            silent = true;
        }
        preview.srcObject = stream;
        // the framing guide must sit on the camera picture, whatever its shape
        preview.onresize = () => $("frame").style.setProperty("--video", preview.videoWidth / preview.videoHeight || 16 / 9);
        document.body.classList.add("filming");
        setButton(cameraButton, "camera-off", "Camera off");
        cameraButton.classList.add("on");
        if (silent) toast("No microphone found — video will have no sound");
    } catch (error) {
        toast(error.name === "NotAllowedError"
            ? "Allow the camera and microphone in your browser, then try again"
            : `Could not start the camera: ${error.message}`);
    }
}

async function micOn() {
    try {
        await turnOn({ audio: true });
        setButton(micButton, "mic-off", "Microphone off");
        micButton.classList.add("on");
    } catch (error) {
        toast(error.name === "NotAllowedError" ? "Allow the microphone in your browser, then try again"
            : error.name === "NotFoundError" ? "No microphone found"
            : `Could not start the microphone: ${error.message}`);
    }
}

function turnOff() {
    stopRecording(); // the recording so far is saved, not thrown away
    stream?.getTracks().forEach(track => track.stop());
    stream = preview.srcObject = null;
    document.body.classList.remove("filming");
    setButton(cameraButton, "camera", "Camera");
    setButton(micButton, "mic", "Microphone");
    cameraButton.classList.remove("on");
    micButton.classList.remove("on");
    recordButton.hidden = true;
}

const filming = () => !!stream?.getVideoTracks().length;

const CHUNK_DB = "teleprompter-recordings", CHUNK_STORE = "chunks";

function openChunkStore() {
    if (!window.indexedDB) return Promise.resolve(null);
    return new Promise(resolve => {
        try {
            const req = indexedDB.open(CHUNK_DB, 1);
            req.onupgradeneeded = () => {
                if (!req.result.objectStoreNames.contains(CHUNK_STORE)) {
                    req.result.createObjectStore(CHUNK_STORE, { keyPath: ["takeId", "seq"] });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

function putChunk(db, takeId, seq, data) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(CHUNK_STORE, "readwrite");
        tx.objectStore(CHUNK_STORE).put({ takeId, seq, data });
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

function takeChunks(db, takeId) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(CHUNK_STORE, "readwrite");
        const store = tx.objectStore(CHUNK_STORE);
        const range = IDBKeyRange.bound([takeId, 0], [takeId, Infinity]);
        const getReq = store.getAll(range);
        store.delete(range);
        tx.oncomplete = () => resolve(getReq.result.map(item => item.data));
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

// Store each chunk in IndexedDB as it arrives so long takes do not fill JS memory; fall back to memory if unavailable.
function beginRecording() {
    waiting = false;
    const type = formatSelect.value;
    const parts = [];
    const takeId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const dbReady = openChunkStore();
    let seq = 0, firstType = "", useMemory = false;
    let pending = Promise.resolve();
    let seconds = 0;

    const queueChunk = chunk => {
        if (!firstType && chunk.type) firstType = chunk.type;
        if (useMemory) { parts.push(chunk); return; }
        const id = seq++;
        pending = pending.then(async () => {
            const db = await dbReady;
            if (!db || useMemory) { useMemory = true; parts.push(chunk); return; }
            await putChunk(db, takeId, id, chunk);
        }).catch(() => {
            useMemory = true;
            parts.push(chunk);
        });
    };

    try {
        recorder = new MediaRecorder(stream, type ? { mimeType: type } : {});
        const mimeType = recorder.mimeType || type;
        recorder.ondataavailable = e => { if (e.data.size) queueChunk(e.data); };
        recorder.onstop = async () => {
            await pending;
            const db = await dbReady;
            let saved = [];
            if (db && seq > 0) {
                try { saved = await takeChunks(db, takeId); } catch {}
                db.close();
            }
            const all = saved.concat(parts);
            save(new Blob(all, { type: mimeType || firstType || all[0]?.type || type }));
        };
        recorder.start(1000);
    } catch (error) {
        dbReady.then(db => db?.close());
        recorder = null;
        setButton(recordButton, "record", "Record");
        return toast(`Could not record: ${error.message}`);
    }
    formatSelect.disabled = true;
    setButton(recordButton, "stop", "Stop");
    const show = () => $("recording").textContent = `● ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    show();
    recordTimer = setInterval(() => { seconds++; show(); }, 1000);
    navigator.wakeLock?.request("screen")
        .then(lock => recorder ? screenLock = lock : lock.release()) // stopped before the lock arrived
        .catch(() => {});
}

function stopRecording() {
    waiting = false;
    setButton(recordButton, "record", "Record");
    if (recorder && recorder.state !== "inactive") recorder.stop();
}

function recordingTimestamp(date) {
    const pad = n => String(n).padStart(2, "0");
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return `${day}T${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

function save(recording) {
    clearInterval(recordTimer);
    $("recording").textContent = "";
    screenLock?.release().catch(() => {});
    screenLock = recorder = null;
    setButton(recordButton, "record", "Record");
    formatSelect.disabled = false;
    if (!recording.size) return toast("Nothing was recorded");

    const kind = recording.type.startsWith("audio/") ? "audio" : "video";
    URL.revokeObjectURL(saveLink.href);
    saveLink.href = URL.createObjectURL(recording);
    saveLink.download = `teleprompter-${recordingTimestamp(new Date())}.${extensionFor(recording.type)}`;
    saveLink.textContent = `Save ${kind}`;
    saveLink.hidden = false; // stays, in case the automatic download is blocked
    saveLink.click();
    toast(`${kind === "audio" ? "Audio" : "Video"} saved to your downloads`);
}

// Record: countdown from the top, then record and scroll together.
function record() {
    if (recorder) { pause(); stopRecording(); return; }
    if (waiting) { pause(); return; }
    if (!ready) return toast("Add your script first");
    if (playing) return beginRecording();
    waiting = true;
    setButton(recordButton, "cancel", "Cancel");
    if (!countTimer) start();
}

addEventListener("scrollstart", () => { if (waiting) beginRecording(); });
addEventListener("scrollstop", () => {
    if (!waiting) return; // pausing the text does not stop the recording
    waiting = false;
    setButton(recordButton, "record", "Record");
});
addEventListener("beforeunload", e => { if (recorder) e.preventDefault(); });

cameraButton.addEventListener("click", () => filming() ? turnOff() : cameraOn());
micButton.addEventListener("click", () => stream && !filming() ? turnOff() : micOn());
recordButton.addEventListener("click", record);
cameraButton.hidden = micButton.hidden = !(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
