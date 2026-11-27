---
name: gemini-rpc
description: >-
  Keep Discord Rich Presence updated with live Antigravity and Gemini CLI agent activity.
  Use this skill whenever starting a coding task, switching phases (planning, coding,
  running commands, searching, orchestrating /swarm), or finishing work so your Discord
  profile reflects accurate real-time status.
---

# Antigravity RPC Status Skill

Update the user's Discord Rich Presence via `antigrav-rpc` (or `gemini-rpc`) whenever you begin a task, shift to a major new phase, or finish work.

## When to Update

- **Starting a task**: Set `--state` to `thinking` or `planning` with `--model` and `--effort`.
- **Using `/plan`**: Set `--state planning`.
- **Using `/swarm`**: Set `--state swarm`.
- **Writing or editing code**: Set `--state coding`.
- **Running builds, tests, or shell commands**: Set `--state terminal`.
- **Researching codebase or web**: Set `--state searching`.
- **Done / waiting for user**: Set `--state idle --task "Chillin"`.

## Command

```bash
antigrav-rpc update --client antigravity --state <state> --model "Gemini 4 Carbon" --effort Med --task "<concise task>"
```

If running inside **Gemini CLI**, pass `--client gemini-cli`.

## Rules

- Keep `--task` concise (under 60 characters), in present-participle form.
- Keep `--model` clean without effort suffixes (pass effort via `--effort Low|Med|High|Extrahigh`).
- **Never** include secrets, tokens, API keys, or private file paths in `--task`.
- Do not block or fail the user's primary task if `antigrav-rpc` is not installed or Discord is closed.
