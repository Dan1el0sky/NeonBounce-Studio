from fastapi import APIRouter, Query, HTTPException
from typing import List, Dict, Any
from ytmusicapi import YTMusic

router = APIRouter()
yt = YTMusic()


@router.get("/")
async def search_music(
    q: str = Query(..., description="The search query")
) -> List[Dict[str, Any]]:
    """
    Searches YouTube Music for the given query and returns a list of matching tracks.
    """
    if not q:
        raise HTTPException(status_code=400, detail="Query parameter 'q' is required.")

    try:
        results = yt.search(query=q, filter="songs")

        formatted_results = []
        for item in results:
            # Safely extract values, providing defaults if missing
            video_id = item.get("videoId")
            title = item.get("title")

            # Combine artists if multiple
            artists = item.get("artists", [])
            artist_name = (
                ", ".join([a.get("name", "") for a in artists])
                if artists
                else "Unknown Artist"
            )

            # Duration is often provided as a string (e.g., '3:45'),
            # ytmusicapi often parses this to 'duration_seconds' in newer versions
            duration = item.get("duration_seconds")
            if duration is None and "duration" in item:
                # Basic string parsing fallback if needed (e.g. '3:45')
                dur_str = item["duration"]
                try:
                    parts = dur_str.split(":")
                    if len(parts) == 2:
                        duration = int(parts[0]) * 60 + int(parts[1])
                    elif len(parts) == 3:
                        duration = (
                            int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
                        )
                except (ValueError, AttributeError):
                    duration = 0

            # Extract highest quality thumbnail
            thumbnails = item.get("thumbnails", [])
            thumbnail_url = thumbnails[-1].get("url") if thumbnails else ""

            if video_id and title:
                formatted_results.append(
                    {
                        "id": video_id,
                        "title": title,
                        "artist": artist_name,
                        "duration": duration or 0,
                        "thumbnail": thumbnail_url,
                    }
                )

        return formatted_results

    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Error searching YouTube Music: {str(e)}"
        )
