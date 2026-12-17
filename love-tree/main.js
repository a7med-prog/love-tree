(function () {
  "use strict";

  const cfg = window.LoveTreeConfig || {};
  const letterCfg = cfg.letter || {};
  const dateCfg = cfg.startDate || { year: 2025, month: 4, day: 7, hour: 0, minute: 0, second: 0 };

  const startHeartBtn = document.getElementById("start-heart-btn");
  const openingDedicationEl = document.getElementById("opening-dedication");
  const openingCaptionEl = document.getElementById("opening-caption");
  const openingNameEl = document.getElementById("opening-name");
  const startPromptEl = document.getElementById("start-prompt-text");
  const storyPanel = document.getElementById("story-panel");
  const letterGhostEl = document.getElementById("letter-ghost");
  const letterContentEl = document.getElementById("letter-content");
  const timerBox = document.getElementById("timer-box");
  const timerLabelEl = document.getElementById("timer-label");
  const daysEl = document.getElementById("t-days");
  const hoursEl = document.getElementById("t-hours");
  const minutesEl = document.getElementById("t-minutes");
  const secondsEl = document.getElementById("t-seconds");
  const controlsBar = document.getElementById("controls-bar");
  const musicToggleBtn = document.getElementById("music-toggle-btn");
  const musicLabelEl = document.getElementById("music-label");
  const replayBtn = document.getElementById("replay-btn");
  const canvasEl = document.getElementById("love-canvas");

  let typeRunId = 0;
  let timerIntervalId = null;
  let lastRenderedSecond = -1;

  function applyConfig() {
    if (cfg.pageTitle) {
      document.title = cfg.pageTitle;
    }
    if (cfg.theme) {
      const root = document.documentElement.style;
      if (cfg.theme.background) root.setProperty("--bg-cream", cfg.theme.background);
      if (cfg.theme.text) root.setProperty("--text-brown", cfg.theme.text);
      if (cfg.theme.seedHeart) root.setProperty("--accent-heart", cfg.theme.seedHeart);
    }

    const recipient = (cfg.recipientName || "").trim();
    if (openingDedicationEl) {
      if (recipient) {
        if (openingCaptionEl) openingCaptionEl.textContent = cfg.openingCaption || "Made with love for";
        if (openingNameEl) openingNameEl.textContent = recipient;
      } else {
        openingDedicationEl.style.display = "none";
      }
    }

    if (startPromptEl && cfg.startPrompt) {
      startPromptEl.textContent = cfg.startPrompt;
    }
    if (timerLabelEl && cfg.timerLabel) {
      timerLabelEl.textContent = cfg.timerLabel;
    }
  }

  function getLetterSegments() {
    const segments = [];
    const recipient = (cfg.recipientName || "").trim();

    if (letterCfg.titlePrefix && recipient) {
      segments.push({ className: "letter-title-prefix", text: letterCfg.titlePrefix, inTitle: true, pauseAfter: 80 });
      segments.push({ className: "letter-name", text: recipient, inTitle: true, highlightAfter: true, pauseAfter: 90 });
      segments.push({
        className: "letter-title-suffix",
        text: letterCfg.titleSuffix || ":",
        inTitle: true,
        pauseAfter: 320,
      });
    } else if (letterCfg.title) {
      segments.push({ className: "letter-title", text: letterCfg.title, pauseAfter: 320 });
    }

    const paragraphs = Array.isArray(letterCfg.paragraphs) ? letterCfg.paragraphs : [];
    paragraphs.forEach((p) => {
      segments.push({ className: "letter-paragraph", text: p, pauseAfter: 240 });
    });

    if (letterCfg.signature) {
      segments.push({ className: "letter-signature", text: letterCfg.signature, pauseAfter: 0 });
    }

    return segments;
  }

  function populateGhostLetter() {
    letterGhostEl.innerHTML = "";
    const segments = getLetterSegments();
    let titleWrap = null;

    segments.forEach((seg) => {
      const span = document.createElement("span");
      span.className = seg.className;
      span.textContent = seg.text;

      if (seg.inTitle) {
        if (!titleWrap) {
          titleWrap = document.createElement("span");
          titleWrap.className = "letter-title";
          letterGhostEl.appendChild(titleWrap);
        }
        titleWrap.appendChild(span);
      } else {
        letterGhostEl.appendChild(span);
      }
    });
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function updateClock() {
    const startTs = new Date(
      dateCfg.year,
      (dateCfg.month || 1) - 1,
      dateCfg.day || 1,
      dateCfg.hour || 0,
      dateCfg.minute || 0,
      dateCfg.second || 0
    ).getTime();

    const diffMs = Math.max(0, Date.now() - startTs);
    const totalSeconds = Math.floor(diffMs / 1000);
    if (totalSeconds === lastRenderedSecond) return;
    lastRenderedSecond = totalSeconds;

    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    daysEl.textContent = String(days);
    hoursEl.textContent = pad2(hours);
    minutesEl.textContent = pad2(minutes);
    secondsEl.textContent = pad2(seconds);
  }

  function startClock() {
    lastRenderedSecond = -1;
    updateClock();
    if (timerIntervalId) clearInterval(timerIntervalId);
    timerIntervalId = setInterval(updateClock, 250);
  }

  function runTypewriter() {
    const currentRun = ++typeRunId;
    letterContentEl.innerHTML = "";

    const segments = getLetterSegments();
    const baseSpeed = letterCfg.typeSpeedMs || 42;

    const cursor = document.createElement("span");
    cursor.className = "type-cursor";
    cursor.textContent = "_";
    letterContentEl.appendChild(cursor);

    let segIndex = 0;
    let charIndex = 0;
    let currentSpan = null;
    let titleWrap = null;

    function createSegmentSpan(seg) {
      const span = document.createElement("span");
      span.className = seg.className;

      if (seg.inTitle) {
        if (!titleWrap) {
          titleWrap = document.createElement("span");
          titleWrap.className = "letter-title";
          letterContentEl.insertBefore(titleWrap, cursor);
        }
        titleWrap.appendChild(span);
        titleWrap.appendChild(cursor);
      } else {
        letterContentEl.insertBefore(span, cursor);
      }
      return span;
    }

    function step() {
      if (currentRun !== typeRunId) return;

      if (segIndex >= segments.length) {
        setTimeout(() => {
          if (currentRun === typeRunId) {
            cursor.classList.add("is-done");
          }
        }, 1400);
        return;
      }

      const seg = segments[segIndex];
      if (!currentSpan) {
        currentSpan = createSegmentSpan(seg);
      }

      if (charIndex < seg.text.length) {
        const ch = seg.text.charAt(charIndex);
        currentSpan.textContent += ch;
        charIndex++;

        let delay = baseSpeed + (Math.random() * 14 - 7);
        if (ch === "," || ch === ":") delay += 130;
        else if (ch === "." || ch === "!") delay += 220;
        else if (ch === "\n") delay += 140;

        setTimeout(step, Math.max(18, delay));
      } else {
        if (seg.highlightAfter) {
          currentSpan.classList.add("is-highlighted");
        }
        if (seg.inTitle && (!segments[segIndex + 1] || !segments[segIndex + 1].inTitle)) {
          letterContentEl.appendChild(cursor);
        }
        const pause = seg.pauseAfter || 180;
        segIndex++;
        charIndex = 0;
        currentSpan = null;
        setTimeout(step, pause);
      }
    }

    setTimeout(step, 260);
  }

  // Initialize configuration & layout before creating canvas
  applyConfig();
  populateGhostLetter();
  updateClock();

  const treeCanvas = new window.LoveTreeCanvas(canvasEl);
  const audio = window.LoveTreeAudio;

  function syncAudioUI(state) {
    if (!musicToggleBtn || !musicLabelEl) return;
    musicLabelEl.textContent = state.label;
    musicToggleBtn.classList.toggle("is-playing", state.isPlaying);
    musicToggleBtn.classList.toggle("is-muted", state.isMuted);
    musicToggleBtn.setAttribute("aria-pressed", state.isMuted ? "true" : "false");
  }

  audio.onStateChange = syncAudioUI;

  function revealStory() {
    storyPanel.classList.add("is-visible");
    storyPanel.setAttribute("aria-hidden", "false");
    timerBox.classList.add("is-visible");
    timerBox.setAttribute("aria-hidden", "false");
    startClock();
    runTypewriter();
  }

  function startExperience(withAudio) {
    startHeartBtn.classList.add("is-hidden");
    controlsBar.classList.add("is-visible");
    controlsBar.setAttribute("aria-hidden", "false");

    if (withAudio) {
      audio.start();
    }

    treeCanvas.resize();
    treeCanvas.start(revealStory);
  }

  startHeartBtn.addEventListener("click", () => {
    startExperience(true);
  });

  musicToggleBtn.addEventListener("click", () => {
    audio.toggleMute();
  });

  replayBtn.addEventListener("click", () => {
    typeRunId++;
    storyPanel.classList.remove("is-visible");
    timerBox.classList.remove("is-visible");
    timerBox.setAttribute("aria-hidden", "true");
    letterContentEl.innerHTML = "";
    treeCanvas.resize();
    treeCanvas.start(revealStory);
  });

  window.addEventListener("resize", () => {
    treeCanvas.resize();
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      treeCanvas.resize();
    });
  }
})();
