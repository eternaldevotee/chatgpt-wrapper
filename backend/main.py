from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import openai
import asyncio
import json
import os
from typing import List, Optional
import uuid
from datetime import datetime

app = FastAPI(title="ChatGPT Wrapper", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# OpenAI client
openai.api_key = os.getenv("OPENAI_API_KEY")

# In-memory storage for conversations (in production, use a database)
conversations = {}

class Message(BaseModel):
    role: str
    content: str

class Conversation(BaseModel):
    id: str
    title: str
    messages: List[Message]
    created_at: datetime
    updated_at: datetime

class ChatRequest(BaseModel):
    message: str
    conversation_id: Optional[str] = None
    model: str = "gpt-3.5-turbo"

class ChatResponse(BaseModel):
    response: str
    conversation_id: str

@app.get("/")
async def root():
    return {"message": "ChatGPT Wrapper API", "status": "running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now().isoformat()}

@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    try:
        # Get or create conversation
        if request.conversation_id and request.conversation_id in conversations:
            conversation = conversations[request.conversation_id]
        else:
            conversation_id = str(uuid.uuid4())
            conversation = {
                "id": conversation_id,
                "title": request.message[:50] + "..." if len(request.message) > 50 else request.message,
                "messages": [],
                "created_at": datetime.now(),
                "updated_at": datetime.now()
            }
            conversations[conversation_id] = conversation
        
        # Add user message
        conversation["messages"].append({
            "role": "user",
            "content": request.message
        })
        
        # Prepare messages for OpenAI
        messages = [{"role": msg["role"], "content": msg["content"]} for msg in conversation["messages"]]
        
        # Call OpenAI API
        response = openai.ChatCompletion.create(
            model=request.model,
            messages=messages,
            max_tokens=2000,
            temperature=0.7,
            stream=False
        )
        
        assistant_message = response.choices[0].message.content
        
        # Add assistant response
        conversation["messages"].append({
            "role": "assistant",
            "content": assistant_message
        })
        conversation["updated_at"] = datetime.now()
        
        return ChatResponse(
            response=assistant_message,
            conversation_id=conversation["id"]
        )
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/chat/stream")
async def chat_stream(request: ChatRequest):
    async def generate():
        try:
            # Get or create conversation
            if request.conversation_id and request.conversation_id in conversations:
                conversation = conversations[request.conversation_id]
            else:
                conversation_id = str(uuid.uuid4())
                conversation = {
                    "id": conversation_id,
                    "title": request.message[:50] + "..." if len(request.message) > 50 else request.message,
                    "messages": [],
                    "created_at": datetime.now(),
                    "updated_at": datetime.now()
                }
                conversations[conversation_id] = conversation
            
            # Add user message
            conversation["messages"].append({
                "role": "user",
                "content": request.message
            })
            
            # Prepare messages for OpenAI
            messages = [{"role": msg["role"], "content": msg["content"]} for msg in conversation["messages"]]
            
            # Stream response from OpenAI
            full_response = ""
            for chunk in openai.ChatCompletion.create(
                model=request.model,
                messages=messages,
                max_tokens=2000,
                temperature=0.7,
                stream=True
            ):
                if chunk.choices[0].delta.content:
                    content = chunk.choices[0].delta.content
                    full_response += content
                    yield f"data: {json.dumps({'content': content, 'conversation_id': conversation['id']})}\n\n"
            
            # Add complete assistant response to conversation
            conversation["messages"].append({
                "role": "assistant",
                "content": full_response
            })
            conversation["updated_at"] = datetime.now()
            
            yield f"data: {json.dumps({'done': True, 'conversation_id': conversation['id']})}\n\n"
            
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"
    
    return StreamingResponse(generate(), media_type="text/plain")

@app.get("/api/conversations")
async def get_conversations():
    return list(conversations.values())

@app.get("/api/conversations/{conversation_id}")
async def get_conversation(conversation_id: str):
    if conversation_id not in conversations:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conversations[conversation_id]

@app.delete("/api/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str):
    if conversation_id not in conversations:
        raise HTTPException(status_code=404, detail="Conversation not found")
    del conversations[conversation_id]
    return {"message": "Conversation deleted"}

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_text()
            message_data = json.loads(data)
            
            # Handle chat message
            if message_data.get("type") == "chat":
                request = ChatRequest(**message_data.get("data", {}))
                
                # Get or create conversation
                if request.conversation_id and request.conversation_id in conversations:
                    conversation = conversations[request.conversation_id]
                else:
                    conversation_id = str(uuid.uuid4())
                    conversation = {
                        "id": conversation_id,
                        "title": request.message[:50] + "..." if len(request.message) > 50 else request.message,
                        "messages": [],
                        "created_at": datetime.now(),
                        "updated_at": datetime.now()
                    }
                    conversations[conversation_id] = conversation
                
                # Add user message
                conversation["messages"].append({
                    "role": "user",
                    "content": request.message
                })
                
                # Prepare messages for OpenAI
                messages = [{"role": msg["role"], "content": msg["content"]} for msg in conversation["messages"]]
                
                # Stream response from OpenAI
                full_response = ""
                for chunk in openai.ChatCompletion.create(
                    model=request.model,
                    messages=messages,
                    max_tokens=2000,
                    temperature=0.7,
                    stream=True
                ):
                    if chunk.choices[0].delta.content:
                        content = chunk.choices[0].delta.content
                        full_response += content
                        await websocket.send_text(json.dumps({
                            "type": "content",
                            "content": content,
                            "conversation_id": conversation["id"]
                        }))
                
                # Add complete assistant response to conversation
                conversation["messages"].append({
                    "role": "assistant",
                    "content": full_response
                })
                conversation["updated_at"] = datetime.now()
                
                await websocket.send_text(json.dumps({
                    "type": "done",
                    "conversation_id": conversation["id"]
                }))
                
    except WebSocketDisconnect:
        pass
    except Exception as e:
        await websocket.send_text(json.dumps({"type": "error", "error": str(e)}))

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
