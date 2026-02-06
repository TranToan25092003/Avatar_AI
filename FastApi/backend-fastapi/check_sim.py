import asyncio
from services.embedding_service import embedding_service
import numpy as np


def cosine_similarity(v1, v2):
    return np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2))


async def main():
    q1 = "hồ sơ gồm những gì"  # Marriage registration
    q2 = "hồ sơ gồm những thủ tục pháp lí các giáy tờ gì liên quan"  # Business registration

    print("Getting embeddings...")
    e1 = await embedding_service.embeddings.aembed_query(q1)
    e2 = await embedding_service.embeddings.aembed_query(q2)

    sim = cosine_similarity(e1, e2)
    dist = 1 - sim

    print(f"Query 1: {q1.encode('ascii', errors='replace').decode('ascii')}")
    print(f"Query 2: {q2.encode('ascii', errors='replace').decode('ascii')}")
    print(f"Similarity: {sim:.4f}")
    print(f"Distance (1-Sim): {dist:.4f}")
    print(f"Threshold used: 0.2")
    if dist <= 0.2:
        print("=> SHOULD HIT CACHE (if cache is working)")
    else:
        print("=> SHOULD MISS CACHE (Distance > Threshold)")


if __name__ == "__main__":
    asyncio.run(main())
