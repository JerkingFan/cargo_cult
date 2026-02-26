"""Сервис для работы с Llama-2-7b-chat-hf моделью с поддержкой оптимизаций"""
# Lazy import - импортируем только при необходимости
try:
    from transformers import AutoTokenizer, AutoModelForCausalLM
    TRANSFORMERS_AVAILABLE = True
except ImportError:
    TRANSFORMERS_AVAILABLE = False
    AutoTokenizer = None
    AutoModelForCausalLM = None

import torch
from typing import List, Dict, Optional, Literal
import logging
import os

logger = logging.getLogger(__name__)

# Легкие альтернативные модели (если основная не влезает)
LIGHT_MODELS = {
    "tinyllama": "TinyLlama/TinyLlama-1.1B-Chat-v1.0",  # ~2GB RAM
    "phi2": "microsoft/phi-2",  # ~5GB RAM
    "llama-2-1b": "meta-llama/Llama-2-1b-chat-hf",  # ~2GB RAM
}

class LlamaService:
    """Сервис для работы с Llama-2 моделью с поддержкой квантизации"""
    
    def __init__(
        self,
        model_name: str = "meta-llama/Llama-2-7b-chat-hf",
        use_quantization: Optional[Literal["4bit", "8bit"]] = None,
        use_light_model: bool = False,
        auto_unload: bool = False  # Выгружать модель после неиспользования
    ):
        self.tokenizer: Optional[AutoTokenizer] = None
        self.model: Optional[AutoModelForCausalLM] = None
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.is_loaded = False
        self.model_name = model_name
        self.use_quantization = use_quantization
        self.use_light_model = use_light_model
        self.auto_unload = auto_unload
        self.last_used = None
        self.unload_timeout = 300  # 5 минут бездействия
        
        # Автоматически определяем квантизацию, если не указано
        if use_quantization is None:
            # Если GPU с < 8GB VRAM или CPU - используем 4-bit
            if self.device == "cpu" or (self.device == "cuda" and torch.cuda.get_device_properties(0).total_memory < 8 * 1024**3):
                self.use_quantization = "4bit"
                logger.info("🔧 Автоматически выбран режим 4-bit квантизации")
        
        # Если указано использовать легкую модель
        if use_light_model:
            self.model_name = LIGHT_MODELS.get("tinyllama", self.model_name)
            logger.info(f"🪶 Используется легкая модель: {self.model_name}")
    
    def load_model(self):
        """Загружает модель с поддержкой квантизации"""
        if not TRANSFORMERS_AVAILABLE:
            raise ImportError(
                "transformers не установлен. Установите: pip install transformers"
            )
        
        if self.is_loaded:
            logger.info("Модель уже загружена")
            return
        
        try:
            logger.info(f"📥 Загрузка модели {self.model_name} на устройство: {self.device}")
            if self.use_quantization:
                logger.info(f"🔧 Используется {self.use_quantization} квантизация")
            
            # Загружаем токенизатор
            logger.info("Загрузка токенизатора...")
            self.tokenizer = AutoTokenizer.from_pretrained(self.model_name)
            
            # Настройка квантизации (только для CUDA)
            quantization_config = None
            if self.use_quantization and self.device == "cuda":
                try:
                    from transformers import BitsAndBytesConfig
                    if self.use_quantization == "4bit":
                        quantization_config = BitsAndBytesConfig(
                            load_in_4bit=True,
                            bnb_4bit_compute_dtype=torch.float16,
                            bnb_4bit_use_double_quant=True,
                            bnb_4bit_quant_type="nf4"
                        )
                        logger.info("✅ 4-bit квантизация настроена (экономит ~75% памяти)")
                    elif self.use_quantization == "8bit":
                        quantization_config = BitsAndBytesConfig(
                            load_in_8bit=True
                        )
                        logger.info("✅ 8-bit квантизация настроена (экономит ~50% памяти)")
                except ImportError:
                    logger.warning("⚠️ bitsandbytes не установлен, квантизация недоступна")
                    logger.warning("💡 Установите: pip install bitsandbytes")
                    quantization_config = None
                except Exception as e:
                    logger.warning(f"⚠️ Ошибка настройки квантизации: {e}")
                    quantization_config = None
            elif self.use_quantization and self.device == "cpu":
                logger.warning("⚠️ Квантизация доступна только для GPU. Используется обычная загрузка.")
            
            # Загружаем модель
            logger.info("Загрузка модели...")
            model_kwargs = {
                "low_cpu_mem_usage": True,
            }
            
            if quantization_config:
                model_kwargs["quantization_config"] = quantization_config
                model_kwargs["device_map"] = "auto"
            else:
                model_kwargs["torch_dtype"] = torch.float16 if self.device == "cuda" else torch.float32
                if self.device == "cuda":
                    model_kwargs["device_map"] = "auto"
            
            self.model = AutoModelForCausalLM.from_pretrained(
                self.model_name,
                **model_kwargs
            )
            
            if self.device == "cpu" and not quantization_config:
                self.model = self.model.to(self.device)
            
            # Устанавливаем pad_token если его нет
            if self.tokenizer.pad_token is None:
                self.tokenizer.pad_token = self.tokenizer.eos_token
            
            self.is_loaded = True
            logger.info("✅ Модель загружена успешно")
            
            # Показываем использование памяти
            if self.device == "cuda":
                memory_used = torch.cuda.memory_allocated() / 1024**3
                logger.info(f"💾 Используется GPU памяти: {memory_used:.2f} GB")
            
        except Exception as e:
            logger.error(f"❌ Ошибка загрузки модели: {e}")
            # Пробуем загрузить легкую модель как fallback
            if not self.use_light_model and self.model_name != LIGHT_MODELS["tinyllama"]:
                logger.info("🔄 Пробуем загрузить легкую модель как fallback...")
                self.model_name = LIGHT_MODELS["tinyllama"]
                self.use_light_model = True
                return self.load_model()
            raise
    
    def generate_response(
        self,
        messages: List[Dict[str, str]],
        max_new_tokens: int = 100,
        temperature: float = 0.7,
        top_p: float = 0.9,
        do_sample: bool = True
    ) -> str:
        """
        Генерирует ответ на основе сообщений
        
        Args:
            messages: Список сообщений в формате [{"role": "user", "content": "..."}]
            max_new_tokens: Максимальное количество новых токенов для генерации
            temperature: Температура для генерации (контролирует случайность)
            top_p: Top-p sampling параметр
            do_sample: Использовать ли sampling
        
        Returns:
            Сгенерированный текст ответа
        """
        # Проверяем, нужно ли перезагрузить модель (если auto_unload включен)
        if self.auto_unload and self.is_loaded:
            import time
            if self.last_used and time.time() - self.last_used > self.unload_timeout:
                logger.info("⏰ Модель не использовалась долго, выгружаем...")
                self.unload_model()
        
        # Загружаем модель если не загружена
        if not self.is_loaded:
            self.load_model()
        
        if not self.is_loaded or self.model is None or self.tokenizer is None:
            raise RuntimeError("Модель не загружена. Вызовите load_model() сначала.")
        
        try:
            import time
            self.last_used = time.time()
            
            # Применяем chat template
            inputs = self.tokenizer.apply_chat_template(
                messages,
                add_generation_prompt=True,
                tokenize=True,
                return_dict=True,
                return_tensors="pt",
            )
            
            # Перемещаем на устройство только если не используется device_map="auto"
            if not hasattr(self.model, "hf_device_map") or self.model.hf_device_map is None:
                inputs = {k: v.to(self.device) for k, v in inputs.items()}
            
            # Генерируем ответ
            with torch.no_grad():
                outputs = self.model.generate(
                    **inputs,
                    max_new_tokens=max_new_tokens,
                    temperature=temperature,
                    top_p=top_p,
                    do_sample=do_sample,
                    pad_token_id=self.tokenizer.pad_token_id or self.tokenizer.eos_token_id
                )
            
            # Декодируем только новую часть (без входного промпта)
            input_length = inputs["input_ids"].shape[-1]
            generated_text = self.tokenizer.decode(
                outputs[0][input_length:],
                skip_special_tokens=True
            )
            
            return generated_text.strip()
            
        except Exception as e:
            logger.error(f"❌ Ошибка генерации ответа: {e}")
            raise
    
    def unload_model(self):
        """Выгружает модель из памяти"""
        if self.model is not None:
            del self.model
            self.model = None
        
        if self.tokenizer is not None:
            del self.tokenizer
            self.tokenizer = None
        
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        
        self.is_loaded = False
        logger.info("Модель Llama-2 выгружена из памяти")


# Глобальный экземпляр сервиса
_llama_service: Optional[LlamaService] = None


def get_llama_service(
    use_quantization: Optional[Literal["4bit", "8bit"]] = None,
    use_light_model: bool = False,
    auto_unload: bool = False
) -> LlamaService:
    """
    Получить глобальный экземпляр LlamaService
    
    Args:
        use_quantization: Использовать квантизацию ("4bit" или "8bit")
        use_light_model: Использовать легкую модель вместо полной
        auto_unload: Автоматически выгружать модель после неиспользования
    """
    global _llama_service
    if _llama_service is None:
        # Определяем настройки из переменных окружения
        env_quant = os.getenv("LLAMA_QUANTIZATION", "").lower()
        if env_quant in ["4bit", "8bit"]:
            use_quantization = env_quant
        
        env_light = os.getenv("LLAMA_LIGHT_MODEL", "false").lower() == "true"
        if env_light:
            use_light_model = True
        
        env_auto_unload = os.getenv("LLAMA_AUTO_UNLOAD", "false").lower() == "true"
        if env_auto_unload:
            auto_unload = True
        
        _llama_service = LlamaService(
            use_quantization=use_quantization,
            use_light_model=use_light_model,
            auto_unload=auto_unload
        )
    return _llama_service

