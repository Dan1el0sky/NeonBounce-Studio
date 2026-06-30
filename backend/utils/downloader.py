import subprocess
import tempfile
import yt_dlp
from pathlib import Path


def download_and_resample(video_id: str, output_dir: Path) -> Path:
    """
    Downloads audio using yt-dlp and resamples it to 22050Hz monophonic WAV using FFmpeg.
    Returns the path to the final resampled WAV file.
    """
    url = f"https://www.youtube.com/watch?v={video_id}"

    # We use a temporary directory for the raw download
    with tempfile.TemporaryDirectory() as temp_dir:
        temp_dir_path = Path(temp_dir)
        raw_audio_path = temp_dir_path / f"{video_id}_raw.m4a"

        from typing import Dict, Any

        ydl_opts: Dict[str, Any] = {
            "format": "bestaudio/best",
            "outtmpl": str(raw_audio_path.with_suffix(".%(ext)s")),
            "quiet": True,
            "no_warnings": True,
            "postprocessors": [
                {
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "m4a",
                }
            ],
        }

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:  # type: ignore
            ydl.download([url])

        # The file might not strictly be .m4a if yt-dlp preferred something else
        # Find the downloaded file
        downloaded_files = list(temp_dir_path.glob(f"{video_id}_raw.*"))
        if not downloaded_files:
            raise FileNotFoundError(
                f"yt-dlp failed to download audio for video {video_id}"
            )

        actual_raw_path = downloaded_files[0]
        final_wav_path = output_dir / f"{video_id}_22khz_mono.wav"

        # Resample using ffmpeg
        # -y: overwrite output
        # -i: input file
        # -ac 1: 1 audio channel (mono)
        # -ar 22050: sample rate 22050 Hz
        cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(actual_raw_path),
            "-ac",
            "1",
            "-ar",
            "22050",
            str(final_wav_path),
        ]

        try:
            subprocess.run(
                cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True
            )
        except subprocess.CalledProcessError as e:
            raise RuntimeError(f"FFmpeg resampling failed: {e.stderr.decode()}")

        if not final_wav_path.exists():
            raise FileNotFoundError("FFmpeg did not produce the expected output file.")

        return final_wav_path
