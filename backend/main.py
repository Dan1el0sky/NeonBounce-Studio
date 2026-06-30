from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from utils.ffmpeg_check import check_ffmpeg
from api import search, transcribe

app = FastAPI(title="NeonBounce Studio API")

# Configure CORS for Vite frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup_event():
    # Verify FFmpeg is installed and accessible on PATH before starting
    check_ffmpeg()


app.include_router(search.router, prefix="/api/search", tags=["Search"])
app.include_router(transcribe.router, prefix="/api/transcribe", tags=["Transcribe"])


@app.get("/health")
async def health_check():
    return {"status": "ok"}
