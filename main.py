import os
import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

load_dotenv()
app = FastAPI(title="NEXUS AI Gateway", version="1.0.0")
APP_TOKEN = os.getenv("APP_TOKEN", "")
BASE_URL = os.getenv("MODEL_BASE_URL", "https://api.openai.com/v1").rstrip("/")
MODEL_KEY = os.getenv("MODEL_API_KEY", "")
MODEL_NAME = os.getenv("MODEL_NAME", "gpt-4o-mini")

class Message(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=30)

def authorize(auth: str | None):
    supplied = (auth or "").removeprefix("Bearer ").strip()
    if not APP_TOKEN or supplied != APP_TOKEN:
        raise HTTPException(status_code=401, detail="Неверный клиентский токен")

@app.get("/health")
def health():
    return {"status": "ok", "service": "NEXUS AI Gateway"}

@app.post("/v1/chat")
async def chat(body: ChatRequest, authorization: str | None = Header(default=None)):
    authorize(authorization)
    if not MODEL_KEY:
        raise HTTPException(status_code=503, detail="На сервере не настроен ключ модели")
    payload = {
        "model": MODEL_NAME,
        "messages": [
            {"role": "system", "content": "Ты NEXUS AI, персональный русскоязычный помощник. Отвечай ясно и безопасно. Не утверждай, что выполнил действия на устройстве или сервере, если инструмент реально этого не сделал. Перед удалением данных, платежами, публикациями и изменением инфраструктуры требуй явного подтверждения."},
            *[m.model_dump() for m in body.messages]
        ],
        "temperature": 0.7
    }
    async with httpx.AsyncClient(timeout=60) as client:
        try:
            r = await client.post(BASE_URL + "/chat/completions",
                headers={"Authorization": f"Bearer {MODEL_KEY}", "Content-Type": "application/json"},
                json=payload)
            r.raise_for_status()
            data = r.json()
            answer = data["choices"][0]["message"]["content"]
            return {"answer": answer}
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=502, detail=f"Ошибка провайдера модели: {e.response.status_code}")
        except (httpx.HTTPError, KeyError, IndexError):
            raise HTTPException(status_code=502, detail="Не удалось получить ответ от провайдера модели")
