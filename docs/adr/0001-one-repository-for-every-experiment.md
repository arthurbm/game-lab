# One repository for every experiment

Experiments with consoles, controllers and PC games share one Turborepo monorepo, because a single lab is easier to browse as a portfolio and a new idea can start from working UI and controller reading. An app leaves for its own repository only when it becomes a product with its own life, or holds something that cannot be public. Code may be born in `packages/` when it does not depend on an app and a second use is already plausible; otherwise it stays in the app until that second use exists.
