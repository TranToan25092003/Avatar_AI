import asyncio
import os
import sys

# Add root directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.embedding_service import embedding_service
from config import settings


async def test_load_documents():
    """Test function for load_and_process_document"""

    # Path to your data folder
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_path = os.path.join(base_dir, "data", "hanh_chinh_cong")

    print(f"Testing document loading from: {data_path}")

    # Ensure directory exists for test (or mock it)
    if not os.path.exists(data_path):
        print(f"Warning: Data directory {data_path} does not exist.")
        print("Please ensure you have created dummy data first.")
        return

    documents = await embedding_service.load_and_process_document(data_path)

    print("\n--- Test Results ---")
    print(f"Total chunks created: {len(documents)}")

    if documents:
        print("\nSample Chunk 0:")
        # Print safely for windows console
        content_preview = (
            documents[0].page_content[:200].encode("ascii", "replace").decode("ascii")
        )
        print(f"Content: {content_preview}...")
        print(f"Metadata: {documents[0].metadata}")

    print("\nVerification Complete")


if __name__ == "__main__":
    asyncio.run(test_load_documents())
