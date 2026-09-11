---
title: Valid State
weight: 1
---

<style>
@import url('https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,400;6..96,900&family=Syne:wght@400;800&display=swap');

.validstate-mark {
  min-height: min(72vh, 54rem);
  display: grid;
  place-content: center;
  padding: 4rem 1rem 7rem;
  color: oklch(18% 0.025 285);
  line-height: 0.72;
  letter-spacing: -0.085em;
  text-align: left;
}

.validstate-mark span {
  display: block;
}

.validstate-mark .valid {
  position: relative;
  z-index: 1;
  font: 900 clamp(5.5rem, 19vw, 15rem)/0.72 "Bodoni Moda", Didot, serif;
}

.validstate-mark .state {
  margin-left: 0.19em;
  color: transparent;
  font: 800 clamp(5.1rem, 18vw, 14rem)/0.78 "Syne", sans-serif;
  -webkit-text-stroke: max(2px, 0.018em) currentColor;
  -webkit-text-stroke-color: oklch(60% 0.24 20);
  transform: skewX(-7deg);
}

.validstate-mark::after {
  content: "";
  width: 34%;
  height: 0.18rem;
  margin: 3.2rem 0 0 58%;
  background: oklch(60% 0.24 20);
  transform: rotate(-7deg);
  transform-origin: left;
}

@media (prefers-color-scheme: dark) {
  .validstate-mark { color: oklch(94% 0.018 85); }
  .validstate-mark .state { -webkit-text-stroke-color: oklch(72% 0.19 25); }
  .validstate-mark::after { background: oklch(72% 0.19 25); }
}
</style>

<div class="validstate-mark" aria-label="Valid State">
  <span class="valid">Valid</span>
  <span class="state">State</span>
</div>
