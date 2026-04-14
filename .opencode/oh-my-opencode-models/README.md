# Oh My OpenCode Models

Preset konfigurasi model untuk plugin `oh-my-openagent`. Setiap file mendefinisikan mapping agent dan category ke model spesifik beserta fallback-nya.

## Daftar Preset

### Best (Premium)

| File | Primary Models | Variant | Fallback |
|------|---------------|---------|----------|
| `best-1` | openai/gpt-5.4, github-copilot/gemini-3.1-pro-preview | high/xhigh | gpt-5.3-codex, gemini-2.5-pro, big-pickle |
| `best-2` | openai/gpt-5.4, github-copilot/gemini-3.1-pro-preview | high/xhigh | gpt-5.3-codex, github-copilot/gpt-5.3-codex, qwen, big-pickle |
| `best-3` | openai/gpt-5.4, github-copilot/gemini-3.1-pro-preview | medium | gpt-5.3-codex, github-copilot/gpt-5.3-codex, qwen, big-pickle |
| `best-4` | openai/gpt-5.4, github-copilot/gemini-3.1-pro-preview | medium | gpt-5.3-codex, github-copilot/gpt-5.3-codex, qwen, anthropic/claude-haiku, claude-sonnet |
| `best-5` | openai/gpt-5.4, github-copilot/gpt-5.3-codex | medium/high | anthropic/claude-sonnet, big-pickle, minimax, nemotron |
| `best-6` | github-copilot/gpt-5.3-codex, openai/gpt-5.4 | medium | anthropic/claude-sonnet, big-pickle, minimax, nemotron |

**Perbedaan:** best-1 tanpa fallback qwen/copilot, best-2 dengan variant high + qwen/copilot fallback, best-3 variant medium, best-4 dengan anthropic fallback, best-5 mixed OpenAI/Copilot dengan runtime_fallback, best-6 Copilot-first dengan anthropic fallback.

### Freemium

| File | Primary Models | Variant | Catatan |
|------|---------------|---------|---------|
| `freemium-1` | qwen-code/coder-model, minimax-m2.5-free, vision-model | - | 100% free models |
| `freemium-2` | github-copilot/gemini-2.5-pro, gpt-4.1, grok-code-fast-1, gemini-3.1-pro | - | Copilot subscription |
| `freemium-3` | openai/gpt-5.4, openai/gpt-5.3-codex | high/xhigh | OpenAI + Copilot fallback |
| `freemium-4` | github-copilot/gemini-2.5-pro, gpt-4.1, grok-code-fast-1, gpt-5.2 | high | Copilot tanpa qwen fallback |
| `freemium-5` | openai/gpt-5.4, gpt-5.3-codex | high/xhigh | OpenAI + Copilot fallback, tanpa qwen |
| `freemium-6` | openai/gpt-5.4, github-copilot models | high/xhigh | Mixed OpenAI + Copilot |
| `freemium-7` | qwen-code/coder-model | - | 100% free, planner_enabled: true |
| `freemium-8` | opencode/big-pickle | - | 100% free, grok-code-fast-1:optimized:free fallback |

### Provider-Specific

| File | Primary Provider | Models |
|------|-----------------|--------|
| `github-copilot` | GitHub Copilot | gemini-2.5-pro, gpt-5.3-codex, gpt-4.1, gpt-4o, gemini-3.1-pro, grok-code-fast-1, gpt-5.2, gpt-5-mini |
| `openai` | OpenAI | gpt-5.4 (high), gpt-5.3-codex, gpt-5.4-mini, gpt-5.4-mini-fast |
| `big-pickle` | Opencode | opencode/big-pickle (semua agent, semua category) |
| `opencode-zen` | Opencode free | big-pickle (high), gpt-5-nano, minimax-m2.5-free, nemotron-3-super-free |

## Agent

| Agent | Fungsi | Model Utama |
|-------|--------|-------------|
| `sisyphus` | Planner/builder utama | gpt-5.4 |
| `oracle` | QA/verification | gpt-5.4, gemini-2.5-pro |
| `librarian` | Knowledge management | gpt-5.4-mini, gpt-4.1 |
| `explore` | Code exploration | gpt-5.4-mini, grok-code-fast-1 |
| `multimodal-looker` | Image/vision analysis | gemini-3.1-pro, gpt-5.4, vision-model |
| `prometheus` | Planning | gpt-5.4, gemini-2.5-pro |
| `metis` | Refactoring | gpt-5.3-codex, gpt-5.2 |
| `momus` | Critic/review | gpt-5.4, gemini-2.5-pro |
| `atlas` | Navigation/context | gpt-5.3-codex, gpt-5.2 |

## Category

| Category | Use Case | Typical Model |
|----------|----------|---------------|
| `visual-engineering` | UI/Frontend | gemini-3.1-pro, gpt-5.4 |
| `ultrabrain` | Complex reasoning | gpt-5.4 (xhigh) |
| `artistry` | Creative/Design | gemini-3.1-pro, gpt-5.4 |
| `quick` | Fast tasks | gpt-5.4-mini, gpt-5-mini, minimax |
| `unspecified-low` | Low-priority tasks | gpt-5.3-codex, gpt-4o, minimax |
| `unspecified-high` | High-priority tasks | gpt-5.4, gpt-5.2 |
| `writing` | Documentation/Text | gpt-5.4-mini, gpt-4.1 |

## Model Pool

| Provider | Models |
|----------|--------|
| OpenAI | gpt-5.4, gpt-5.3-codex, gpt-5.2, gpt-5-mini, gpt-4.1, gpt-4o, gpt-5.4-mini, gpt-5.4-mini-fast |
| GitHub Copilot | gemini-2.5-pro, gemini-3.1-pro, gemini-3-flash, gpt-5.3-codex, gpt-5.2, gpt-5-mini, gpt-4.1, gpt-4o, grok-code-fast-1 |
| Opencode | big-pickle, minimax-m2.5-free, nemotron-3-super-free, gpt-5-nano |
| Qwen | coder-model, vision-model |
| Anthropic | claude-sonnet-4-6, claude-haiku-4-5 |
| Kilo | grok-code-fast-1:optimized:free |

## Variant

| Variant | Use Case |
|---------|----------|
| `default` | Standard |
| `low` | Fast, cheap |
| `medium` | Balanced |
| `high` | High quality |
| `xhigh` | Maximum quality |
