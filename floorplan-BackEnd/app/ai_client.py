import io
import logging

from fastapi import HTTPException
from tenacity import retry, stop_after_attempt, wait_exponential
from vertexai.generative_models import GenerativeModel, GenerationConfig, Part

log = logging.getLogger("floorplan_api.ai")

@retry(
    stop=stop_after_attempt(5),
    wait=wait_exponential(multiplier=2, min=2, max=16),
    retry=lambda retry_state: not isinstance(
        retry_state.outcome.exception(), HTTPException
    ) if retry_state.outcome and retry_state.outcome.exception() else False,
    reraise=True,
)
def ask_gemini(prompt_text, image_obj=None, require_json=True, system_instruction=None, model=None):
    """Call Vertex AI Gemini and return the response.

    Raises HTTPException(503) on auth / timeout / GCP errors.
    Only transient errors are retried; auth failures fail immediately.
    """
    from google.api_core.exceptions import GoogleAPICallError, DeadlineExceeded
    from google.auth.exceptions import DefaultCredentialsError

    model_name = model if model else "gemini-2.0-flash"
    log.info("Sending request to Vertex AI model=%s ...", model_name)

    try:
        gen_model = GenerativeModel(
            model_name=model_name,
            system_instruction=[system_instruction] if system_instruction else None,
        )

        gen_config_kwargs = {}
        if require_json:
            gen_config_kwargs["response_mime_type"] = "application/json"
        if system_instruction:
            gen_config_kwargs["temperature"] = 0.1
        gen_config = GenerationConfig(**gen_config_kwargs) if gen_config_kwargs else None

        contents = []
        if image_obj:
            # image_obj is a PIL Image – convert to bytes for Vertex AI
            buf = io.BytesIO()
            fmt = getattr(image_obj, "format", None) or "PNG"
            image_obj.save(buf, format=fmt)
            contents.append(Part.from_data(data=buf.getvalue(), mime_type=f"image/{fmt.lower()}"))
        contents.append(prompt_text)

        response = gen_model.generate_content(
            contents=contents,
            generation_config=gen_config,
        )
        return response

    except DefaultCredentialsError as exc:
        log.error("GCP authentication failed: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="AI service authentication error. Please try again later.",
        ) from exc
    except DeadlineExceeded as exc:
        log.error("Vertex AI request timed out: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="AI service timed out. Please try again.",
        ) from exc
    except GoogleAPICallError as exc:
        log.error("Vertex AI API error (%s): %s", exc.grpc_status_code, exc)
        raise  # let tenacity retry transient GCP errors
    except Exception as exc:
        log.error("Unexpected Vertex AI error: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="AI service error. Please try again later.",
        ) from exc

def snap_coordinates(layout_data, threshold=15):
    anchors = []
    for room in layout_data:
        new_polygon = []
        for x, y in room.get("polygon", []):
            snapped = False
            for ax, ay in anchors:
                if ((x - ax) ** 2 + (y - ay) ** 2) ** 0.5 <= threshold:
                    new_polygon.append([ax, ay])
                    snapped = True
                    break
            if not snapped:
                anchors.append([x, y])
                new_polygon.append([x, y])
        room["polygon"] = new_polygon
    return layout_data
