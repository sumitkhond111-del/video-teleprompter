// Runs inside index.html (see run_tests.py), with a fresh browser profile.
addEventListener("load", () => setTimeout(async () => {
    const ok = (name, value) => console.log((value ? "PASS " : "FAIL ") + name);
    const sleep = ms => new Promise(done => setTimeout(done, ms));
    const click = action => document.querySelector(`[data-action="${action}"]`).click();
    const key = (code, repeat) => document.body.dispatchEvent(new KeyboardEvent("keydown", { code, repeat, bubbles: true }));
    const long = Array(30).fill("A line of the speech that is long enough to wrap on screen.").join("\n\n");

    try {
        ok("recording timestamp uses local time after midnight",
            recordingTimestamp(new Date(2026, 0, 2, 0, 5, 9)) === "2026-01-02T00-05-09");
        ok("every icon button has a name and an existing icon",
            [...document.querySelectorAll(".dock button, .github button, .github a")].every(button => button.textContent.trim()
                && document.querySelector(button.querySelector("use").getAttribute("href"))));
        ready = false; render();
        ok("first visit offers the next step", !$("welcome").hidden);
        click("sample");
        ok("sample script loads and hides the welcome", ready && speech.textContent === SAMPLE && $("welcome").hidden);
        target.value = "60"; target.dispatchEvent(new Event("change"));
        ok("target length says over or under", /(over|under|fits).* 60 s/.test($("fit").textContent));
        target.value = "0"; render();
        ok("no target says nothing", $("fit").textContent === "");
        key("KeyG");
        ok("G shows the 9:16 guide", !$("frame").hidden && $("frame").dataset.label === "9:16");
        const box = $("frame").getBoundingClientRect();
        ok("guide keeps its shape", Math.abs(box.width / box.height - 9 / 16) < 0.01);
        key("KeyG"); key("KeyG"); click("frame");
        ok("guide cycles back to off", $("frame").hidden && frameShape === "off");
        $("phone-button").click(); ok("phone button shows the QR code", $("phone").open && !!$("phone").querySelector("svg.qr"));
        $("phone").close();
        $("demo-button").click(); ok("demo button opens the video", $("demo").open && demoVideo.getAttribute("src") === "docs/demo.mp4");
        $("demo").close();
        ok("install button waits for the browser to offer it", installButton.hidden);
        let prompted = false;
        const offer = Object.assign(new Event("beforeinstallprompt"), { prompt: () => prompted = true });
        dispatchEvent(offer); ok("install button appears when offered", !installButton.hidden);
        installButton.click(); ok("install button asks the browser to install", prompted && installButton.hidden);
        showClock(new Date(2026, 0, 2, 15, 7));
        ok("clock shows the local time and date", /(3|15):07/.test($("clock-time").textContent) && /2/.test($("clock-date").textContent));
        showClock();
        useText(long);
        ok("loads a script", ready && speech.textContent === long);
        ok("no stylesheet or script comes from another site", [...document.querySelectorAll("link[rel=stylesheet], script[src]")].every(el => new URL(el.href || el.src).origin === location.origin));
        const wpm0 = parseInt($("wpm").textContent, 10);
        ok("shows WPM for loaded script", wpm0 > 0 && $("wpm").textContent.endsWith(" WPM"));
        const top = position;
        click("next"); ok("forward", position < top);
        click("back"); ok("back", position === top);
        click("faster"); ok("faster", speed.value === "25");
        const wpmFaster = parseInt($("wpm").textContent, 10);
        ok("faster speed increases WPM", wpmFaster > wpm0);
        click("bigger"); ok("bigger text", fontSize === 52 || fontSize === 34);
        ok("bigger text decreases WPM", parseInt($("wpm").textContent, 10) < wpmFaster);
        const readingMask = () => getComputedStyle($("stage")).getPropertyValue("--reading-mask");
        const maskBefore = readingMask();
        setFont(fontSize + 8);
        ok("reading line highlight follows the text size",
            /calc\(35%/.test(maskBefore) && readingMask() !== maskBefore);
        setFont(fontSize - 8);

        const beforeKeyFont = fontSize;
        key("Equal"); ok("+ makes text bigger", fontSize === beforeKeyFont + 4);
        key("Minus"); ok("- makes text smaller", fontSize === beforeKeyFont);
        key("NumpadAdd"); ok("numpad + makes text bigger", fontSize === beforeKeyFont + 4);
        key("NumpadSubtract"); ok("numpad - makes text smaller", fontSize === beforeKeyFont);

        playButton.click(); ok("countdown", $("countdown").textContent === "3");
        key("Space", true); ok("held Space is ignored", !!countTimer);
        await sleep(3500); ok("plays after countdown", playing);
        ok("play button shows the pause icon while playing", playButton.querySelector("use").getAttribute("href") === "#i-pause");
        await sleep(2600);
        key("PageDown"); ok("PageDown keeps controls hidden while playing", document.body.classList.contains("idle"));
        key("ArrowUp"); ok("ArrowUp shows controls while playing", !document.body.classList.contains("idle"));
        await sleep(2600); ok("controls hide again after speed change", document.body.classList.contains("idle"));
        pause();

        moveBy(-1e7); restart(); ok("restart shows Play", playButton.textContent.includes("Play"));
        moveBy(-(startPos() - endPos()) / 2);
        speech.style.maxWidth = "400px"; dispatchEvent(new Event("resize"));
        ok("resize keeps place", Math.abs(done() - 0.5) < 0.01);

        useText("New words");
        $("undo-button").click(); ok("undo restores script", speech.textContent === long);
        ok("markdown cleaned", stripMarkdown("# Hi **there**") === "Hi there");
        ok("code fences cleaned", stripMarkdown("```bash\necho hi\n```").trim() === "echo hi");
        ok("HTML comments cleaned", stripMarkdown("Hello <!-- note to self -->world") === "Hello world");
        ok("task boxes cleaned", stripMarkdown("- [ ] task\n- [x] done") === "task\ndone");
        ok("heading underlines cleaned", stripMarkdown("Title\n=====").trim() === "Title");

        const savedMirror = () => JSON.parse(localStorage.getItem("teleprompter-prefs") || "{}").mirror;
        key("KeyM");
        ok("mirror toggles on and saves", document.body.classList.contains("mirror") && savedMirror() === true);
        document.body.classList.remove("mirror");
        loadPrefs();
        ok("mirror restores on load", document.body.classList.contains("mirror"));
        key("KeyM");
        ok("mirror toggles off and saves", !document.body.classList.contains("mirror") && savedMirror() === false);
        click("mirror");
        ok("mirror button toggles on", document.body.classList.contains("mirror"));
        click("mirror");
        ok("mirror button toggles off", !document.body.classList.contains("mirror"));

        ok("extension follows the recording type",
            extensionFor("video/mp4;codecs=avc1,mp4a.40.2") === "mp4" && extensionFor("audio/mp4;codecs=mp4a.40.2") === "m4a"
            && extensionFor("audio/ogg;codecs=opus") === "ogg" && extensionFor("audio/webm;codecs=opus") === "webm" && extensionFor("") === "webm");

        HTMLAnchorElement.prototype.click = function () {}; // no real download in tests
        const supported = () => [...formatSelect.options].every(option => MediaRecorder.isTypeSupported(option.value));
        const until = async test => { for (let i = 0; i < 50 && !test(); i++) await sleep(100); };
        cameraButton.click(); await until(() => filming());
        ok("Camera button starts the camera", !!stream && !recordButton.hidden);
        ok("format list has only video formats this browser records",
            formatSelect.options.length > 0 && supported() && [...formatSelect.options].every(option => option.value.startsWith("video/")));
        ok("format list is shown only when there is a choice", formatSelect.hidden === (formatSelect.options.length < 2));
        restart(); recordButton.click(); ok("Record button waits for countdown", waiting && !recorder);
        pause(); ok("countdown can be cancelled", !waiting && !recorder);
        record(); await sleep(4500); ok("records after countdown", recorder?.state === "recording");
        ok("format cannot change while recording", formatSelect.disabled);
        pause(); ok("pausing text keeps recording", recorder?.state === "recording");
        record(); await sleep(1500);
        ok("stop gives a video", !recorder && saveLink.href.startsWith("blob:") && /\.(mp4|webm)$/.test(saveLink.download) && saveLink.textContent === "Save video");
        ok("format can change again after recording", !formatSelect.disabled);
        turnOff(); ok("camera stops", !stream && recordButton.hidden);

        await cameraOn(); saveLink.removeAttribute("href");
        restart(); record(); await sleep(4500);
        stream.getTracks()[0].dispatchEvent(new Event("ended")); await sleep(1500);
        ok("lost camera saves the video and switches off", !stream && !recorder && saveLink.href.startsWith("blob:"));

        micButton.click(); await until(() => stream && !filming());
        ok("Microphone button starts the microphone without the camera",
            !!stream && stream.getVideoTracks().length === 0 && !recordButton.hidden && !document.body.classList.contains("filming") && micButton.textContent === "Microphone off");
        ok("format list has only audio formats this browser records",
            formatSelect.options.length > 0 && supported() && [...formatSelect.options].every(option => option.value.startsWith("audio/")));
        const lastFormat = formatSelect.options[formatSelect.options.length - 1].value;
        formatSelect.value = lastFormat;
        restart(); record(); await sleep(4500); ok("records audio after countdown", recorder?.state === "recording");
        ok("recorder uses the chosen format", recorder.mimeType.split(";")[0] === lastFormat.split(";")[0]);
        record(); await sleep(1500);
        ok("stop gives an audio file in the chosen format",
            !recorder && saveLink.href.startsWith("blob:") && saveLink.download.endsWith("." + extensionFor(lastFormat)) && saveLink.textContent === "Save audio");
        await cameraOn();
        ok("camera switches the microphone off", stream.getVideoTracks().length === 1 && micButton.textContent === "Microphone" && cameraButton.textContent === "Camera off");
        await micOn();
        ok("microphone switches the camera off", stream.getVideoTracks().length === 0 && cameraButton.textContent === "Camera" && !document.body.classList.contains("filming"));
        turnOff(); ok("microphone stops", !stream && recordButton.hidden && micButton.textContent === "Microphone");

        const db = await openChunkStore();
        let leftInDb = -1;
        if (db) {
            leftInDb = await new Promise(resolve => {
                const req = db.transaction(CHUNK_STORE, "readonly").objectStore(CHUNK_STORE).count();
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(-1);
            });
            db.close();
        }
        ok("chunk store is cleaned up after saving", !db || leftInDb === 0);

        let threw = false;
        try { applyConfig("{}"); } catch { threw = true; }
        ok("rejects a file without a script", threw);

        useText("a\r\n\r\n\r\nb");
        ok("cleans up line endings and blank lines", speech.textContent === "a\n\nb");
        await openFile(new File(["x"], "a.exe"));
        ok("rejects unsupported file types", !$("toast").hidden && $("toast-text").textContent.includes("use a .txt, .md or .json file"));

        const stub = (object, name, value) => Object.defineProperty(object, name, { value, configurable: true, writable: true });

        const realIDB = window.indexedDB;
        stub(window, "indexedDB", null);
        await cameraOn(); saveLink.removeAttribute("href");
        restart(); record(); await sleep(4500);
        record(); await sleep(1500);
        ok("falls back to memory when IndexedDB is unavailable", !recorder && saveLink.href.startsWith("blob:"));
        turnOff();
        stub(window, "indexedDB", realIDB);
        const links = [...document.querySelectorAll("[data-network]")];
        $("share-button").click();
        ok("share opens the share panel", $("share").open);
        ok("opened from a file, share links point to the live page",
            links.every(link => link.href.includes(encodeURIComponent(livePage))) && $("share-url").value === livePage);
        ok("every share link is a web or mail address", links.length === 7 && links.every(link => /^(https|mailto):/.test(link.href)));
        let copied = null;
        stub(navigator, "clipboard", { writeText: async text => { copied = text; } });
        await copyLink();
        ok("copy link copies the address", copied === livePage && copyButton.textContent.startsWith("Copied"));
        stub(navigator, "clipboard", { writeText: async () => { throw new Error("blocked"); } });
        await copyLink();
        ok("blocked clipboard selects the link to copy by hand",
            document.activeElement === $("share-url") && copyButton.textContent.startsWith("Press"));
        $("share").close();

        let shared = null;
        const realMatchMedia = window.matchMedia;
        stub(navigator, "share", async data => { shared = data; });
        window.matchMedia = () => ({ matches: true });
        $("share-button").click(); await sleep(0);
        ok("touch screens use the system share sheet", shared?.url === livePage && !$("share").open);
        stub(navigator, "share", async () => { throw new Error("not allowed"); });
        $("share-button").click(); await sleep(0);
        ok("a failed share sheet falls back to the panel", $("share").open);
        $("share").close();
        window.matchMedia = realMatchMedia;
        delete navigator.share;

        const realGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        stub(navigator.mediaDevices, "getUserMedia", async constraints => {
            if (constraints.audio) throw Object.assign(new Error("no mic"), { name: "NotFoundError" });
            return realGetUserMedia(constraints);
        });
        await cameraOn();
        ok("camera starts without microphone and warns about no sound",
            !!stream && !recordButton.hidden && !$("toast").hidden && $("toast-text").textContent.includes("no sound"));
        turnOff();

        stub(navigator.mediaDevices, "getUserMedia", async () => {
            throw Object.assign(new Error("denied"), { name: "NotAllowedError" });
        });
        await cameraOn();
        ok("refused permission keeps the permission message",
            !stream && $("toast-text").textContent.includes("Allow the camera and microphone"));
        await micOn();
        ok("refused microphone asks for the microphone only",
            !stream && $("toast-text").textContent.includes("Allow the microphone"));
        stub(navigator.mediaDevices, "getUserMedia", async () => {
            throw Object.assign(new Error("no mic"), { name: "NotFoundError" });
        });
        await micOn();
        ok("no microphone says so", !stream && $("toast-text").textContent.includes("No microphone found"));
        stub(navigator.mediaDevices, "getUserMedia", realGetUserMedia);

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ speed: 45, fontSize: 64 }));
        speed.value = "20";
        setFont(48);
        loadPrefs();
        ok("speed and text size restore on load", speed.value === "45" && fontSize === 64);

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ speed: "fast", fontSize: "big" }));
        loadPrefs();
        ok("bad string prefs are ignored", speed.value === "45" && fontSize === 64);

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ speed: null, fontSize: null }));
        loadPrefs();
        ok("null prefs are ignored", speed.value === "45" && fontSize === 64);

        localStorage.setItem("teleprompter-prefs", "{broken");
        loadPrefs();
        ok("broken JSON prefs are ignored without a crash", speed.value === "45" && fontSize === 64);

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ fontSize: 5 }));
        loadPrefs();
        ok("text size clamps to minimum 20", fontSize === 20);

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ fontSize: 200 }));
        loadPrefs();
        ok("text size clamps to maximum 100", fontSize === 100);

        const realInnerWidth = innerWidth;
        stub(window, "innerWidth", 1000);
        applyConfig(JSON.stringify({ script: "Wide screen", speed: 55, fontSize: 72 }));
        ok("JSON script applies speed and fontSize on wide screens", speed.value === "55" && fontSize === 72);

        stub(window, "innerWidth", 700);
        setFont(40);
        applyConfig(JSON.stringify({ script: "Small screen", speed: 60, fontSize: 80 }));
        ok("JSON script uses speed and ignores fontSize on screens 700px or less", speed.value === "60" && fontSize === 40);
        stub(window, "innerWidth", realInnerWidth);

        useText(long);
        moveBy(-(startPos() - endPos()) / 2);
        widthInput.value = "32";
        widthInput.dispatchEvent(new Event("input"));
        const savedWidth = () => JSON.parse(localStorage.getItem("teleprompter-prefs") || "{}").columnWidth;
        ok("width slider updates columnWidth, max-width and saves",
            columnWidth === 32 && speech.style.maxWidth === "32em" && savedWidth() === 32);
        ok("changing width keeps place", Math.abs(done() - 0.5) < 0.01);

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ columnWidth: 30 }));
        setWidth(22);
        loadPrefs();
        ok("column width restores on load", columnWidth === 30 && speech.style.maxWidth === "30em");

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ columnWidth: "wide" }));
        loadPrefs();
        ok("bad string column width is ignored", columnWidth === 30);

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ columnWidth: null }));
        loadPrefs();
        ok("null column width is ignored", columnWidth === 30);

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ columnWidth: 4 }));
        loadPrefs();
        ok("column width clamps to minimum 10", columnWidth === 10);

        localStorage.setItem("teleprompter-prefs", JSON.stringify({ columnWidth: 80 }));
        loadPrefs();
        ok("column width clamps to maximum 40", columnWidth === 40);
        setWidth(22);

        useText(long);
        const wpmLong = parseInt($("wpm").textContent, 10);
        useText(Array(30).fill("Supercalifragilisticexpialidocious internationalization telecommunications.").join("\n\n"));
        const wpmOther = parseInt($("wpm").textContent, 10);
        ok("changing script updates WPM", wpmOther > 0 && wpmOther !== wpmLong);

        useText("Hi"); ok("single-line script hides WPM", $("wpm").textContent === "");
        ready = false; render(); ok("unloaded script hides WPM", $("wpm").textContent === "");
        ready = true; speech.textContent = ""; render();
        ok("empty script hides WPM", $("wpm").textContent === "");
        ready = false; render();
        let emptyThrew = false;
        try { useText(""); } catch { emptyThrew = true; }
        ok("rejects empty script without showing WPM", emptyThrew && $("wpm").textContent === "");
    } catch (error) {
        ok("no crash: " + error.message, false);
    }
    console.log("DONE");
}, 600));
