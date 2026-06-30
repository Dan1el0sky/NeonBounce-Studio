import yt_dlp
from typing import Dict, Any

# Hardcoded list of restricted record labels
RESTRICTED_LABELS = [
    "universal music group",
    "umg",
    "sony music",
    "sme",
    "warner music group",
    "wmg",
    "emi",
    "atlantic records",
    "columbia records",
    "interscope",
    "republic records",
]


def check_copyright(video_id: str) -> Dict[str, Any]:
    """
    Checks if a YouTube video is likely copyrighted based on metadata (labels)
    and duration thresholds (<30s or >600s).
    """
    url = f"https://www.youtube.com/watch?v={video_id}"

    ydl_opts: Dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "extract_flat": True,
        "skip_download": True,
    }

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:  # type: ignore
        try:
            info = ydl.extract_info(url, download=False)
        except yt_dlp.utils.DownloadError:
            # If we can't get info, default to safe but warn
            return {
                "copyright_restricted": False,
                "warning": "Could not fetch metadata for copyright check.",
            }

    if not info:
        return {"copyright_restricted": False, "warning": "No metadata found."}

    duration_val = info.get("duration")
    duration = int(duration_val) if duration_val is not None else 0

    # 1. Check Duration Limits
    # < 30s: Ringtone / Preview
    # > 600s: Mix / Album
    if duration < 30 or duration > 600:
        return {
            "copyright_restricted": True,
            "reason": "Duration threshold exceeded (either <30s or >10m).",
            "message": "Warning: This audio is copyrighted. Social platforms will claim or mute this audio. We recommend exporting the video as SILENT, and overlaying the official audio directly inside TikTok or YouTube Shorts during upload to bypass mute filters and boost algorithm distribution.",
        }

    # 2. Check Labels in Description or Title or Uploader
    uploader = (info.get("uploader") or "").lower()
    description = (info.get("description") or "").lower()

    text_to_check = f"{uploader} {description}"

    for label in RESTRICTED_LABELS:
        if label in text_to_check:
            return {
                "copyright_restricted": True,
                "reason": f"Matches restricted record label: {label.upper()}",
                "message": "Warning: This audio is copyrighted. Social platforms will claim or mute this audio. We recommend exporting the video as SILENT, and overlaying the official audio directly inside TikTok or YouTube Shorts during upload to bypass mute filters and boost algorithm distribution.",
            }

    # Default safe
    return {
        "copyright_restricted": False,
        "reason": "Passes duration and label checks.",
        "message": "Audio appears to be clear of known major label restrictions.",
    }
