# ml-service/models/text_gen.py
from transformers import AutoTokenizer, AutoModelForCausalLM, TextIteratorStreamer, BitsAndBytesConfig
import torch, json, threading


class TextGenModel:
    MODEL_ID = "mistralai/Mistral-7B-Instruct-v0.3"
    # Low-spec alternative: "microsoft/Phi-3-mini-4k-instruct"  (~2 GB)

    def __init__(self):
        device = "cuda" if torch.cuda.is_available() else "cpu"
        self.tokenizer = AutoTokenizer.from_pretrained(self.MODEL_ID)

        if device == "cpu":
            try:
                self.model = AutoModelForCausalLM.from_pretrained(
                    self.MODEL_ID,
                    quantization_config=BitsAndBytesConfig(load_in_4bit=True),
                    device_map="auto",
                )
            except Exception:
                # Fallback: load without quantisation on CPU
                self.model = AutoModelForCausalLM.from_pretrained(
                    self.MODEL_ID, torch_dtype=torch.float32, device_map="auto"
                )
        else:
            self.model = AutoModelForCausalLM.from_pretrained(
                self.MODEL_ID, torch_dtype=torch.float16, device_map="auto"
            )
        self.model.eval()

    def generate(self, system: str, user: str, max_tokens=512, temp=0.3) -> str:
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ]
        ids = self.tokenizer.apply_chat_template(
            messages, return_tensors="pt", add_generation_prompt=True
        ).to(self.model.device)

        with torch.no_grad():
            out = self.model.generate(
                ids,
                max_new_tokens=max_tokens,
                temperature=temp,
                do_sample=temp > 0,
                pad_token_id=self.tokenizer.eos_token_id,
            )
        return self.tokenizer.decode(out[0][ids.shape[-1] :], skip_special_tokens=True)

    def generate_json(self, system: str, user: str) -> dict:
        for attempt in range(3):
            raw = self.generate(system, user, temperature=0.1)
            try:
                if "```json" in raw:
                    raw = raw.split("```json")[1].split("```")[0]
                elif "```" in raw:
                    raw = raw.split("```")[1].split("```")[0]
                return json.loads(raw.strip())
            except json.JSONDecodeError:
                if attempt == 2:
                    raise ValueError("Model failed to produce valid JSON")
        return {}

    def stream_generate(self, system: str, user: str):
        """Yields tokens one-by-one for SSE streaming to frontend."""
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ]
        ids = self.tokenizer.apply_chat_template(
            messages, return_tensors="pt", add_generation_prompt=True
        ).to(self.model.device)

        streamer = TextIteratorStreamer(self.tokenizer, skip_special_tokens=True)
        thread = threading.Thread(
            target=self.model.generate,
            kwargs=dict(
                input_ids=ids,
                streamer=streamer,
                max_new_tokens=512,
                temperature=0.5,
                do_sample=True,
                pad_token_id=self.tokenizer.eos_token_id,
            ),
        )
        thread.start()
        for token in streamer:
            yield token
