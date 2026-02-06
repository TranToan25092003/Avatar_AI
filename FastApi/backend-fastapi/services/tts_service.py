import hashlib
from typing import Literal, Optional
from google.cloud import texttospeech
import base64
from utils.redis_cache import get_tts_cache, set_tts_cache

VOICE_CONFIG = {
    "vi": {
        "language_code": "vi-VN",
        "name": "vi-VN-Neural2-A",  # Giọng nữ Việt Nam
        "ssml_gender": texttospeech.SsmlVoiceGender.FEMALE,
    },
    "en": {
        "language_code": "en-US",
        "name": "en-US-Neural2-F",  # Giọng nữ Mỹ
        "ssml_gender": texttospeech.SsmlVoiceGender.FEMALE,
    },
    "zh": {
        "language_code": "cmn-CN",
        "name": "cmn-CN-Wavenet-A",  # Giọng nữ Trung Quốc
        "ssml_gender": texttospeech.SsmlVoiceGender.FEMALE,
    },
    "ja": {
        "language_code": "ja-JP",
        "name": "ja-JP-Neural2-B",  # Giọng nữ Nhật
        "ssml_gender": texttospeech.SsmlVoiceGender.FEMALE,
    },
    "ko": {
        "language_code": "ko-KR",
        "name": "ko-KR-Neural2-A",  # Giọng nữ Hàn
        "ssml_gender": texttospeech.SsmlVoiceGender.FEMALE,
    },
    "pt": {
        "language_code": "pt-BR",
        "name": "pt-BR-Neural2-A",  # Giọng nữ Brazil
        "ssml_gender": texttospeech.SsmlVoiceGender.FEMALE,
    },
}


SupportedLanguage = Literal["vi", "en", "zh", "ja", "ko", "pt"]


class TTSService:
    """
    This service processes text-to-speech via the Google Cloud API.
    It supports caching to avoid repeated API calls with the same input.
    """

    # ==========================================================================
    # constructor
    # ==========================================================================
    def __init__(self):
        self.client = texttospeech.TextToSpeechClient()

    # ==========================================================================
    # get cache key
    # ==========================================================================
    def _get_cache_key(self, text: str, language: str) -> str:
        content = f"{language}:{text}"
        return hashlib.md5(content.encode()).hexdigest()

    # ==========================================================================
    # speak
    # ==========================================================================
    def speak(
        self,
        text: str,
        language: SupportedLanguage = "vi",
        use_ssml: bool = True,
    ) -> bytes:
        """
        Convert text/SSML to audio bytes.

        Args:

        text: Content to be read (plain text or SSML)

        language: Language code (vi, en, zh, ja, ko, pt)

        use_ssml: True if input is SSML, False if plain text

        Returns:

        bytes: Audio content (MP3 format)

        """

        cache_key = self._get_cache_key(text, language)

        cached_bytes = get_tts_cache(cache_key)

        # 1. Check Redis Cache
        if cached_bytes:
            return cached_bytes

        print(f"🌐 Cache MISS: Calling Google TTS API...")

        # 2. Call Google TTS
        voice_cfg = VOICE_CONFIG.get(language, VOICE_CONFIG["vi"])

        if use_ssml:
            synthesis_input = texttospeech.SynthesisInput(ssml=text)
        else:
            synthesis_input = texttospeech.SynthesisInput(text=text)

        voice = texttospeech.VoiceSelectionParams(
            language_code=voice_cfg["language_code"],
            name=voice_cfg["name"],
            ssml_gender=voice_cfg["ssml_gender"],
        )

        audio_config = texttospeech.AudioConfig(
            audio_encoding=texttospeech.AudioEncoding.MP3, speaking_rate=1.2, pitch=0.0
        )

        response = self.client.synthesize_speech(
            input=synthesis_input, voice=voice, audio_config=audio_config
        )

        audio_content = response.audio_content

        # 3. Store in Redis (TTL 24h)
        set_tts_cache(cache_key, audio_content)
        print(f"💾 Cached: {cache_key[:8]}... ({len(audio_content)} bytes)")
        return audio_content

    # ==========================================================================
    #
    # ==========================================================================
    def speak_and_get_base64(
        self,
        text: str,
        language: SupportedLanguage = "vi",
        use_ssml: bool = True,
    ) -> Optional[str]:
        """
        Convert text/SSML to audio and return a Base64 string.

        Returns:

        str: Base64 encoded MP3 data, or None if error
        """
        try:
            audio_bytes = self.speak(text=text, language=language, use_ssml=use_ssml)
            return base64.b64encode(audio_bytes).decode("utf-8")
        except Exception as e:
            print(f"⚠️ TTS Error: {e}")
            return None


_tts_service: TTSService | None = None


# ==========================================================================
# Singleton Pattern
# ==========================================================================
def get_tts_service() -> TTSService:
    global _tts_service
    if _tts_service is None:
        _tts_service = TTSService()
    return _tts_service
