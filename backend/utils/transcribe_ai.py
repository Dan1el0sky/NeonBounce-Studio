from pathlib import Path
from basic_pitch.inference import predict_and_save
from basic_pitch import ICASSP_2022_MODEL_PATH


def transcribe_audio_to_midi(audio_path: Path, output_dir: Path) -> Path:
    """
    Transcribes a monophonic WAV file to MIDI using Spotify's basic-pitch.
    Returns the path to the generated MIDI file.
    """
    if not audio_path.exists():
        raise FileNotFoundError(f"Audio file not found: {audio_path}")

    # predict_and_save takes string paths and outputs to a directory
    # The output filename will be {audio_path.stem}_basic_pitch.mid

    predict_and_save(
        audio_path_list=[str(audio_path)],
        output_directory=str(output_dir),
        save_midi=True,
        sonify_midi=False,
        save_model_outputs=False,
        save_notes=False,
        model_or_model_path=ICASSP_2022_MODEL_PATH,
    )

    # Locate the output file
    expected_midi_filename = f"{audio_path.stem}_basic_pitch.mid"
    output_midi_path = output_dir / expected_midi_filename

    if not output_midi_path.exists():
        raise FileNotFoundError(
            f"Basic Pitch failed to generate MIDI file: {output_midi_path}"
        )

    return output_midi_path
