// The source recording has no audio. Localized cues also work with a local file.
window.installDemo = function installDemo() {
  const frame = document.querySelector("#player");
  const movie = frame.querySelector("video");
  movie.controls = false;
  const big = frame.querySelector(".big-play");
  const toggle = frame.querySelector(".toggle");
  const playButtons = [toggle, big];
  const speed = frame.querySelector("#speed");
  const cc = frame.querySelector("#subtitles");
  const captions = frame.querySelector(".captions");
  const seek = frame.querySelector("#seek");
  const now = frame.querySelector("#now");
  const end = frame.querySelector("#end");
  const full = frame.querySelector("#fullscreen");
  const problem = frame.querySelector(".problem");
  const rates = [1, 1.25, 1.5, 2, 0.75];
  let words = window.AICopy.ru;
  let timer;
  let queuedSeek = null;
  let started = false;
  let rate = 0;

  function time(seconds) {
    return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
  }
  function label(el, text, symbol) {
    el.title = text;
    el.setAttribute("aria-label", text);
    if (symbol) el.querySelector("use").setAttribute("href", "#" + symbol);
  }
  function progress() {
    const duration = Number.isFinite(movie.duration) ? movie.duration : Number(seek.max);
    const position = queuedSeek ?? movie.currentTime;
    seek.max = duration;
    seek.value = position;
    now.textContent = time(position);
    end.textContent = time(duration);
    seek.style.setProperty("--played", (position / duration * 100) + "%");
    seek.setAttribute("aria-valuetext", time(position) + " / " + time(duration));
    captions.hidden = !started || cc.getAttribute("aria-pressed") !== "true" || movie.ended || !problem.hidden;
    if (captions.hidden) return;
    const cue = words.captions.findLast(([at]) => position >= at);
    if (cue && cue[1] !== captions.firstChild.textContent) captions.firstChild.textContent = cue[1];
  }
  function wake() {
    clearTimeout(timer);
    frame.classList.remove("idle");
    if (!movie.paused) timer = setTimeout(() => frame.classList.add("idle"), 2300);
  }
  function update() {
    const action = movie.ended ? "replay" : movie.paused ? "play" : "pause";
    playButtons.forEach(button => label(button, words[action], action));
    if (document.activeElement === big && !movie.paused) toggle.focus({preventScroll:true});
    big.hidden = !movie.paused || !problem.hidden;
    label(cc, words.cc);
    label(speed, words.speed + " " + speed.textContent);
    label(full, isFull() ? words.exit : words.full, isFull() ? "shrink" : "expand");
    progress();
    wake();
  }
  function fail() {
    problem.hidden = false;
    movie.pause();
    update();
  }
  async function play() {
    if (!movie.paused) return movie.pause();
    if (movie.ended) movie.currentTime = 0;
    try {
      await movie.play();
    } catch (error) {
      if (error.name !== "AbortError") fail();
    }
  }
  function reveal() {
    started = true;
    frame.classList.remove("cover");
    progress();
  }
  function scrub(position) {
    if (movie.readyState === 0) {
      if (queuedSeek === null) movie.load();
      queuedSeek = position;
    } else {
      movie.currentTime = Math.min(Math.max(position, 0), movie.duration);
    }
    progress();
    wake();
  }
  function isFull() {
    return document.fullscreenElement === frame || frame.classList.contains("theater");
  }
  async function fullscreen() {
    if (document.fullscreenElement === frame) {
      await document.exitFullscreen();
    } else if (frame.classList.contains("theater")) {
      frame.classList.remove("theater");
    } else {
      try {
        await frame.requestFullscreen();
      } catch {
        frame.classList.add("theater");
      }
    }
    update();
  }

  movie.addEventListener("loadedmetadata", () => {
    if (queuedSeek !== null) movie.currentTime = queuedSeek;
    queuedSeek = null;
    movie.playbackRate = rates[rate];
    progress();
  });
  movie.addEventListener("playing", reveal);
  movie.addEventListener("seeked", reveal);
  movie.addEventListener("timeupdate", progress);
  movie.addEventListener("error", fail);
  for (const event of ["play", "pause", "ended"]) movie.addEventListener(event, update);
  for (const button of playButtons) button.addEventListener("click", play);
  movie.addEventListener("click", () => {
    if (frame.classList.contains("idle") && matchMedia("(pointer: coarse)").matches) wake();
    else play();
  });
  problem.querySelector("button").addEventListener("click", () => {
    problem.hidden = true;
    queuedSeek = null;
    movie.load();
    play();
  });
  seek.addEventListener("input", () => scrub(Number(seek.value)));
  speed.addEventListener("click", () => {
    rate = (rate + 1) % rates.length;
    movie.playbackRate = rates[rate];
    speed.textContent = rates[rate] + "×";
    update();
  });
  cc.addEventListener("click", () => {
    cc.setAttribute("aria-pressed", String(cc.getAttribute("aria-pressed") !== "true"));
    progress();
  });
  full.addEventListener("click", fullscreen);
  document.addEventListener("fullscreenchange", update);
  frame.addEventListener("pointermove", event => {
    if (event.pointerType !== "touch") wake();
  });
  frame.addEventListener("focusin", wake);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && frame.classList.contains("theater")) fullscreen();
    if (!frame.contains(event.target) && !isFull()) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key.toLowerCase()) {
      case "f": fullscreen(); break;
      case "c": cc.click(); break;
      case "k": play(); break;
      case "arrowleft": scrub(movie.currentTime - 5); break;
      case "arrowright": scrub(movie.currentTime + 5); break;
      default: return;
    }
    event.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) movie.pause();
  });
  return {
    translate(copy) { words = copy; update(); },
    leave() { if (!movie.paused && !isFull()) movie.pause(); }
  };
};
