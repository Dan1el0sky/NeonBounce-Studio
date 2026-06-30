import pretty_midi
from pathlib import Path
from typing import Dict, Any, List

# Map MIDI pitch numbers to note names
NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def pitch_to_name(pitch: int) -> str:
    """Converts a MIDI pitch integer (0-127) to a string name like 'C4'."""
    octave = (pitch // 12) - 1
    note = NOTE_NAMES[pitch % 12]
    return f"{note}{octave}"


def filter_and_serialize_melody(midi_path: Path) -> Dict[str, Any]:
    """
    Parses a polyphonic MIDI file, applies a highest-pitch monophonic filter,
    shifts notes to close gaps > 2 seconds, and serializes to JSON.
    """
    if not midi_path.exists():
        raise FileNotFoundError(f"MIDI file not found: {midi_path}")

    pm = pretty_midi.PrettyMIDI(str(midi_path))

    if not pm.instruments:
        return {"song_title": "Unknown", "note_sequence": []}

    # Find the primary melodic track
    # Heuristic: the track with the most notes. basic-pitch usually outputs one track anyway.
    primary_track = max(pm.instruments, key=lambda inst: len(inst.notes))

    # Sort all notes by onset time
    sorted_notes = sorted(primary_track.notes, key=lambda n: n.start)

    # 1. Monophonic Filter (Highest Pitch)
    # We iterate through and only keep a note if there are no overlapping notes with a higher pitch
    # To do this cleanly:
    # Group notes that overlap or occur exactly at the same time.
    monophonic_notes: List[Any] = []

    for current_note in sorted_notes:
        # Filter out very short noise notes (< 0.05s)
        if (current_note.end - current_note.start) < 0.05:
            continue

        # Check against the last added note
        if not monophonic_notes:
            monophonic_notes.append(current_note)
            continue

        last_note = monophonic_notes[-1]

        # Check overlap
        # If current_note starts before last_note ends, they overlap
        if current_note.start < last_note.end:
            if current_note.pitch > last_note.pitch:
                # Replace the last note with the higher pitched one (or trim the last one)
                # We'll just replace it for simplicity, since basic-pitch chords overlap entirely usually.
                # However, if it starts significantly later, we might just cut the previous one short.
                # For a pure highest-pitch filter:
                if (
                    current_note.start <= last_note.start + 0.1
                ):  # Basically simultaneous
                    monophonic_notes[-1] = current_note
                else:
                    # Cut the previous note short and add the new one
                    last_note.end = current_note.start
                    monophonic_notes.append(current_note)
            else:
                # Ignore the lower-pitched overlapping note
                pass
        else:
            # No overlap, just append
            monophonic_notes.append(current_note)

    # 2. Gap Shifting (> 2 seconds)
    shifted_notes: List[Dict[str, Any]] = []
    shift_offset = 0.0

    for i in range(len(monophonic_notes)):
        note = monophonic_notes[i]

        # Apply current accumulated shift
        shifted_start = note.start - shift_offset
        shifted_end = note.end - shift_offset

        if i > 0:
            last_shifted_end = shifted_notes[-1]["end"]
            gap = shifted_start - last_shifted_end

            if gap > 2.0:
                # We want to close this gap. Let's say we leave a standard 0.5s pause.
                # Shift amount needed for this gap:
                amount_to_shift = gap - 0.5
                shift_offset += amount_to_shift

                # Recalculate with new offset
                shifted_start -= amount_to_shift
                shifted_end -= amount_to_shift

        shifted_notes.append(
            {
                "pitch": note.pitch,
                "name": pitch_to_name(note.pitch),
                "start": round(shifted_start, 3),
                "end": round(shifted_end, 3),
            }
        )

    # Note: The frontend physics engine largely ignores 'start' and 'end' because it
    # plays notes strictly sequentially on collision. But we include them for completeness.

    return {
        "song_title": midi_path.stem.replace("_basic_pitch", ""),
        "note_sequence": [
            {
                "pitch": n["pitch"],
                "name": n["name"],
                "start": n["start"],
                "end": n["end"],
            }
            for n in shifted_notes
        ],
    }
