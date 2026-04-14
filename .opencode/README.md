# opencode config

Konfigurasi OpenCode CLI di `~/.config/opencode`

## Struktur File

```
├── opencode.json                       # Konfigurasi utama (plugin, model, provider)
├── oh-my-openagent.json                # Multi-agent model mapping & fallback
├── dcp.jsonc                           # Dynamic Context Pruning
├── antigravity.json                    # Auth multi-account plugin
├── oh-my-opencode-models/              # Preset model configurations
│   ├── oh-my-opencode-best-*.json      # High-tier models
│   ├── oh-my-opencode-freemium-*.json  # Free tier models
│   ├── oh-my-opencode-github-copilot.json
│   ├── oh-my-opencode-openai.json
│   ├── oh-my-opencode-big-pickle.json  # Single model preset (opencode/big-pickle)
│   └── oh-my-opencode-opencode-zen.json
├── antigravity-logs/                   # Debug logs dari antigravity auth
└── node_modules/                       # Plugin dependencies
```

## Plugin

| Plugin | Fungsi |
|--------|--------|
| `opencode-gemini-auth@latest` | Autentikasi Google/Gemini |
| `opencode-claude-auth` | Autentikasi Claude |
| `opencode-qwen-cli-auth` | Autentikasi Qwen |
| `@tarquinen/opencode-dcp@latest` | Dynamic Context Pruning |
| `oh-my-openagent@3.17.0` | Multi-agent system (Sisyphus, Oracle, dll) |

## Provider & Model

**Model utama:** `qwen-code/coder-model`

**Provider Google/GCP:**
- Project ID: `nutrition-app-4fe92`
- Gemini thinking enabled (budget 8192 / thinkingLevel: high)

**Agent Model Mapping:**

| Agent | Model Utama | Variant |
|-------|-------------|---------|
| sisyphus | openai/gpt-5.4 | medium |
| oracle | openai/gpt-5.4 | medium |
| librarian | openai/gpt-5.4-mini | low |
| explore | openai/gpt-5.4-mini | low |
| multimodal-looker | github-copilot/gemini-3.1-pro-preview | medium |
| prometheus | openai/gpt-5.4 | medium |
| metis | openai/gpt-5.4 | medium |
| momus | openai/gpt-5.4 | medium |
| atlas | github-copilot/gpt-5.3-codex | medium |

**Category Model Mapping:**

| Category | Model | Variant |
|----------|-------|---------|
| visual-engineering | github-copilot/gemini-3.1-pro-preview | medium |
| ultrabrain | openai/gpt-5.4 | medium |
| artistry | github-copilot/gemini-3.1-pro-preview | medium |
| quick | openai/gpt-5.4-mini | low |
| unspecified-low | openai/gpt-5.4-mini | low |
| unspecified-high | openai/gpt-5.4 | medium |
| writing | openai/gpt-5.4-mini | default |

**Fallback umum:** `qwen-code/coder-model`, `opencode/big-pickle`, `openai/gpt-5.3-codex`, `github-copilot/gpt-5.3-codex`, `opencode/minimax-m2.5-free`, `opencode/nemotron-3-super-free`

## Antigravity

Config untuk multi-account auth dengan strategi `hybrid` dan `cli_first: true`.

## Migration

Migrasi terbaru: `openai/gpt-5.3-codex -> openai/gpt-5.4`
