/**
 * <video-controls for="player" play mute volume seek time fullscreen>
 *
 * Custom playback controls for a media element. Every control is opt-in via a
 * boolean attribute; with none set, nothing renders. The target media element
 * is found by id via the `for` attribute, or assigned directly to `.media`.
 */

export const FEATURES = ['play', 'mute', 'volume', 'seek', 'time', 'fullscreen'];

const MEDIA_EVENTS = [
  'play', 'pause', 'volumechange', 'timeupdate', 'durationchange', 'loadedmetadata', 'emptied',
];

const ICONS = {
  play: '<path d="M8 5v14l11-7z"/>',
  pause: '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>',
  volume: '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/>',
  muted: '<path d="M16.5 12a4.5 4.5 0 0 0-2.5-4v2.2l2.5 2.5V12zM19 12c0 .9-.2 1.8-.5 2.6l1.5 1.5A8.9 8.9 0 0 0 21 12a9 9 0 0 0-7-8.8v2.1a7 7 0 0 1 5 6.7zM4.3 3 3 4.3 7.7 9H3v6h4l5 5v-6.7l4.3 4.3a7 7 0 0 1-2.3 1.2v2.1a9 9 0 0 0 3.7-1.8l2 2 1.3-1.3L4.3 3zM12 4 9.9 6.1 12 8.2V4z"/>',
  enterFullscreen: '<path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>',
  exitFullscreen: '<path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/>',
};

const icon = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;

/**
 * Swap a button's icon only when it actually changes. #sync runs on every
 * timeupdate; rebuilding the <svg> each time would detach the node under the
 * pointer mid-click, and the browser would drop the click.
 */
function setIcon(button, name) {
  if (button.dataset.icon === name) return;
  button.dataset.icon = name;
  button.innerHTML = icon(name);
}

/** Format seconds as m:ss or h:mm:ss. Non-finite or negative values become 0:00. */
export function formatTime(seconds) {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const STYLES = `
  :host {
    display: block;
    color: var(--vc-fg, #fff);
    font: var(--vc-font, 500 0.875rem/1 system-ui, sans-serif);
  }
  :host([hidden]) { display: none; }
  .bar {
    display: flex;
    align-items: center;
    gap: var(--vc-gap, 0.75rem);
    padding: var(--vc-padding, 0.5rem 1rem);
    background: var(--vc-bg, rgb(0 0 0 / 0.6));
  }
  .bar:empty { display: none; }
  button {
    display: inline-grid;
    place-items: center;
    padding: 0.25rem;
    border: 0;
    border-radius: 0.25rem;
    background: none;
    color: inherit;
    cursor: pointer;
  }
  button:hover { color: var(--vc-accent, #e50914); }
  button:focus-visible, input:focus-visible {
    outline: 2px solid var(--vc-accent, #e50914);
    outline-offset: 2px;
  }
  svg {
    width: var(--vc-icon-size, 1.5rem);
    height: var(--vc-icon-size, 1.5rem);
    fill: currentColor;
  }
  input[type="range"] {
    accent-color: var(--vc-accent, #e50914);
    cursor: pointer;
  }
  input:disabled { cursor: default; opacity: 0.5; }
  [part="seek"] { flex: 1; min-width: 4rem; }
  [part="volume"] { width: 6rem; }
  [part="time"] { font-variant-numeric: tabular-nums; white-space: nowrap; }
  [part="fullscreen"] { margin-inline-start: auto; }
`;

export class VideoControls extends HTMLElement {
  static observedAttributes = ['for', ...FEATURES];

  #media = null;
  #explicitMedia = false;
  #listeners = null;
  #els = {};
  #scrubbing = false;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML =
      `<style>${STYLES}</style><div class="bar" part="bar"></div>`;
  }

  /** The media element being controlled. Assigning overrides the `for` attribute. */
  get media() {
    return this.#media;
  }

  set media(el) {
    this.#explicitMedia = el != null;
    this.#bind(el ?? this.#resolveFor());
  }

  connectedCallback() {
    if (!this.#explicitMedia) this.#media = this.#resolveFor();
    this.#render();
    this.#listen();
  }

  disconnectedCallback() {
    this.#listeners?.abort();
    this.#listeners = null;
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue || !this.isConnected) return;
    if (name === 'for') {
      if (!this.#explicitMedia) this.#bind(this.#resolveFor());
    } else {
      this.#render();
    }
  }

  #resolveFor() {
    const id = this.getAttribute('for');
    if (!id) return null;
    const root = this.getRootNode();
    return (root.getElementById?.(id) ?? document.getElementById(id)) || null;
  }

  #bind(media) {
    this.#media = media;
    if (this.isConnected) {
      this.#listen();
      this.#sync();
    }
  }

  #listen() {
    this.#listeners?.abort();
    this.#listeners = new AbortController();
    const { signal } = this.#listeners;
    const sync = () => this.#sync();
    for (const type of MEDIA_EVENTS) this.#media?.addEventListener(type, sync, { signal });
    document.addEventListener('fullscreenchange', sync, { signal });
  }

  #render() {
    const has = (f) => this.hasAttribute(f);
    const parts = [];
    if (has('play')) parts.push(`<button type="button" part="play"></button>`);
    if (has('mute')) parts.push(`<button type="button" part="mute"></button>`);
    if (has('volume')) {
      parts.push(`<input type="range" part="volume" min="0" max="1" step="0.01" aria-label="Volume">`);
    }
    if (has('seek')) {
      parts.push(`<input type="range" part="seek" min="0" max="0" step="any" value="0" aria-label="Seek" disabled>`);
    }
    if (has('time')) parts.push(`<output part="time" aria-live="off"></output>`);
    if (has('fullscreen') && document.fullscreenEnabled) {
      parts.push(`<button type="button" part="fullscreen"></button>`);
    }

    const bar = this.shadowRoot.querySelector('.bar');
    bar.innerHTML = parts.join('');

    const q = (p) => bar.querySelector(`[part="${p}"]`);
    this.#els = {
      play: q('play'),
      mute: q('mute'),
      volume: q('volume'),
      seek: q('seek'),
      time: q('time'),
      fullscreen: q('fullscreen'),
    };
    const { play, mute, volume, seek, fullscreen } = this.#els;

    play?.addEventListener('click', () => this.#togglePlay());
    mute?.addEventListener('click', () => {
      if (this.#media) this.#media.muted = !this.#media.muted;
    });
    volume?.addEventListener('input', () => {
      if (!this.#media) return;
      this.#media.volume = Number(volume.value);
      if (this.#media.muted && this.#media.volume > 0) this.#media.muted = false;
    });
    seek?.addEventListener('pointerdown', () => { this.#scrubbing = true; });
    seek?.addEventListener('change', () => { this.#scrubbing = false; });
    seek?.addEventListener('input', () => {
      if (this.#media) this.#media.currentTime = Number(seek.value);
    });
    fullscreen?.addEventListener('click', () => this.#toggleFullscreen());

    this.#sync();
  }

  #togglePlay() {
    const media = this.#media;
    if (!media) return;
    if (media.paused) {
      // play() returns a promise that rejects if playback is blocked; ignore.
      media.play()?.catch?.(() => {});
    } else {
      media.pause();
    }
  }

  #toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      document.documentElement.requestFullscreen?.()?.catch?.(() => {});
    }
  }

  #sync() {
    const media = this.#media;
    const { play, mute, volume, seek, time, fullscreen } = this.#els;
    const disabled = !media;

    if (play) {
      const playing = !!media && !media.paused;
      play.disabled = disabled;
      play.setAttribute('aria-pressed', String(playing));
      play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      setIcon(play, playing ? 'pause' : 'play');
    }

    if (mute) {
      const muted = !!media && (media.muted || media.volume === 0);
      mute.disabled = disabled;
      mute.setAttribute('aria-pressed', String(!!media?.muted));
      mute.setAttribute('aria-label', media?.muted ? 'Unmute' : 'Mute');
      setIcon(mute, muted ? 'muted' : 'volume');
    }

    if (volume) {
      volume.disabled = disabled;
      volume.value = media ? String(media.muted ? 0 : media.volume) : '0';
    }

    const duration = media?.duration;
    const hasDuration = Number.isFinite(duration) && duration > 0;

    if (seek) {
      seek.disabled = !hasDuration;
      seek.max = hasDuration ? String(duration) : '0';
      if (!this.#scrubbing) seek.value = String(media?.currentTime ?? 0);
    }

    if (time) {
      time.textContent = `${formatTime(media?.currentTime)} / ${formatTime(duration)}`;
    }

    if (fullscreen) {
      const active = !!document.fullscreenElement;
      fullscreen.setAttribute('aria-pressed', String(active));
      fullscreen.setAttribute('aria-label', active ? 'Exit full screen' : 'Full screen');
      setIcon(fullscreen, active ? 'exitFullscreen' : 'enterFullscreen');
    }
  }
}

if (!customElements.get('video-controls')) {
  customElements.define('video-controls', VideoControls);
}
