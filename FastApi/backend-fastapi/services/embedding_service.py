from prompts.rag import RAG_PROMPT_TEMPLATE
from type_definitions.lang_map import LANG_MAP
from langchain_core.prompts.chat import ChatPromptTemplate
from services.ai_service import ai_service
from langchain_text_splitters import RecursiveCharacterTextSplitter
import logging
from langchain_core.documents import Document
from type_definitions.categories import ServiceCategory
from dotenv.main import load_dotenv
from config import settings
from langchain_google_genai.embeddings import GoogleGenerativeAIEmbeddings
from langchain_pinecone import PineconeVectorStore
import os
from functools import lru_cache
from typing import List, Optional
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser


from langsmith import Client

client = Client()


load_dotenv()


logger = logging.getLogger(__name__)


class EmbeddingService:
    def __init__(self):
        self.embeddings = GoogleGenerativeAIEmbeddings(
            model="models/gemini-embedding-001",
            google_api_key=settings.GOOGLE_API_KEY,
        )

        # index pinecone name
        self.index_name = settings.PINECONE_INDEX_NAME

        # create vector
        self.vector_store = None

    # create vector store
    def _get_vector_store(self):
        """
        Create pinecone vector store
        """

        if self.vector_store is None:
            self.vector_store = PineconeVectorStore(
                index_name=self.index_name,
                embedding=self.embeddings,
                pinecone_api_key=settings.PINECONE_API_KEY,
            )

        return self.vector_store

    # ==========================================================================
    # Document Processing
    # ==========================================================================
    def extract_tag_from_filename(self, filename: str) -> str:
        """
        Extract tag (category) from file
        """
        basename = os.path.basename(filename)

        mapping = {
            "01_dang_ky_khai_sinh.md": ServiceCategory.BIRTH_REGISTRATION.value,
            "02_cap_cccd.md": ServiceCategory.CITIZEN_ID.value,
            "03_dang_ky_ket_hon.md": ServiceCategory.MARRIAGE.value,
            "04_dang_ky_tam_tru.md": ServiceCategory.RESIDENCE.value,
            "05_cap_giay_phep_xay_dung.md": ServiceCategory.CONSTRUCTION_PERMIT.value,
            "06_dang_ky_kinh_doanh.md": ServiceCategory.BUSINESS_REGISTRATION.value,
            "07_cap_ho_chieu.md": ServiceCategory.PASSPORT.value,
            "08_dang_ky_xe_may.md": ServiceCategory.VEHICLE_REGISTRATION.value,
            "09_cap_gplx.md": ServiceCategory.DRIVING_LICENSE.value,
            "10_cap_so_do.md": ServiceCategory.LAND_CERTIFICATE.value,
            "11_cap_the_bhyt.md": ServiceCategory.HEALTH_INSURANCE.value,
            "12_dang_ky_khai_tu.md": ServiceCategory.DEATH_REGISTRATION.value,
            "13_xac_nhan_hon_nhan.md": ServiceCategory.MARITAL_STATUS.value,
            "14_ly_lich_tu_phap.md": ServiceCategory.CRIMINAL_RECORD.value,
            "15_cong_chung_hop_dong.md": ServiceCategory.NOTARIZATION.value,
        }

        return mapping.get(basename, ServiceCategory.OTHER.value)

    # ==========================================================================
    # load and process document
    # ==========================================================================
    async def load_and_process_document(self, directory_path: str) -> List[Document]:
        """
        Load all data from markdown from data and chunk
        """
        documents = []

        if not os.path.exists(directory_path):
            logger.error(f"directory not found: {directory_path}")
            return []

        for filename in os.listdir(directory_path):
            if filename.endswith(".md"):
                file_path = os.path.join(directory_path, filename)
                try:
                    with open(file_path, "r", encoding="utf-8") as f:
                        content = f.read()
                        # print(content)
                    tag = self.extract_tag_from_filename(filename)
                    doc = Document(
                        page_content=content,
                        metadata={
                            "source": filename,
                            "tag": tag,
                            "title": filename.replace(".md", "")
                            .replace("_", " ")
                            .title(),
                        },
                    )

                    documents.append(doc)

                except Exception as e:
                    logger.error(f"Error loading document: {file_path}: {e}")
                # end try

        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=800,
            chunk_overlap=100,
            separators=["\n## ", "\n### ", "\n", " ", ""],
        )

        split_docs = text_splitter.split_documents(documents)
        logger.info(f"Number of documents: {len(documents)}")
        logger.info(f"Number of split documents: {len(split_docs)}")

        return split_docs

    # ==========================================================================
    # Embed documents and save in pinecone
    # ==========================================================================
    async def embed_and_store(self, documents: List[Document]):
        """Embed documents  and save in pinecone"""

        if not documents:
            return 0

        vector_store = self._get_vector_store()

        ids = await vector_store.aadd_documents(documents=documents)

        print(f"Number of documents added: {len(ids)} into index: {self.index_name}")

        return len(ids)

    # ==========================================================================
    # Search documents by tag
    # ==========================================================================
    async def search_by_tag(self, query: str, tag: str, top_k: int = 3):
        """
        Search documents by tag
        """

        vector_store = self._get_vector_store()

        filter_dict = {"tag": {"$eq": tag}}

        results = await vector_store.asimilarity_search(
            query=query,
            k=top_k,
            filter=filter_dict,
        )

        return results

    # ==========================================================================
    # Search all index
    # ==========================================================================
    async def search_all(self, query: str, top_k: int = 10):
        """
        Search all index
        """

        vector_store = self._get_vector_store()

        results = await vector_store.asimilarity_search(query=query, k=top_k)

        return results

    # ==========================================================================
    # RAG answer
    # ==========================================================================
    async def rag_answer(
        self,
        query: str,
        tag: Optional[str] = None,
        confidence: float = 0.0,
        language: str = "vi",
    ):
        """
        Implement RAG flow:
        1. Query classification (đã làm ở bước trước) đưa vào tag & confidence
        2. Retrieve documents (filter by tag nếu confidence >= 0.5)
        3. Retrieve documents (search all nếu confidence < 0.5)
        4. Generate answer dùng LLM với info đã retrieve


        args:
            query (str): User query
            tag (Optional[str]): Tag of the document
            confidence (float): Confidence of the query classification
        """

        logger.info(f"Rag search by tag: {tag} confidence: {confidence}")
        docs = await self.search_by_tag(query=query, tag=tag)

        if not docs:
            # Polite fallback when no documents found
            fallback_messages = {
                "vi": "Xin lỗi, tôi chưa có thông tin về vấn đề này trong cơ sở dữ liệu hiện tại. Bạn có thể hỏi về các thủ tục hành chính khác như đăng ký khai sinh, cấp CCCD, đăng ký kết hôn, hoặc đăng ký xe máy không?",
                "en": "I apologize, but I don't have information about this topic in my current knowledge base. You may ask about other administrative procedures such as birth registration, citizen ID issuance, marriage registration, or vehicle registration.",
                "zh": "抱歉,我目前的知识库中没有关于此主题的信息。您可以询问其他行政程序,如出生登记、公民身份证发放、婚姻登记或车辆登记。",
                "ja": "申し訳ございませんが、現在の知識ベースにはこのトピックに関する情報がありません。出生届、市民IDの発行、婚姻届、車両登録などの他の行政手続きについてお尋ねいただけます。",
                "ko": "죄송합니다만, 현재 지식 기반에 이 주제에 대한 정보가 없습니다. 출생 신고, 시민증 발급, 혼인 신고 또는 차량 등록과 같은 다른 행정 절차에 대해 문의하실 수 있습니다.",
                "pt": "Desculpe, mas não tenho informações sobre este tópico na minha base de conhecimento atual. Você pode perguntar sobre outros procedimentos administrativos, como registro de nascimento, emissão de identidade, registro de casamento ou registro de veículos.",
            }
            return fallback_messages.get(language, fallback_messages["vi"])

        context = "\n\n".join([doc.page_content for doc in docs])

        prompt = ChatPromptTemplate.from_template(RAG_PROMPT_TEMPLATE)

        llm = ai_service.model

        chain = prompt | llm | StrOutputParser()

        response = await chain.ainvoke(
            {
                "context": context,
                "question": query,
                "lang_instruction": LANG_MAP.get(language, "Response in Vietnamese"),
            }
        )

        return response


# Dependency Provider for FastAPI
@lru_cache()
def get_embedding_service() -> EmbeddingService:
    return EmbeddingService()


# Singleton instance (cho CLI hoặc usage ngoài FastAPI)
embedding_service = get_embedding_service()
