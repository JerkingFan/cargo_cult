"""Алгоритмический чат-бот без использования ML моделей"""
import re
from typing import List, Dict, Optional
from datetime import datetime
import random

class AlgorithmicChat:
    """Rule-based чат-бот для генерации ответов без моделей"""
    
    def __init__(self):
        # База знаний с шаблонами ответов
        self.responses = {
            "greeting": [
                "Привет! Я виртуальный помощник для оптимизации маршрутов доставки.",
                "Здравствуйте! Чем могу помочь с маршрутами доставки?",
                "Привет! Готов помочь с оптимизацией доставки."
            ],
            "who_are_you": [
                "Я алгоритмический помощник для системы оптимизации маршрутов доставки.",
                "Я виртуальный ассистент, созданный для помощи в планировании маршрутов.",
                "Я помощник по оптимизации логистики и маршрутов доставки."
            ],
            "help": [
                "Я могу помочь с:\n- Оптимизацией маршрутов доставки\n- Расчетом времени и расстояний\n- Планированием логистики\n- Анализом маршрутов",
                "Доступные функции:\n• Расчет оптимальных маршрутов\n• Анализ времени доставки\n• Оптимизация загрузки транспорта\n• Планирование логистики"
            ],
            "route_optimization": [
                "Для оптимизации маршрутов:\n1. Добавьте точки доставки на карту\n2. Настройте транспортные средства\n3. Нажмите 'Рассчитать маршруты'\nСистема автоматически найдет оптимальное решение.",
                "Оптимизация маршрутов использует алгоритм Clarke-Wright Savings с улучшениями через Large Neighborhood Search."
            ],
            "time_calculation": [
                "Время доставки рассчитывается на основе:\n- Расстояния между точками\n- Скорости движения транспорта\n- Времени разгрузки\n- Учета трафика и погодных условий",
                "Система учитывает реальные условия: трафик, погоду, время разгрузки для точного расчета."
            ],
            "default": [
                "Извините, я не совсем понял вопрос. Могу помочь с оптимизацией маршрутов доставки.",
                "Не уверен, что правильно понял. Расскажите подробнее о вашем вопросе по маршрутам доставки.",
                "Можете переформулировать вопрос? Я специализируюсь на оптимизации маршрутов доставки."
            ]
        }
        
        # Паттерны для распознавания намерений
        self.patterns = {
            "greeting": [
                r"привет", r"здравствуй", r"добрый", r"hi", r"hello", r"hey",
                r"доброе утро", r"добрый день", r"добрый вечер"
            ],
            "who_are_you": [
                r"кто ты", r"что ты", r"расскажи о себе", r"who are you",
                r"what are you", r"твоя роль", r"твоя функция"
            ],
            "help": [
                r"помощь", r"help", r"что ты умеешь", r"функции", r"возможности",
                r"что можешь", r"как использовать", r"инструкция"
            ],
            "route_optimization": [
                r"маршрут", r"route", r"оптимизац", r"оптимизировать",
                r"рассчитать", r"планирование", r"доставка", r"логистика"
            ],
            "time_calculation": [
                r"время", r"time", r"сколько времени", r"длительность",
                r"расчет времени", r"время доставки", r"время в пути"
            ]
        }
    
    def _normalize_text(self, text: str) -> str:
        """Нормализация текста для поиска"""
        text = text.lower().strip()
        # Убираем лишние пробелы
        text = re.sub(r'\s+', ' ', text)
        return text
    
    def _detect_intent(self, text: str) -> str:
        """Определение намерения пользователя"""
        normalized = self._normalize_text(text)
        
        # Проверяем паттерны в порядке приоритета
        for intent, patterns in self.patterns.items():
            for pattern in patterns:
                if re.search(pattern, normalized, re.IGNORECASE):
                    return intent
        
        return "default"
    
    def _generate_contextual_response(self, intent: str, messages: List[Dict[str, str]]) -> str:
        """Генерация контекстного ответа"""
        base_response = random.choice(self.responses.get(intent, self.responses["default"]))
        
        # Добавляем контекст из предыдущих сообщений
        if len(messages) > 1:
            # Ищем упоминания конкретных тем
            last_message = messages[-1]["content"].lower()
            
            if "маршрут" in last_message or "route" in last_message:
                base_response += "\n\n💡 Совет: Используйте кнопку 'Рассчитать маршруты' для автоматической оптимизации."
            
            if "время" in last_message or "time" in last_message:
                base_response += "\n\n⏱️ Время рассчитывается автоматически с учетом всех факторов."
            
            if "машина" in last_message or "транспорт" in last_message or "vehicle" in last_message:
                base_response += "\n\n🚚 Настройте транспортные средства в разделе 'Машины' для точного расчета."
        
        return base_response
    
    def _add_system_info(self, response: str) -> str:
        """Добавление системной информации"""
        current_time = datetime.now().strftime("%H:%M")
        response += f"\n\n🕐 Текущее время: {current_time}"
        return response
    
    def generate_response(
        self,
        messages: List[Dict[str, str]],
        max_new_tokens: int = 100,
        temperature: float = 0.7,
        top_p: float = 0.9,
        do_sample: bool = True
    ) -> str:
        """
        Генерирует ответ алгоритмически без использования ML моделей
        
        Args:
            messages: Список сообщений в формате [{"role": "user", "content": "..."}]
            max_new_tokens: Игнорируется (для совместимости с API)
            temperature: Игнорируется (для совместимости)
            top_p: Игнорируется (для совместимости)
            do_sample: Игнорируется (для совместимости)
        
        Returns:
            Сгенерированный текст ответа
        """
        if not messages:
            return "Привет! Чем могу помочь?"
        
        # Берем последнее сообщение пользователя
        last_message = messages[-1]
        if last_message.get("role") != "user":
            # Если последнее сообщение не от пользователя, ищем последнее пользовательское
            user_messages = [msg for msg in messages if msg.get("role") == "user"]
            if not user_messages:
                return "Привет! Чем могу помочь?"
            last_message = user_messages[-1]
        
        user_text = last_message.get("content", "")
        
        # Определяем намерение
        intent = self._detect_intent(user_text)
        
        # Генерируем ответ
        response = self._generate_contextual_response(intent, messages)
        
        # Добавляем системную информацию (опционально)
        # response = self._add_system_info(response)
        
        return response.strip()


# Глобальный экземпляр
_algorithmic_chat: Optional[AlgorithmicChat] = None


def get_algorithmic_chat() -> AlgorithmicChat:
    """Получить глобальный экземпляр AlgorithmicChat"""
    global _algorithmic_chat
    if _algorithmic_chat is None:
        _algorithmic_chat = AlgorithmicChat()
    return _algorithmic_chat

