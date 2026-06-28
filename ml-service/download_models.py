# ml-service/download_models.py
"""
Run ONCE before starting the service.
After this, everything works 100% offline.
Total download: ~15 GB  |  Time: 20-60 min depending on internet speed
"""
from transformers import AutoTokenizer, AutoModelForCausalLM, pipeline
from transformers import CLIPModel, CLIPProcessor, BlipProcessor, BlipForConditionalGeneration
from sentence_transformers import SentenceTransformer


def download_all():
    print("=== Downloading DecentWork ML Models ===")

    print("[1/5] Mistral-7B-Instruct (~15 GB)...")
    AutoTokenizer.from_pretrained("mistralai/Mistral-7B-Instruct-v0.3")
    AutoModelForCausalLM.from_pretrained("mistralai/Mistral-7B-Instruct-v0.3")
    # Low-RAM alternative: "microsoft/Phi-3-mini-4k-instruct" (~2 GB)

    print("[2/5] BGE-large Embeddings (~1.3 GB)...")
    SentenceTransformer("BAAI/bge-large-en-v1.5")

    print("[3/5] CLIP Vision (~600 MB)...")
    CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
    CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")

    print("[4/5] BLIP Captioning (~900 MB)...")
    BlipForConditionalGeneration.from_pretrained("Salesforce/blip-image-captioning-base")
    BlipProcessor.from_pretrained("Salesforce/blip-image-captioning-base")

    print("[5/5] BERT Toxic Classifier + NER (~430 MB each)...")
    pipeline("text-classification", model="martin-ha/toxic-comment-model")
    pipeline("ner", model="dslim/bert-base-NER")

    print()
    print("All models downloaded and cached.")
    print("Start service: uvicorn main:app --host 0.0.0.0 --port 8001")
    print("Test: curl http://localhost:8001/health")


if __name__ == "__main__":
    download_all()
