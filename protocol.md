# GPT UI Streaming Protocol

This document defines the communication protocol between the **Frontend (Web UI)** and the **Backend (AI Agent)** using **Server-Sent Events (SSE)**.

## Overview
The Frontend expects the Backend to stream data using SSE with the `text/event-stream` media type. Each event should be prefixed with `data: ` and followed by a JSON object.

## 1. Event Types (Packet Structure)

There are four primary types of packets that the UI handles:

### `token` (Incremental Text)
Used for real-time text generation (typing effect).
```json
{
  "type": "token",
  "token": "Hello"
}
```

### `status` (Agent Progress)
Used to show what the AI is doing (e.g., "Thinking...", "Searching...").
```json
{
  "type": "status",
  "content": "Analyzing risk scores..."
}
```

### `final` (Turn Completion)
Sent when the response is complete. This contains metadata and optional components.
```json
{
  "type": "final",
  "session_id": "web_123456",
  "content": "Full response text here.",
  "metadata": {
      "usage": { "total_tokens": 150 },
      "thought": "The user asked for Cloud info...",
      "custom_field": "Any data you want to inspect in Raw Mode"
  },
  "quick_replies": [
      { "text": "More details" },
      { "text": "Contact support" }
  ]
}
```

### `error` (Failure Handling)
Sent when an error occurs during generation.
```json
{
  "type": "error",
  "message": "A friendly error message for the user.",
  "debug": "Full traceback or detailed logs (Visible in Raw Mode)"
}
```

## 2. Standard Metadata Handling
The UI is designed to be **Metadata-Agnostic**. Any key-value pair included in the `metadata` object of the `final` packet will be automatically displayed and formatted in the **Raw Mode** (Developer Tools) with syntax highlighting.

## 3. History Protocol
The Frontend fetches chat history using a `GET` request. The response should follow this format:
```json
{
  "history": [
    {
      "type": "human",
      "data": { "content": "User message" }
    },
    {
      "type": "ai",
      "data": { 
          "content": "AI response",
          "additional_kwargs": {
              "metadata": { ... },
              "quick_replies": ["Opt 1", "Opt 2"]
          }
      }
    }
  ]
}
```

---
*This protocol ensures high flexibility for AI engineers to extend functionalities without touching the frontend code.*
