export async function searchYouTubeMusic(query) {
  try {
    const res = await fetch(
      `http://localhost:8000/api/search?q=${encodeURIComponent(query)}`
    );
    if (!res.ok) throw new Error('Search failed');
    return await res.json();
  } catch (e) {
    console.error(e);
    return [];
  }
}

export async function transcribeAudio(videoId) {
  try {
    const res = await fetch('http://localhost:8000/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId }),
    });
    if (!res.ok) throw new Error('Transcription start failed');
    const data = await res.json();
    return data.task_id;
  } catch (e) {
    console.error(e);
    return null;
  }
}

export async function pollTaskStatus(taskId) {
  try {
    const res = await fetch(`http://localhost:8000/api/tasks/${taskId}`);
    if (!res.ok) throw new Error('Task poll failed');
    return await res.json();
  } catch (e) {
    console.error(e);
    return { status: 'failed' };
  }
}
