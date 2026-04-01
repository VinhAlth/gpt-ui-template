# GPT UI Streaming Template

A clean, professional, and developer-friendly GPT-style Web UI template. Designed for AI engineers who need a ready-to-use chat interface with real-time streaming and deep metadata inspection.

## ✨ Features

- **Real-time Streaming**: Full support for Server-Sent Events (SSE).
- **Developer Tools (Raw Mode)**: Inspect original JSON packets and metadata with syntax highlighting.
- **Metadata Agnostic**: Automatically displays any custom data fields from your Agent.
- **GPT Experience**: Sidebar history, markdown rendering, and quick replies.
- **Productivity**: One-click copy for message content and metadata.

## 🚀 Quick Start

1. **Clone the repo**
2. **Install dependencies** (for the mock server):
   ```bash
   pip install fastapi uvicorn
   ```
3. **Run the example backend**:
   ```bash
   cd examples
   python server_fastapi.py
   ```
4. **Open your browser** at `http://localhost:8000/ui/index_gpt.html`

## 🛠 Integration

See `protocol.md` for the JSON structure required to connect your own AI Agent (LangChain, LangGraph, etc.) to this UI.

## 📄 License

MIT License - feel free to use it for any project!
