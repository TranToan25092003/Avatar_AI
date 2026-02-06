# ==========================================================================
# Redis Semantic Cache using RedisVL with Google Embeddings
# ==========================================================================

from dotenv import load_dotenv
import os
from typing import Optional, List, Any, Dict
from redisvl.extensions.llmcache import SemanticCache
from redisvl.utils.vectorize import BaseVectorizer
from services.embedding_service import embedding_service
from redisvl.query.filter import Tag
import redis

load_dotenv()


# ==========================================================================
# Google Embedding Vectorizer
# ==========================================================================
class GoogleEmbeddingVectorizer(BaseVectorizer):
    """
    Wrapper to use Google Embeddings with RedisVL SemanticCache.
    """

    def __init__(self):
        super().__init__(model="google", dims=3072)  # gemini-embedding-001 = 3072 dims
        self._embeddings = embedding_service.embeddings

    def embed(self, text: str, **kwargs) -> List[float]:
        """Embed single text."""
        return self._embeddings.embed_query(text)

    def embed_many(self, texts: List[str], **kwargs) -> List[List[float]]:
        """Embed multiple texts."""
        return self._embeddings.embed_documents(texts)


# Global cache instance
_semantic_cache: Optional[SemanticCache] = None


# ==========================================================================
# Redis Semantic Cache using RedisVL with Google Embeddings
# ==========================================================================
def get_semantic_cache() -> Optional[SemanticCache]:
    """
    Get or create SemanticCache instance using Google Embeddings.
    """
    global _semantic_cache

    if _semantic_cache is not None:
        return _semantic_cache

    redis_url = os.getenv("REDIS_URL")
    if not redis_url:
        print("⚠️ REDIS_URL not set, skipping cache")
        return None

    try:
        vectorizer = GoogleEmbeddingVectorizer()

        _semantic_cache = SemanticCache(
            name="rag_cache_v5",  # New index with correct dims
            redis_url=redis_url,
            distance_threshold=0.1,
            vectorizer=vectorizer,
            filterable_fields=[{"name": "language", "type": "tag"}],
            overwrite=True,
        )
        print("✅ RedisVL Semantic Cache initialized ")
        _semantic_cache.clear()
        return _semantic_cache
    except Exception as e:
        print(f"⚠️ SemanticCache failed: {e}")
        return None


# ==========================================================================
# Initialize cache on startup
# ==========================================================================
def init_redis_cache():
    """Initialize cache on startup."""
    get_semantic_cache()


# ==========================================================================
# Store with language tag
# ==========================================================================
def store_with_language(
    prompt: str, response: str, language: str = "vi"
) -> Optional[str]:
    """
    Save cache with language metadata.

    Args:

    Prompt: User question

    Response: Response from LLM (formatted)

    Language: ISO 639-1 language code (vi, en, ja...)

    Returns:
    Redis key of the saved entry, or None if error occurs.
    """

    cache = get_semantic_cache()

    if not cache:
        return None

    try:
        key = cache.store(
            prompt=prompt,
            response=response,
            filters={"language": language},
        )

        return key
    except Exception as e:
        print(f"⚠️ Cache store failed: {e}")
        return None


# ==========================================================================
# Check with language tag
# ==========================================================================
def check_with_language(prompt: str, language: str = "vi") -> Optional[Dict[str, Any]]:
    """
    Check the cache with a language filter.

    Return results only if the language matches exactly.
    Args:

    Prompt: User question
    Language: Language code to search for
    Returns:
    Dict contains the response if hit, None if miss.
    """

    cache = get_semantic_cache()

    if not cache:
        return None

    try:
        filter_expr = Tag("language") == language
        results = cache.check(
            prompt=prompt, filter_expression=filter_expr, num_results=1
        )

        if results and len(results) > 0:
            cached_lang = results[0].get("language", "")

            if cached_lang == language:
                print(f"🎯 Cache HIT [{language}]: {prompt[:50]}...")
                return results[0]
            else:
                print(
                    f"⚠️ Cache language mismatch: expected {language}, got {cached_lang}"
                )
                return None
        print(f"❌ Cache MISS [{language}]: {prompt[:50]}...")
        return None
    except Exception as e:
        print(f"⚠️ Cache check failed: {e}")
        return None


# ==========================================================================
# Get Redis client
# ==========================================================================
def get_redis_client():
    """ """

    cache = get_semantic_cache()

    if cache:
        return cache._index.client

    redis_url = os.getenv("REDIS_URL")

    if redis_url:
        return redis.from_url(redis_url)

    return None


# ==========================================================================
# Set TTS cache
# ==========================================================================
def set_tts_cache(key: str, audio_data: bytes, ttl_seconds: int = 86400) -> None:
    """
    Save binary audio to Redis using TTL.

    Args:

    key: Cache key (MD5 hash of text + language)

    audio_data: MP3 binary bytes

    ttl_seconds: Lifetime, default 24 hours (86400 seconds)
    """

    client = get_redis_client()

    if not client:
        print("⚠️ Redis client not available, skip TTS cache")
        return

    try:
        redis_key = f"tts_bin:{key}"

        client.set(
            redis_key,
            audio_data,
        )  # ex=ttl_seconds TTL cache
        print(f"💾 TTS Cache SET: {redis_key[:25]}... ({len(audio_data)} bytes)")
    except Exception as e:
        print(f"⚠️ TTS cache SET failed: {e}")


# ==========================================================================
# Get TTS cache
# ==========================================================================
def get_tts_cache(key: str) -> Optional[bytes]:
    """
    Read binary audio from Redis.

    Args:

    Key: Cache key

    Returns:

    Bytes if hit, None if miss or error
    """

    client = get_redis_client()

    if not client:
        print("⚠️ Redis client not available, skip TTS cache")
        return None

    try:
        redis_key = f"tts_bin:{key}"

        data = client.get(redis_key)

        if data:
            print(f"🎯 TTS Cache HIT: {redis_key[:25]}...")
            return data
        return None
    except Exception as e:
        print(f"⚠️ TTS cache GET failed: {e}")
        return None
