# game-console-lab

Laboratório pessoal de diagnóstico, conserto e modificação de consoles e controles. Hoje ele tem uma bancada de teste para o DualShock 4: mostra cada entrada ao vivo, conduz um teste guiado e guarda o laudo.

## Como rodar

Precisa de Linux com o driver `hid_playstation`, [Bun](https://bun.sh) e um usuário no grupo `input` (`sudo usermod -aG input $USER`, depois saia da sessão e entre de novo).

```sh
bun install
bun run dev
```

Abra <http://localhost:3000> e conecte o controle por USB ou Bluetooth. Pode ligar e desligar o controle com a página aberta.

A leitura usa `bun:ffi` e parte de `src/`, então rode sempre com `bun run dev`, não com a versão compilada.

### Sem o controle

```sh
LAB_SIMULATOR=none bun run dev             # todas as entradas funcionam
LAB_SIMULATOR=dead-ps-button bun run dev   # o Botão PS nunca responde
LAB_SIMULATOR=stick-drift bun run dev      # o analógico esquerdo descansa fora do centro
LAB_SIMULATOR=sticky-trigger bun run dev   # o R2 não volta a zero
LAB_SIMULATOR=bouncing-button bun run dev  # um botão repica
```

O simulador alterna 3,3 s parado e 6 s com todas as entradas em uso. Nesse ritmo, o teste guiado chega ao fim sozinho em pouco mais de dois minutos.

## Como as partes se encaixam

```
controle → evdev → evdev-worker → hub → SSE → useControllerStream → store → cena 3D e UI
                                                                       ↓
                                             laudos/*.json ← laudo ← motor de diagnóstico
```

| Pasta                          | Papel                                  |
| ------------------------------ | -------------------------------------- |
| `src/controller/server`        | Lê o controle e transmite os quadros   |
| `src/controller`               | Contrato, store e o hook da página     |
| `src/diagnosis`                | Teste guiado e laudo, em funções puras |
| `src/laudos`                   | Grava e lê `laudos/<id>.json`          |
| `src/scene`                    | Modelo 3D do controle                  |
| `src/routes`, `src/components` | Páginas e UI                           |

Os limites que separam "aprovado" de "fora do padrão" estão explicados em `src/diagnosis/thresholds.ts`. O vocabulário do projeto está em [GLOSSARY.md](GLOSSARY.md).

## O que o app faz com o controle

- **Só lê.** Não muda LED, vibração nem configuração, e não usa `sudo`.
- **Segura o touchpad.** Com a página aberta, o touchpad deixa de mover o ponteiro do computador. Ele volta ao normal quando a última página fecha.
- **Não guarda o endereço.** O endereço Bluetooth do controle não vai para a página, para os laudos nem para o log.
- **Só atende este computador.** Pedidos com outro `Host` são recusados.

## Verificações

```sh
bun test
bun run typecheck
bun run lint
```
