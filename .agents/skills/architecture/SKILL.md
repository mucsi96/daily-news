---
name: architecture
description: Daily News's engineering principles for designing, writing, reviewing and refactoring code in any part of the repo (Rust backend, React app). Use before planning a change, when choosing where code goes or how a module's interface looks, when tempted to add an abstraction, option, layer or optimization, when writing tests first, and when reviewing a diff. Covers KISS, YAGNI, DRY, deep modules, strategic programming, TDD, functional style and the Boy Scout Rule, and says which wins when they conflict.
---

# Architecture principles

These are the house rules. Installed skills go deeper on single topics:

| Topic | Skill |
| --- | --- |
| Deep modules, information hiding, strategic vs tactical programming | `software-design-philosophy`, `codebase-design` |
| Test-first loop and good tests | `tdd`, plus `testing` for the Testing Trophy and where each test goes |
| Naming, small functions, error handling, Boy Scout Rule | `clean-code` |

When one of those skills disagrees with this one, this one wins. The same holds for every committed
project skill (`architecture`, `server-stack`, `testing`, `delivery`): it wins over an installed
third-party skill on the same topic. Installed skills are general and pinned as published, so they
aren't edited. The project skill names the advice it overrides instead.

## The principles

1. **KISS: simplest thing that works.** Pick the most direct solution that satisfies today's requirement. Plain functions and plain data come before patterns, frameworks and indirection.
2. **No over-engineering, no premature design.** Build only what a current requirement, spec or failing test needs. Don't add speculative options, plugin points, generic type parameters, config flags, interfaces with one implementation, or layers "for later". You can add them when the second real use case arrives.
3. **No premature optimization.** Write the clear version first. Optimize only for a measured problem (profile, benchmark, metric), and keep the measurement in the PR.
4. **DRY means one place per piece of knowledge.** Deduplicate business rules, formats and constants that must change together. Don't merge code that only looks alike. Wait for the third occurrence before extracting a shared helper, because the wrong abstraction costs more than duplication.
5. **Deep modules.** A module should hide a lot of behavior behind a small, obvious interface. Avoid shallow wrappers, pass-through functions and leaking internals such as storage shapes, wire formats or framework types. Pull complexity down into the module instead of pushing it onto callers.
6. **Modular design by feature.** Group code by feature or domain concept (for example `editions/`, `stories/`), not by technical layer. Each module owns its data and exposes a minimal public API. Dependencies point inward to the domain, and modules never reach into each other's internals.
7. **Strategic over tactical.** Working code isn't enough. Every change should leave the design at least as clean. Spend the small extra effort to get an interface right. Don't bolt on a special-case boolean or a copy-pasted branch to ship faster.
8. **Test-driven development.** Red, then green, then refactor, in vertical slices: one behavior, one failing test, the minimal code to pass it. Test through public interfaces at agreed seams, and assert on behavior, not implementation.
9. **Functional over procedural or object-oriented.**
   - **Functional core, imperative shell.** Domain logic is pure functions over immutable data. I/O (HTTP, DB, the LLM, browser APIs, time, randomness) lives at the edges and is passed in.
   - Prefer expressions, `map` / `filter` / `reduce`, iterators and pattern matching to mutable loops and shared state.
   - Model data with types (TypeScript types and discriminated unions, Rust structs and enums), not classes with behavior. Make invalid states unrepresentable.
   - Use classes or trait objects only where a framework requires them or for real runtime polymorphism with two or more implementations.
10. **Clean code.** Names reveal intent. Functions are short and do one thing. Errors are explicit values (`Result` in Rust, typed results or thrown errors at the edges in TypeScript). Comments explain why, not what.
11. **Boy Scout Rule.** Leave the code you touch a little cleaner: rename a confusing name, extract a function, delete dead code. Keep it within the files and lines the change already touches, and keep unrelated cleanups in their own commit. It never justifies a rewrite inside a feature PR.

## When principles conflict

- **Simplicity beats DRY, patterns and future flexibility.** If removing duplication or adding an abstraction makes the code harder to follow, don't.
- **Deep modules beat "small functions everywhere".** Don't split a cohesive function into shallow fragments just to hit a line count.
- **Functional style beats Clean Code's object-oriented advice.** Use a function over a class, a sum type over Null Object or polymorphism, and plain data over a parameter object with methods.
- **Strategic beats tactical, but YAGNI beats strategic.** Invest in the design of what exists now, not of imagined features.

## Before you finish a change

- [ ] Every new abstraction, option or layer has a current second user or a failing test that needs it.
- [ ] Module interfaces are small and hide their internals. No pass-throughs.
- [ ] Domain logic is pure and I/O stays at the edges.
- [ ] Tests were written first and exercise behavior through public interfaces.
- [ ] Nothing was optimized without a measurement.
- [ ] The touched code is a little cleaner than before, and there are no unrelated rewrites.
