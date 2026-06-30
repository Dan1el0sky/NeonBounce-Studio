import pytest
from httpx import AsyncClient
from main import app
from api import transcribe


@pytest.mark.asyncio
async def test_search_endpoint(mocker):
    # Mock ytmusicapi to avoid external calls
    mock_search = mocker.patch("api.search.yt.search")
    mock_search.return_value = [
        {
            "videoId": "test1234",
            "title": "Mock Song",
            "artists": [{"name": "Mock Artist"}],
            "duration": "3:45",
            "thumbnails": [{"url": "http://mock.jpg"}],
        }
    ]

    # httpx>=0.28 uses transport=httpx.ASGITransport(app=app)
    from httpx import ASGITransport

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        response = await ac.get("/api/search/?q=test")

    assert response.status_code == 200
    data = response.json()
    assert len(data) == 1
    assert data[0]["id"] == "test1234"
    assert data[0]["title"] == "Mock Song"
    assert data[0]["artist"] == "Mock Artist"
    assert data[0]["duration"] == 225  # 3 * 60 + 45


@pytest.mark.asyncio
async def test_transcribe_flow(mocker):
    # Mock the background task logic so we can test the synchronous queuing
    # and polling flow without actually downloading/transcribing
    mock_add_task = mocker.patch("fastapi.BackgroundTasks.add_task")

    from httpx import ASGITransport

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # POST /api/transcribe
        post_resp = await ac.post("/api/transcribe/", json={"videoId": "mockId"})
        assert post_resp.status_code == 200
        data = post_resp.json()
        assert "task_id" in data
        assert data["status"] == "processing"

        task_id = data["task_id"]
        mock_add_task.assert_called_once()

        # Manually "complete" the task in the mock DB
        transcribe.tasks_db[task_id]["status"] = "completed"
        transcribe.tasks_db[task_id]["result"] = {"mock": "data"}

        # GET /api/tasks/{task_id}
        get_resp = await ac.get(f"/api/transcribe/tasks/{task_id}")
        assert get_resp.status_code == 200
        get_data = get_resp.json()
        assert get_data["status"] == "completed"
        assert get_data["result"] == {"mock": "data"}
