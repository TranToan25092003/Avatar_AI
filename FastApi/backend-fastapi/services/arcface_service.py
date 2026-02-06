import numpy as np
import onnxruntime as ort
from PIL import Image
from io import BytesIO
from pathlib import Path
import logging

logger = logging.getLogger(__name__)


class ArcFaceService:
    def __init__(self):
        self.session = None
        self.model_path = (
            Path(__file__).parent.parent
            / "public"
            / "models"
            / "arcface"
            / "arcfaceresnet100-8.onnx"
        )
        self.input_format = "NHWC"

    async def load_model(self):
        """Load ONNX model"""
        if self.session:
            return

        if not self.model_path.exists():
            raise FileNotFoundError(f"Model not found: {self.model_path}")

        self.session = ort.InferenceSession(
            str(self.model_path), providers=["CPUExecutionProvider"]
        )
        logger.info("ArcFace model loaded successfully")
        logger.info(f"Input names: {self.session.get_inputs()[0].name}")
        logger.info(f"Output names: {self.session.get_outputs()[0].name}")

    async def extract_embedding(self, image_bytes: bytes) -> list[float]:
        """Extract face embedding from image"""
        if not self.session:
            await self.load_model()

        # Resize image to 112x112
        image = Image.open(BytesIO(image_bytes)).convert("RGB")
        image = image.resize((112, 112), Image.Resampling.LANCZOS)

        # Convert to numpy array and normalize
        data = np.array(image, dtype=np.float32)
        normalized = (data / 255.0 - 0.5) / 0.5

        # Try both formats
        formats_to_try = [self.input_format]
        if self.input_format == "NHWC":
            formats_to_try.append("NCHW")
        else:
            formats_to_try.append("NHWC")

        embedding = None
        last_error = None

        for fmt in formats_to_try:
            try:
                if fmt == "NHWC":
                    input_tensor = normalized.reshape(1, 112, 112, 3)
                else:
                    # NCHW format
                    input_tensor = normalized.transpose(2, 0, 1).reshape(1, 3, 112, 112)

                logger.info(f"Trying {fmt} format: {input_tensor.shape}")

                input_name = self.session.get_inputs()[0].name
                outputs = self.session.run(None, {input_name: input_tensor})

                embedding = outputs[0].flatten().tolist()

                # L2 normalize
                norm = np.linalg.norm(embedding)
                logger.info(f"Embedding L2 norm: {norm}")

                if norm > 0:
                    embedding = (np.array(embedding) / norm).tolist()

                # Remember successful format
                if fmt != self.input_format:
                    logger.info(f"Switching format from {self.input_format} to {fmt}")
                    self.input_format = fmt

                break

            except Exception as e:
                last_error = e
                error_msg = str(e).lower()
                if "dimension" in error_msg or "invalid" in error_msg:
                    logger.info(f"{fmt} format failed, trying alternative...")
                    continue
                raise

        if embedding is None:
            raise last_error or RuntimeError("Failed with both NHWC and NCHW formats")

        logger.info(f"Embedding length: {len(embedding)}, first 5: {embedding[:5]}")
        return embedding


# Singleton instance
arcface_service = ArcFaceService()
