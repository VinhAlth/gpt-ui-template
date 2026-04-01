import asyncio
import json
import uuid
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI()

# 1. MOUNT FRONTEND
# In a real project, point this to your web/ folder
app.mount("/ui", StaticFiles(directory="../web", html=True), name="web")

class ChatRequest(BaseModel):
    session_id: str | None = "new"
    message: str

@app.post("/api/chat")
async def chat(request: ChatRequest):
    """
    MINIMAL MOCK BACKEND
    Demonstrates how to stream tokens, status, and final packets to the GPT UI.
    """
    session_id = request.session_id if request.session_id != "new" else f"web_{uuid.uuid4()}"

    async def event_generator():
        # STEP 1: Stream a Status Update (Thinking...)
        yield f"data: {json.dumps({'type': 'status', 'content': 'Thinking...'})}\n\n"
        await asyncio.sleep(1)

        # STEP 2: Stream Tokens (Typing Effect)
        response_text = "Hello! I am a GPT-style AI template. I can stream text in real-time."
        tokens = response_text.split(" ")
        accumulated = ""
        for token in tokens:
            accumulated += token + " "
            yield f"data: {json.dumps({'type': 'token', 'token': token + ' '})}\n\n"
            await asyncio.sleep(0.1)

        # STEP 3: Stream Final Packet with Metadata & Quick Replies
        final_packet = {
            "type": "final",
            "session_id": session_id,
            "content": accumulated.strip(),
            "metadata": {
                "model": "gpt-mock-v1",
                "latency": "1.2s",
                "thought_process": "User said: " + request.message,
                "usage": { "total_tokens": len(tokens) }
            },
            "quick_replies": [
                { "text": "Tell me more" },
                { "text": "Clear history" }
            ]
        }
        yield f"data: {json.dumps(final_packet)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")

@app.get("/api/history/{session_id}")
async def get_history(session_id: str):
    """
    Mock history retrieval.
    """
    return {
        "history": [
            {
                "type": "human",
                "data": { "content": "Hello AI" }
            },
            {
                "type": "ai",
                "data": { 
                    "content": "Hello! How can I assist you today?",
                    "additional_kwargs": {
                        "agent_name": "Mock Assistant",
                        "metadata": { "info": "Loaded from history" }
                    }
                }
            }
        ]
    }

if __name__ == "__main__":
    import uvicorn
    print("\n--- GPT UI Template Example Backend ---")
    print("Access the UI at: http://localhost:8000/ui/index_gpt.html\n")
    uvicorn.run(app, host="0.0.0.0", port=8000)
