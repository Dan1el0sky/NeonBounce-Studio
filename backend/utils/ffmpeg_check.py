import subprocess
import sys


def check_ffmpeg() -> None:
    """
    Checks if ffmpeg is accessible in the system path.
    Raises SystemExit with instructions if it's not found.
    """
    try:
        # Check if ffmpeg runs and capture output
        subprocess.run(
            ["ffmpeg", "-version"],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=True,
        )
    except (FileNotFoundError, subprocess.CalledProcessError):
        error_msg = (
            "\n"
            "============================================================\n"
            "CRITICAL ERROR: 'ffmpeg' was not found on your system PATH.\n"
            "============================================================\n"
            "NeonBounce Studio requires FFmpeg for audio processing.\n"
            "\n"
            "Installation Instructions:\n"
            "  Windows:\n"
            "    Run in PowerShell: winget install ffmpeg\n"
            "    Or use Chocolatey: choco install ffmpeg\n"
            "    (Make sure to restart your terminal after installation!)\n"
            "\n"
            "  Linux (Debian/Ubuntu):\n"
            "    Run: sudo apt update && sudo apt install -y ffmpeg\n"
            "\n"
            "  macOS:\n"
            "    Run: brew install ffmpeg\n"
            "============================================================\n"
        )
        sys.exit(error_msg)
