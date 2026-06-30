from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
from typing import Dict, Any
import uuid
from pathlib import Path

# Stub imports for components we'll build in B3
# from utils.downloader import download_and_resample
# from utils.transcribe_ai import transcribe_audio_to_midi
# from utils.melody_filter import filter_and_serialize_melody
# from utils.copyright import check_copyright

router = APIRouter()

# In-memory store for tasks. In production, use Redis/Celery or a DB.
tasks_db: Dict[str, Dict[str, Any]] = {}


class TranscribeRequest(BaseModel):
    videoId: str


def process_transcription_task(task_id: str, video_id: str):
    """
    Background task to download, transcribe, filter, and run copyright check.
    """
    from utils.downloader import download_and_resample
    from utils.transcribe_ai import transcribe_audio_to_midi
    from utils.melody_filter import filter_and_serialize_melody
    from utils.copyright import check_copyright

    import tempfile

    # We will use a dedicated temporary directory for the workspace
    workspace = Path(tempfile.gettempdir()) / "neonbounce_workspace"
    workspace.mkdir(parents=True, exist_ok=True)

    try:
        # 1. Check Copyright (Can fail fast)
        # Note: We need metadata for this. yt-dlp gets metadata, or ytmusicapi
        # For now, we'll fetch metadata inside check_copyright or here.
        # Let's assume check_copyright does it.
        copyright_info = check_copyright(video_id)

        # 2. Download and Resample
        wav_path = download_and_resample(video_id, workspace)

        # 3. AI Transcription
        midi_path = transcribe_audio_to_midi(wav_path, workspace)

        # 4. Melody Extraction (Monophonic Filter + Gap Shifting)
        melody_json = filter_and_serialize_melody(midi_path)

        # Combine results
        final_result = {"melody": melody_json, "copyright": copyright_info}

        tasks_db[task_id]["status"] = "completed"
        tasks_db[task_id]["result"] = final_result

    except Exception as e:
        tasks_db[task_id]["status"] = "failed"
        tasks_db[task_id]["error"] = str(e)
    finally:
        # Cleanup
        # Note: In a real app with concurrent requests, we should namespace files by task_id
        # and delete them here.
        pass


@router.post("/")
async def start_transcription(
    req: TranscribeRequest, background_tasks: BackgroundTasks
) -> Dict[str, str]:
    """
    Initiates the audio download and transcription process.
    Returns a task ID for polling.
    """
    task_id = str(uuid.uuid4())
    tasks_db[task_id] = {"status": "processing"}

    background_tasks.add_task(process_transcription_task, task_id, req.videoId)

    return {"task_id": task_id, "status": "processing"}


@router.get("/tasks/{task_id}")
async def get_task_status(task_id: str):
    """
    Poll for the status of a transcription task.
    """
    if task_id not in tasks_db:
        raise HTTPException(status_code=404, detail="Task not found")

    task_info = tasks_db[task_id]

    if task_info["status"] == "processing":
        return {"task_id": task_id, "status": "processing"}
    elif task_info["status"] == "failed":
        return {"task_id": task_id, "status": "failed", "error": task_info.get("error")}
    elif task_info["status"] == "completed":
        return {
            "task_id": task_id,
            "status": "completed",
            "result": task_info.get("result"),
        }
