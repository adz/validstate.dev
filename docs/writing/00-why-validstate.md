---
title: Why ValidState?
date: 2026-12-09
slug: reduce-space-for-incorrect-code
tags: [fsharp, concurrency, axial, validstate, guardrails, reified]
summary: Make incorrect code harder to write.
---
# Why ValidState?

> I will contend that conceptual integrity is the most important consideration in system design.
>
> — Fred Brooks, *The Mythical Man-Month* (1975), ch. 4

That was true when Mr Brooks and his team printed their code on paper for review. It’s still true when an agent writes code no human reads.

A patch can pass every test and still introduce a second way to represent the same state. Now every future change has to account for both.

ValidState makes incorrect code harder to write:

- **F#** makes invalid states harder to represent. [Type constraints help code generators, too.](https://doi.org/10.1145/3729274)
- **Reified** defines data invariants once and derives validation and parsing from them.
- **Axial** makes workflow dependencies and expected failures explicit in types.
- **GuardRails** checks architectural boundaries.
- **ValidState Skills** guide agents within those boundaries.

**Less to reason about. Less to get wrong.**
