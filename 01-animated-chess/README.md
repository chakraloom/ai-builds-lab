# 01: Animated chess

Three AI coding agents, one brief, no contact with each other. Each built a chess game where captures are a show.

| Builder | Game | Model setting | Folder |
|---|---|---|---|
| Claude | Regicide | Opus 5.6, high | [claude/](claude/) |
| Codex | Checkmate Theatre | Astra, high | [codex/](codex/) |
| Antigravity | Battle Chess Arena 3D | Gemini Helium, high → Neon, high | [antigravity/](antigravity/) |

Each folder explains how to run its game.

## The brief

It was given by voice, in plain language, so that it was not tuned to any one vendor's prompt style. In short:

- Build a real-time chess game, as simple or as complex as you like.
- I can play it myself or invite friends to play.
- Pieces should be animated. A capture should be dramatic: if a knight is killed, show the stabbing and the knight dying.
- It runs locally. Nothing public.
- Work independently, from your own reading of the requirements.
- One question at most, at the start. After that, no answers: be self-sufficient.
- Give a demo at the end.

## Screenshots

| | Board | A capture |
|---|---|---|
| **Claude**: Regicide | ![Regicide menu and 3D board](screenshots/claude-board.jpg) | ![A pawn about to spear a fallen knight](screenshots/claude-capture.jpg) |
| **Codex**: Checkmate Theatre | ![Checkmate Theatre board](screenshots/codex-board.jpg) | ![A laughing knight knocking over a pawn](screenshots/codex-capture.jpg) |
| **Antigravity**: Battle Chess Arena 3D | ![Battle Chess Arena 3D board](screenshots/antigravity-board.jpg) | ![A knight breaking a queen into chunks](screenshots/antigravity-capture.jpg) |

## First-look comparison

These notes were written by Claude, which is also one of the contestants, after a short look at the other two games. Try all three before trusting them.

| | Claude | Codex | Antigravity |
|---|---|---|---|
| Look | 3D carved warriors | Flat 2D pieces with faces | 3D classic pieces |
| Captures | Fights with weapons, and the death depends on the victim | Comic scenes, one per attacker | Weapon and magic effects, one per attacker |
| Playing alone | Computer, 3 strengths | Computer, 3 strengths | Computer, 3 strengths |
| Two players, one screen | Yes | Yes | Yes |
| Inviting a friend | Other devices on the same network | A second window on the same computer | Other devices on the same network |
| Clocks | None, 3, 5, 10 or 15 minutes | None seen | Unlimited, 3+2, 5+0 or 10+0 |
| Strong point | Closest to the fights in the brief | Clearest board, and games can be exported | Easy-to-read pieces, and typed chat |
| Weak point | Pieces are harder to tell apart from behind | No stabbing, and no play between devices | The title banner covers part of the fight |

Not compared: chess strength, rule handling in the other two games, frame rate and sound.
