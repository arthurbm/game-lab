# game-lab

A personal lab for experiments with games: diagnosing, repairing and modding consoles and controllers, and building small games. Each experiment is an app in this repository.

## Experiments

| App                                                                                                    | What it does                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Test bench](apps/controller-bench) · [open it](https://controller-bench.arthurmedeiros32.workers.dev) | Checks whether a controller works properly, in the browser: live readings on a 3D model, a guided test and a diagnostic report. In English and Portuguese. |

## Run it

You need [Bun](https://bun.sh) 1.5 or later.

```sh
bun install
bun run dev
```

Open <http://localhost:3000>. To run it without a controller:

```sh
LAB_SIMULATOR=none bun run dev         # a healthy controller
LAB_SIMULATOR=stick-drift bun run dev  # or dead-ps-button, sticky-trigger, bouncing-button
```

On Linux, local development also reads a DualShock 4 straight from the kernel driver, which needs your user in the `input` group:

```sh
sudo usermod -aG input $USER   # then log out and back in
```

## Layout

| Folder                | What lives there                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| `apps/*`              | One folder per experiment                                                                         |
| `packages/controller` | Reads controllers: Gamepad API, WebHID, Linux and a simulator behind one contract                 |
| `packages/ui`         | The "service manual" design system, also a [shadcn registry](https://ui.shadcn.com/docs/registry) |
| `packages/config`     | Shared TypeScript settings                                                                        |
| `docs/adr`            | Why the big decisions went the way they did                                                       |

The vocabulary is in [GLOSSARY.md](GLOSSARY.md). To use a component from the design system in your own project:

```sh
bunx shadcn@latest add arthurbm/game-lab/stamp
```

## Checks

```sh
bun run lint    # Ultracite: bun lint and bun fmt
bun run check   # types in every workspace
bun run test
bun run verify  # everything above, plus the build
```

`bun run fix` formats the code and applies the safe lint fixes.

## License

The code is [MIT](LICENSE). The 3D models keep their own licenses and credits, listed in [ATTRIBUTION.txt](apps/controller-bench/public/models/ATTRIBUTION.txt).

This project is not affiliated with Sony, Microsoft or Nintendo. DualShock, DualSense and PlayStation are trademarks of Sony Interactive Entertainment.
