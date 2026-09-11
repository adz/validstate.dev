---
title: Valid State
weight: 1
---

<style>
@import url('https://fonts.googleapis.com/css2?family=IM+Fell+English+SC&family=Rye&display=swap');

/* This page is deliberately a landing page, not documentation chrome. */
body > .navbar,
.drawer-side,
.drawer-content aside {
  display: none !important;
}

body,
body > .flex-1,
.drawer,
.drawer-content {
  min-height: 100vh !important;
  background: #17130e !important;
}

.drawer-content > .grid {
  display: block !important;
  padding: 0 !important;
}

.drawer-content main {
  min-height: 100vh !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
  max-width: none !important;
}

.validstate-mark {
  position: relative;
  isolation: isolate;
  box-sizing: border-box;
  min-height: 100vh;
  display: grid;
  place-content: center;
  overflow: hidden;
  padding: 5rem 2rem;
  color: #d6b56f;
  text-align: center;
  background:
    radial-gradient(circle at 50% 45%, rgba(130, 79, 30, .34), transparent 31rem),
    repeating-radial-gradient(circle at 50% 50%, transparent 0 5rem, rgba(214,181,111,.035) 5.05rem 5.12rem),
    #17130e;
}

.validstate-mark::before,
.validstate-mark::after {
  position: absolute;
  z-index: -1;
  color: rgba(177, 123, 52, .14);
  font: 400 clamp(28rem, 60vw, 54rem)/1 serif;
  content: "⚙";
}

.validstate-mark::before { top: -22rem; left: -17rem; transform: rotate(11deg); }
.validstate-mark::after  { right: -19rem; bottom: -26rem; transform: rotate(-17deg); }

.validstate-mark span { display: block; }

.validstate-mark .valid {
  font: 400 clamp(4.5rem, 16vw, 13rem)/.9 "Rye", fantasy;
  letter-spacing: .025em;
  color: #c78a3a;
  text-shadow:
    0 2px 0 #ffe0a0,
    0 5px 0 #674019,
    0 9px 18px #000;
}

.validstate-mark .rule {
  width: min(72vw, 48rem);
  height: .35rem;
  margin: clamp(1.2rem, 3vw, 2.4rem) auto;
  border: 1px solid #d6b56f;
  border-radius: 100%;
  background: #6d431d;
  box-shadow: 0 0 0 .28rem #17130e, 0 0 0 .36rem #6d431d;
}

.validstate-mark .state {
  font: 400 clamp(5rem, 18vw, 15rem)/.78 "IM Fell English SC", serif;
  letter-spacing: .08em;
  color: #ead9aa;
  text-shadow: 3px 4px 0 #70451f, 7px 9px 14px #000;
}

.validstate-mark .rivets {
  margin-top: clamp(2rem, 5vw, 4rem);
  font: 400 clamp(.8rem, 1.5vw, 1.1rem)/1 "Rye", fantasy;
  letter-spacing: .8em;
  color: #8d6734;
}
</style>

<div class="validstate-mark" aria-label="Valid State">
  <span class="valid">Valid</span>
  <span class="rule" aria-hidden="true"></span>
  <span class="state">State</span>
  <span class="rivets" aria-hidden="true">◆ ◆ ◆</span>
</div>
