import pretty_midi
from pathlib import Path
import tempfile

from utils.melody_filter import filter_and_serialize_melody


def create_mock_midi(file_path: Path):
    """Creates a mock polyphonic MIDI file with some gaps for testing."""
    midi = pretty_midi.PrettyMIDI()
    piano_program = pretty_midi.instrument_name_to_program("Acoustic Grand Piano")
    piano = pretty_midi.Instrument(program=piano_program)

    # Add a sequence of notes
    # 1. Simultaneous chord (C4 and G4)
    piano.notes.append(
        pretty_midi.Note(velocity=100, pitch=60, start=0.0, end=1.0)
    )  # C4
    piano.notes.append(
        pretty_midi.Note(velocity=100, pitch=67, start=0.0, end=1.0)
    )  # G4 (Should be kept by highest-pitch filter)

    # 2. Overlapping note (D4 starts before previous ends)
    piano.notes.append(
        pretty_midi.Note(velocity=100, pitch=62, start=0.5, end=1.5)
    )  # D4 (Lower than G4, should be ignored/cut)

    # 3. Next note after a short gap
    piano.notes.append(
        pretty_midi.Note(velocity=100, pitch=64, start=1.5, end=2.0)
    )  # E4

    # 4. Long gap (3.0 seconds -> starts at 5.0)
    piano.notes.append(
        pretty_midi.Note(velocity=100, pitch=65, start=5.0, end=6.0)
    )  # F4

    midi.instruments.append(piano)
    midi.write(str(file_path))


def test_melody_filter():
    with tempfile.TemporaryDirectory() as tmpdir:
        midi_path = Path(tmpdir) / "test_poly.mid"
        create_mock_midi(midi_path)

        result = filter_and_serialize_melody(midi_path)

        assert "song_title" in result
        notes = result["note_sequence"]

        # We expect 3 notes: G4, E4, F4
        assert len(notes) == 3

        # 1. Highest pitch kept from chord (G4 = 67, C4 = 60)
        assert notes[0]["pitch"] == 67
        assert notes[0]["name"] == "G4"

        # 2. E4 = 64
        assert notes[1]["pitch"] == 64
        assert notes[1]["name"] == "E4"

        # 3. F4 = 65 (After long gap, gap should be reduced)
        assert notes[2]["pitch"] == 65
        assert notes[2]["name"] == "F4"
